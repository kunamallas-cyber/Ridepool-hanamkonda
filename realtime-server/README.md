# RidePool — Real-Time Carpooling Starter Project

A full-stack starter kit for **RidePool** (City Commute + Intercity Carpooling) built with **Node.js, Express, Socket.IO, Supabase (PostgreSQL), and Razorpay**.

## Project Structure
- `public/index.html` — Full RidePool web UI (City & Intercity search, Offer a Ride, Profile Menu, Login/Register, Payments & Wallet, interactive Leaflet map).
- `public/realtime-client.js` — Ready-to-use client helper for REST APIs + Socket.IO live updates.
- `server/index.js` — Express + Socket.IO backend with JWT auth, real-time ride broadcasts, atomic seat booking, Razorpay order creation, and live driver GPS rooms.
- `supabase/schema.sql` — Complete PostgreSQL schema with Row Level Security (RLS), atomic `book_ride_seat` RPC function, and Realtime publication setup.
- `.env.example` — Environment variable template.

## Option 1: Instant Real-Time Local Testing (No Database Needed)
1. Install Node.js 18+.
2. Unzip this folder and run:
   ```bash
   npm install
   cp .env.example .env
   npm start
   ```
3. Open `http://localhost:4000` on your computer—or `http://<your-computer-lan-ip>:4000` on multiple phones on the same Wi-Fi—to test live.

## Option 2: Production Setup (Supabase + Razorpay)
1. Create a free project at **Supabase**, open the **SQL Editor**, and run `supabase/schema.sql`.
2. Copy your Supabase Project URL and Service Role Key into `.env` (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`).
3. Create a **Razorpay** account and add `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` (Test Mode keys work immediately for UPI/card testing).
4. Deploy `server/index.js` to **Render**, **Railway**, or **Fly.io** so riders and drivers can connect from any mobile network.
