begin;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null,
  role text not null default 'viewer' check (role in ('admin', 'viewer')),
  is_active boolean not null default false,
  language text not null default 'en' check (language in ('en', 'id', 'ja')),
  timezone text not null default 'Asia/Jakarta' check (timezone in ('Asia/Jakarta', 'Asia/Tokyo', 'UTC')),
  units text not null default 'metric' check (units in ('metric', 'imperial')),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
revoke all on public.profiles from public, anon, authenticated;
grant select, update on public.profiles to service_role;

create function public.provision_station_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name, role, is_active)
  values (new.id, new.email, coalesce(nullif(new.raw_user_meta_data->>'full_name', ''), new.email),
          coalesce(new.raw_app_meta_data->>'station_role', 'viewer'),
          coalesce((new.raw_app_meta_data->>'station_active')::boolean, false));
  return new;
end;
$$;
revoke all on function public.provision_station_profile() from public, anon, authenticated;
create trigger provision_station_user after insert on auth.users
for each row execute function public.provision_station_profile();

insert into public.profiles (id, email, full_name)
select id, email, coalesce(nullif(raw_user_meta_data->>'full_name', ''), email)
from auth.users where email is not null on conflict (id) do nothing;
commit;
