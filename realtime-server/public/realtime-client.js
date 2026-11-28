// RidePool Real-Time Client Helper
// Include <script src="/socket.io/socket.io.js"></script> and this file when deploying with server/index.js.

export function createRidePoolClient(baseUrl = '') {
  let token = null;
  try {
    token = localStorage.getItem('ridepool_jwt');
  } catch (_) {}

  const headers = () => ({
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  });

  async function request(path, options = {}) {
    const res = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: { ...headers(), ...(options.headers || {}) }
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  }

  return {
    async register(payload) {
      const data = await request('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) });
      token = data.token;
      try { localStorage.setItem('ridepool_jwt', token); } catch (_) {}
      return data;
    },
    async login(email, password) {
      const data = await request('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
      token = data.token;
      try { localStorage.setItem('ridepool_jwt', token); } catch (_) {}
      return data;
    },
    getRides: (scope) => request(`/api/rides${scope ? `?scope=${encodeURIComponent(scope)}` : ''}`),
    publishRide: (ride) => request('/api/rides', { method: 'POST', body: JSON.stringify(ride) }),
    bookSeat: (rideId, seats, paymentMethod) =>
      request('/api/bookings', { method: 'POST', body: JSON.stringify({ rideId, seats, paymentMethod }) }),
    createRazorpayOrder: (amount) =>
      request('/api/payments/razorpay-order', { method: 'POST', body: JSON.stringify({ amount }) }),
    connectSocket(onEvents = {}) {
      if (typeof window.io !== 'function') return null;
      const socket = window.io(baseUrl || undefined);
      if (onEvents.onRideCreated) socket.on('rides:created', onEvents.onRideCreated);
      if (onEvents.onRideUpdated) socket.on('rides:updated', onEvents.onRideUpdated);
      if (onEvents.onLocation) socket.on('ride:location', onEvents.onLocation);
      return socket;
    }
  };
}
