-- Phase 4: Stable Codex IDs for idempotent imports & Private Storage bucket for protected character/summon artwork

alter table public.characters
  add column if not exists codex_id text;

create unique index if not exists idx_characters_codex_id_unique
  on public.characters(codex_id)
  where codex_id is not null;

-- Private storage bucket (public = false). Only service_role via Edge Functions can upload or issue signed URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'codex-assets',
  'codex-assets',
  false,
  10485760,
  array['image/webp', 'image/png', 'image/jpeg']
)
on conflict (id) do update
  set public = false,
      file_size_limit = 10485760,
      allowed_mime_types = array['image/webp', 'image/png', 'image/jpeg'];
