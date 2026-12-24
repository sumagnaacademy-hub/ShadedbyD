-- Shaded by D — income calendar
-- Run this whole file once in Supabase: Dashboard → SQL Editor → New query → paste → Run.
-- BEFORE running: replace owner@example.com (near the bottom) with the email YOU will sign in with.

-- ───────────── Tables ─────────────

-- Who is allowed to use the app, and as what. The owner manages this list from the Team tab.
create table if not exists public.allowed_emails (
  email text primary key check (email = lower(email)),
  role  text not null default 'staff' check (role in ('owner','staff')),
  added_at timestamptz not null default now()
);

-- One row per signed-up person. role is copied from allowed_emails (null = not allowed in).
create table if not exists public.profiles (
  id    uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  name  text not null default '',
  role  text check (role in ('owner','staff')),
  created_at timestamptz not null default now()
);

-- Every amount logged: money made, spent, or saved.
create table if not exists public.entries (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  day        date not null,
  kind       text not null check (kind in ('in','out','save')),
  category   text not null default '',
  amount     numeric(12,2) not null check (amount >= 0),
  clients    integer not null default 0 check (clients >= 0),
  note       text not null default '' check (char_length(note) <= 200),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists entries_user_day on public.entries (user_id, day);
create index if not exists entries_day on public.entries (day);

-- Business settings (single row).
create table if not exists public.settings (
  id       int primary key default 1 check (id = 1),
  name     text not null default 'Shaded by D',
  currency text not null default 'GH₵',
  fx       jsonb not null default '{}'::jsonb   -- the owner's own exchange rates, e.g. {"USD": 12.1}
);
insert into public.settings (id) values (1) on conflict (id) do nothing;

-- ───────────── Helper functions ─────────────

create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() = 'owner', false)
$$;

create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('owner','staff'), false)
$$;

-- New sign-up → create their profile, with the role from the allowed list (or none).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, name, role)
  values (
    new.id,
    lower(new.email),
    coalesce(new.raw_user_meta_data->>'name', ''),
    (select role from public.allowed_emails where email = lower(new.email))
  )
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Adding / removing someone from the allowed list updates their access straight away.
create or replace function public.sync_role() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    update public.profiles set role = null where email = old.email;
    return old;
  end if;
  update public.profiles set role = new.role where email = new.email;
  return new;
end $$;
drop trigger if exists allowed_emails_sync on public.allowed_emails;
create trigger allowed_emails_sync after insert or update or delete on public.allowed_emails
  for each row execute function public.sync_role();

-- Stop the owner removing themselves by accident.
create or replace function public.protect_owner() returns trigger
language plpgsql as $$
begin
  if old.role = 'owner' and (select count(*) from public.allowed_emails where role = 'owner') <= 1 then
    raise exception 'You cannot remove the only owner';
  end if;
  return old;
end $$;
drop trigger if exists allowed_emails_protect on public.allowed_emails;
create trigger allowed_emails_protect before delete on public.allowed_emails
  for each row execute function public.protect_owner();

-- ───────────── Security rules (row level security) ─────────────

alter table public.allowed_emails enable row level security;
alter table public.profiles       enable row level security;
alter table public.entries        enable row level security;
alter table public.settings       enable row level security;

-- Allowed list: owner only.
drop policy if exists "owner manages allowed emails" on public.allowed_emails;
create policy "owner manages allowed emails" on public.allowed_emails
  for all to authenticated using (public.is_owner()) with check (public.is_owner());

-- Profiles: everyone sees their own; the owner sees everyone. People may only change their own name.
drop policy if exists "see own or owner sees all" on public.profiles;
create policy "see own or owner sees all" on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_owner());
drop policy if exists "update own name" on public.profiles;
create policy "update own name" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
revoke update on public.profiles from authenticated;
grant update (name) on public.profiles to authenticated;

-- Entries: staff read and write only their own; the owner reads and writes everyone's.
drop policy if exists "read entries" on public.entries;
create policy "read entries" on public.entries
  for select to authenticated using ((user_id = auth.uid() and public.is_member()) or public.is_owner());
drop policy if exists "add entries" on public.entries;
create policy "add entries" on public.entries
  for insert to authenticated with check ((user_id = auth.uid() and public.is_member()) or public.is_owner());
drop policy if exists "change entries" on public.entries;
create policy "change entries" on public.entries
  for update to authenticated using ((user_id = auth.uid() and public.is_member()) or public.is_owner())
  with check ((user_id = auth.uid() and public.is_member()) or public.is_owner());
drop policy if exists "delete entries" on public.entries;
create policy "delete entries" on public.entries
  for delete to authenticated using ((user_id = auth.uid() and public.is_member()) or public.is_owner());

-- Settings: every member can read; only the owner can change.
drop policy if exists "members read settings" on public.settings;
create policy "members read settings" on public.settings
  for select to authenticated using (public.is_member());
drop policy if exists "owner changes settings" on public.settings;
create policy "owner changes settings" on public.settings
  for update to authenticated using (public.is_owner()) with check (public.is_owner());

-- Live updates: new entries appear on other phones without refreshing.
do $$ begin
  alter publication supabase_realtime add table public.entries;
exception when duplicate_object then null; end $$;

-- ───────────── Make yourself the owner ─────────────
-- Replace the email below with yours, then run. You can run this part again later on its own.
insert into public.allowed_emails (email, role) values (lower('owner@example.com'), 'owner')
  on conflict (email) do update set role = 'owner';
