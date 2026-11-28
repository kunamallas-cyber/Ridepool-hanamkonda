require('dotenv').config();
const os = require('os');
const path = require('path');
const http = require('http');
const express = require('express');
const cors = require('cors');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

// Shared Real-Time State across all connected mobile devices on Wi-Fi
const liveState = {
  rides: null,
  riderRequests: null,
  chats: {}
};

io.on('connection', (socket) => {
  // Send current shared state to newly connected phone if initialized
  if (liveState.rides) {
    socket.emit('sync:state', liveState);
  }

  // First phone seeds the initial Hanamkonda dataset if server just booted
  socket.on('sync:init', ({ rides, riderRequests, chats }) => {
    if (!liveState.rides && Array.isArray(rides)) {
      liveState.rides = rides;
      liveState.riderRequests = riderRequests || [];
      liveState.chats = chats || {};
    } else if (liveState.rides) {
      socket.emit('sync:state', liveState);
    }
  });

  // Phone publishes a new ride -> broadcast to all phones
  socket.on('ride:publish', (ride) => {
    if (!liveState.rides) liveState.rides = [];
    liveState.rides.unshift(ride);
    io.emit('ride:published', ride);
  });

  // Phone removes a published ride
  socket.on('ride:remove', ({ rideId }) => {
    if (liveState.rides) liveState.rides = liveState.rides.filter((r) => r.id !== rideId);
    io.emit('ride:removed', { rideId });
  });

  // Phone books seat(s) -> decrement seatsLeft globally
  socket.on('ride:book', ({ rideId, seats, riderName }) => {
    if (!liveState.rides) return;
    const ride = liveState.rides.find((r) => r.id === rideId);
    if (!ride || ride.seatsLeft < seats) return;
    ride.seatsLeft -= seats;
    io.emit('ride:seats_updated', { rideId, seatsLeft: ride.seatsLeft, riderName, seats });
  });

  // Phone cancels booking -> restore seats globally
  socket.on('ride:cancel_seat', ({ rideId, seats }) => {
    if (!liveState.rides) return;
    const ride = liveState.rides.find((r) => r.id === rideId);
    if (!ride) return;
    ride.seatsLeft += seats;
    io.emit('ride:seats_updated', { rideId, seatsLeft: ride.seatsLeft });
  });

  // Phone posts a new passenger request -> broadcast to all Car Owners
  socket.on('request:publish', (reqObj) => {
    if (!liveState.riderRequests) liveState.riderRequests = [];
    liveState.riderRequests.unshift(reqObj);
    io.emit('request:published', reqObj);
  });

  // Car owner invites a passenger -> update globally
  socket.on('request:invite', ({ reqId, driverName, fare }) => {
    if (!liveState.riderRequests) return;
    const reqObj = liveState.riderRequests.find((r) => r.id === reqId);
    if (reqObj) reqObj.invited = true;
    io.emit('request:invited', { reqId, driverName, fare });
  });

  // Real-time 2-phone chat message
  socket.on('chat:send', ({ threadId, meta, text, senderName, time }) => {
    if (!liveState.chats[threadId]) {
      liveState.chats[threadId] = {
        id: threadId,
        name: meta.name || 'RidePool Chat',
        roleLabel: meta.roleLabel || 'Live Sync',
        route: meta.route || '',
        unread: 0,
        messages: []
      };
    }
    const msgObj = { senderName, text, time, senderSocketId: socket.id };
    liveState.chats[threadId].messages.push(msgObj);
    io.emit('chat:message', { threadId, thread: liveState.chats[threadId], msg: msgObj });
  });

  // Live driver GPS broadcast
  socket.on('driver:location', (loc) => {
    socket.broadcast.emit('ride:location', loc);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  const nets = os.networkInterfaces();
  const lanIps = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) lanIps.push(net.address);
    }
  }
  console.log(`\n================================================`);
  console.log(`RidePool Hanamkonda Real-Time Server is LIVE!`);
  console.log(`Desktop URL: http://localhost:${PORT}`);
  if (lanIps.length) {
    lanIps.forEach((ip) => console.log(`Mobile URL (open on BOTH phones): http://${ip}:${PORT}`));
  }
  console.log(`================================================\n`);
});
