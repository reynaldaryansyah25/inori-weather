\set ON_ERROR_STOP on
\getenv app_password POSTGRES_APP_PASSWORD

begin;

create role inori_app login password :'app_password';
revoke connect on database inori_weather from public;
grant connect on database inori_weather to inori_app;

create table public.station_users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email)),
  password_hash text not null,
  full_name text not null,
  role text not null default 'viewer' check (role in ('admin', 'viewer')),
  is_active boolean not null default true,
  timezone text not null default 'Asia/Jakarta' check (timezone in ('Asia/Jakarta', 'Asia/Tokyo', 'UTC')),
  units text not null default 'metric' check (units in ('metric', 'imperial')),
  failed_logins integer not null default 0 check (failed_logins >= 0),
  login_window_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.station_sessions (
  token_digest bytea primary key check (octet_length(token_digest) = 32),
  user_id uuid not null references public.station_users(id) on delete cascade,
  expires_at timestamptz not null
);

create index station_sessions_user_idx on public.station_sessions (user_id);
create index station_sessions_expiry_idx on public.station_sessions (expires_at);

grant usage on schema public to inori_app;
grant select, insert, update on public.station_users to inori_app;
grant select, insert, delete on public.station_sessions to inori_app;

commit;
