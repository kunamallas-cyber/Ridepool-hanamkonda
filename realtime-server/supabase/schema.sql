-- RidePool PostgreSQL Schema for Supabase
-- Run this entire file in the Supabase SQL Editor.

create extension if not exists "pgcrypto";

-- 1. Users / Commuter Profiles
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text unique not null,
  phone text,
  password_hash text not null,
  company text default '',
  role text default 'Both Rider & Driver',
  verified_work boolean default false,
  wallet_balance integer not null default 500 check (wallet_balance >= 0),
  created_at timestamptz not null default now()
);

-- 2. Rides (City Commute & Intercity)
create table if not exists public.rides (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid references public.users(id) on delete set null,
  driver_name text not null,
  company text default 'Verified Commuter',
  scope text not null check (scope in ('city', 'intercity')),
  vehicle_type text not null check (vehicle_type in ('car', 'bike')),
  vehicle_model text not null,
  plate text not null,
  from_hub text not null,
  to_hub text not null,
  travel_date text default 'Today',
  departure_time text not null,
  seats_total integer not null check (seats_total between 1 and 6),
  seats_left integer not null check (seats_left >= 0),
  price_per_seat integer not null check (price_per_seat >= 10),
  luggage text,
  verified_work boolean default true,
  women_only boolean default false,
  instant_book boolean default true,
  ac boolean default true,
  status text not null default 'active' check (status in ('active', 'completed', 'cancelled')),
  created_at timestamptz not null default now()
);

-- 3. Bookings
create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  ride_id uuid not null references public.rides(id) on delete cascade,
  rider_id uuid not null references public.users(id) on delete cascade,
  seats integer not null check (seats between 1 and 4),
  total_fare integer not null check (total_fare >= 0),
  payment_method text not null,
  razorpay_order_id text,
  boarding_otp text not null,
  status text not null default 'Confirmed' check (status in ('Confirmed', 'Completed', 'Cancelled')),
  created_at timestamptz not null default now()
);

-- 4. Saved Payment Methods (UPI IDs / Masked Cards)
create table if not exists public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  method_type text not null check (method_type in ('UPI', 'Card')),
  label text not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

-- 5. Wallet & Payment Ledger
create table if not exists public.wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  title text not null,
  method text not null,
  amount integer not null check (amount > 0),
  tx_type text not null check (tx_type in ('credit', 'debit')),
  created_at timestamptz not null default now()
);

-- 6. Live Driver GPS Locations (for Real-Time Tracking)
create table if not exists public.live_locations (
  ride_id uuid primary key references public.rides(id) on delete cascade,
  lat double precision not null,
  lng double precision not null,
  heading double precision default 0,
  updated_at timestamptz not null default now()
);

-- Atomic Seat Booking Function (prevents race conditions / double booking)
create or replace function public.book_ride_seat(
  p_ride_id uuid,
  p_rider_id uuid,
  p_seats integer,
  p_payment_method text
) returns public.bookings
language plpgsql
security definer
as $$
declare
  v_ride public.rides;
  v_user public.users;
  v_total integer;
  v_otp text;
  v_booking public.bookings;
begin
  select * into v_ride from public.rides where id = p_ride_id for update;
  if not found or v_ride.status <> 'active' then
    raise exception 'Ride not found or inactive';
  end if;
  if v_ride.seats_left < p_seats then
    raise exception 'Not enough seats remaining';
  end if;

  v_total := v_ride.price_per_seat * p_seats;

  if p_payment_method = 'RidePool Wallet' then
    select * into v_user from public.users where id = p_rider_id for update;
    if v_user.wallet_balance < v_total then
      raise exception 'Insufficient wallet balance';
    end if;
    update public.users set wallet_balance = wallet_balance - v_total where id = p_rider_id;
  end if;

  update public.rides set seats_left = seats_left - p_seats where id = p_ride_id;

  v_otp := lpad((floor(random() * 9000) + 1000)::int::text, 4, '0');

  insert into public.bookings (ride_id, rider_id, seats, total_fare, payment_method, boarding_otp)
  values (p_ride_id, p_rider_id, p_seats, v_total, p_payment_method, v_otp)
  returning * into v_booking;

  insert into public.wallet_transactions (user_id, title, method, amount, tx_type)
  values (p_rider_id, 'Carpool Booking: ' || v_ride.from_hub || ' -> ' || v_ride.to_hub, p_payment_method, v_total, 'debit');

  return v_booking;
end;
$$;

-- Enable Row Level Security
alter table public.users enable row level security;
alter table public.rides enable row level security;
alter table public.bookings enable row level security;
alter table public.payment_methods enable row level security;
alter table public.wallet_transactions enable row level security;
alter table public.live_locations enable row level security;

-- Enable Supabase Realtime for rides, bookings, and live driver GPS
alter publication supabase_realtime add table public.rides;
alter publication supabase_realtime add table public.bookings;
alter publication supabase_realtime add table public.live_locations;
