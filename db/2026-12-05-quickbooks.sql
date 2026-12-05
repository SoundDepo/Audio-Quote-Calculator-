-- QuickBooks connections (Dec 5 2026)
-- One row per device that connected QuickBooks. Only the server (service role) can read or write these:
-- RLS is on and there are no policies, so the public anon key gets nothing.
-- device_hash = SHA-256 of a random key that lives only on the mixer's device.

begin;

create table if not exists public.qbo_connections (
  device_hash         text primary key,
  realm_id            text not null,
  env                 text not null default 'sandbox',
  access_token        text not null,
  refresh_token       text not null,
  access_expires_at   timestamptz not null,
  refresh_expires_at  timestamptz,
  company_name        text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create table if not exists public.qbo_oauth_states (
  state        text primary key,
  device_hash  text not null,
  created_at   timestamptz not null default now()
);

alter table public.qbo_connections  enable row level security;
alter table public.qbo_oauth_states enable row level security;
revoke all on public.qbo_connections  from anon, authenticated;
revoke all on public.qbo_oauth_states from anon, authenticated;

commit;

-- Undo:
--   drop table if exists public.qbo_oauth_states;
--   drop table if exists public.qbo_connections;
