-- Phase 3: Campaign Homebrew Forge & Live Player Grant Notifications

create table if not exists public.homebrew_entries (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (
    kind in ('class', 'subclass', 'race', 'spell', 'weapon', 'armor', 'item', 'feat', 'blessing', 'curse')
  ),
  name text not null,
  source text not null default 'Dumat Homebrew',
  ruleset text not null default '2014',
  summary text not null default '',
  data jsonb not null,
  is_public_to_players boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_homebrew_entries_kind on public.homebrew_entries(kind);

drop trigger if exists trg_homebrew_entries_updated_at on public.homebrew_entries;
create trigger trg_homebrew_entries_updated_at
  before update on public.homebrew_entries
  for each row execute function public.touch_updated_at();

create table if not exists public.player_notifications (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  character_id uuid references public.characters(id) on delete cascade,
  character_name text not null,
  title text not null,
  message text not null,
  kind text not null default 'grant',
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_player_notifications_player
  on public.player_notifications(player_id, created_at desc);

alter table public.homebrew_entries enable row level security;
alter table public.player_notifications enable row level security;

grant select, insert, update, delete on public.homebrew_entries to service_role;
grant select, insert, update, delete on public.player_notifications to service_role;
