-- Phase 3 Update: Configurable Player Permissions & Approval Queue

alter table public.characters
  add column if not exists player_permissions jsonb;

create table if not exists public.campaign_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_campaign_settings_updated_at on public.campaign_settings;
create trigger trg_campaign_settings_updated_at
  before update on public.campaign_settings
  for each row execute function public.touch_updated_at();

create table if not exists public.character_change_requests (
  id uuid primary key default gen_random_uuid(),
  character_id uuid not null references public.characters(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  player_name text not null,
  character_name text not null,
  change_type text not null,
  summary text not null,
  proposed_sheet jsonb not null,
  status text not null check (status in ('pending', 'approved', 'rejected')) default 'pending',
  reviewer_note text not null default '',
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create index if not exists idx_change_requests_status
  on public.character_change_requests(status, created_at desc);

alter table public.campaign_settings enable row level security;
alter table public.character_change_requests enable row level security;

grant select, insert, update, delete on public.campaign_settings to service_role;
grant select, insert, update, delete on public.character_change_requests to service_role;
