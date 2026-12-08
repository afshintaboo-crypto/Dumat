-- Dumat Character Codex — Phase 1 Core Schema
-- All tables lock down public/anon access via RLS; Edge Functions mediate authorized access.

create extension if not exists pgcrypto;

-- 1. Players (no passwords/emails required)
create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  display_name text not null,
  normalized_name text not null unique,
  notes text not null default '',
  created_at timestamptz not null default now()
);

-- 2. Player Devices (device-bound token + DM approval)
create table if not exists public.player_devices (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  device_label text not null,
  token_hash text not null unique,
  verification_code text not null,
  status text not null check (status in ('pending', 'approved', 'revoked')) default 'pending',
  last_seen_at timestamptz not null default now(),
  approved_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_player_devices_player_id on public.player_devices(player_id);
create index if not exists idx_player_devices_status on public.player_devices(status);

-- 3. Dungeon Master Sessions (hashed opaque session tokens)
create table if not exists public.dm_sessions (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  label text not null default 'DM Session',
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

-- 4. DM Login Attempt Tracking (rate limiting)
create table if not exists public.dm_login_attempts (
  id bigserial primary key,
  client_key text not null,
  success boolean not null default false,
  attempted_at timestamptz not null default now()
);

create index if not exists idx_dm_login_attempts_lookup
  on public.dm_login_attempts(client_key, attempted_at desc);

-- 5. Characters (modular JSONB sheet + DM-only private notes)
create table if not exists public.characters (
  id uuid primary key default gen_random_uuid(),
  player_id uuid references public.players(id) on delete set null,
  name text not null,
  ruleset text not null check (ruleset in ('2014', '2024', 'homebrew')) default '2014',
  sheet jsonb not null,
  dm_notes text not null default '',
  revision integer not null default 1,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_characters_player_id on public.characters(player_id);
create index if not exists idx_characters_archived on public.characters(archived);

-- 6. Character Change History (snapshots for DM audit & 1-click restore)
create table if not exists public.character_history (
  id uuid primary key default gen_random_uuid(),
  character_id uuid not null references public.characters(id) on delete cascade,
  revision integer not null,
  actor_role text not null check (actor_role in ('dm', 'player', 'system')),
  actor_name text not null,
  summary text not null,
  snapshot jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_character_history_char
  on public.character_history(character_id, created_at desc);

-- 7. Shared & Secret Dice Rolls
create table if not exists public.dice_rolls (
  id uuid primary key default gen_random_uuid(),
  character_id uuid references public.characters(id) on delete set null,
  character_name text not null,
  roller_name text not null,
  roller_role text not null check (roller_role in ('dm', 'player')),
  label text not null,
  expression text not null,
  mode text not null check (mode in ('normal', 'advantage', 'disadvantage')) default 'normal',
  rolls integer[] not null,
  modifier integer not null default 0,
  total integer not null,
  is_secret boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_dice_rolls_created on public.dice_rolls(created_at desc);

-- Auto-update updated_at on character updates
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_characters_updated_at on public.characters;
create trigger trg_characters_updated_at
  before update on public.characters
  for each row execute function public.touch_updated_at();

-- Enable RLS across all tables (zero public/anon table access)
alter table public.players enable row level security;
alter table public.player_devices enable row level security;
alter table public.dm_sessions enable row level security;
alter table public.dm_login_attempts enable row level security;
alter table public.characters enable row level security;
alter table public.character_history enable row level security;
alter table public.dice_rolls enable row level security;
