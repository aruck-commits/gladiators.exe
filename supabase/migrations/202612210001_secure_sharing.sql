create extension if not exists pgcrypto;

create table if not exists public.shares (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{16,128}$'),
  owner_id uuid not null references auth.users(id) on delete cascade,
  document_reference text not null,
  document_version integer not null check (document_version > 0),
  object_path text not null unique,
  encrypted_metadata jsonb not null,
  access_mode text not null check (access_mode in ('secret-link', 'password')),
  status text not null check (status in ('uploading', 'active', 'revoked', 'expired')),
  expires_at timestamptz,
  watermark boolean not null default false,
  classification text,
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.share_recipients (
  id uuid primary key default gen_random_uuid(),
  share_id text not null references public.shares(id) on delete cascade,
  recipient_email text not null check (length(recipient_email) between 3 and 320),
  permission text not null check (permission in ('VIEWER', 'COMMENTER', 'EDITOR', 'DOWNLOADER')),
  invitation_status text not null default 'pending' check (invitation_status in ('pending', 'invited', 'accepted', 'revoked')),
  created_at timestamptz not null default timezone('utc', now()),
  unique (share_id, recipient_email)
);

create table if not exists public.share_key_wrappers (
  id uuid primary key default gen_random_uuid(),
  share_id text not null references public.shares(id) on delete cascade,
  wrapping_method text not null check (wrapping_method = 'password'),
  kdf_algorithm text not null,
  kdf_parameters jsonb not null,
  wrapper jsonb not null,
  created_at timestamptz not null default timezone('utc', now()),
  unique (share_id)
);

create table if not exists public.share_events (
  id uuid primary key default gen_random_uuid(),
  share_id text not null references public.shares(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  actor_label text,
  event_type text not null check (event_type in ('share_created', 'invitation_sent', 'recipient_accessed', 'recipient_viewed', 'recipient_downloaded', 'comment_added', 'recipient_edited', 'permissions_changed', 'share_expired', 'share_revoked')),
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.share_comments (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{16,128}$'),
  share_id text not null references public.shares(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  author_label text,
  encrypted_content jsonb not null,
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.share_versions (
  id uuid primary key default gen_random_uuid(),
  share_id text not null references public.shares(id) on delete cascade,
  object_path text not null,
  revision integer not null check (revision > 0),
  created_at timestamptz not null default timezone('utc', now()),
  unique (share_id, revision)
);

create index if not exists shares_owner_idx on public.shares(owner_id, created_at desc);
create index if not exists share_recipients_email_idx on public.share_recipients(lower(recipient_email));
create index if not exists share_events_share_idx on public.share_events(share_id, created_at desc);

alter table public.shares enable row level security;
alter table public.share_recipients enable row level security;
alter table public.share_key_wrappers enable row level security;
alter table public.share_events enable row level security;
alter table public.share_comments enable row level security;
alter table public.share_versions enable row level security;

create or replace function public.share_recipient_permission(target_share_id text, target_email text) returns text language sql security definer set search_path = public as $$ select r.permission from public.share_recipients r where r.share_id = target_share_id and lower(r.recipient_email) = lower(target_email) and r.invitation_status <> 'revoked' limit 1 $$;

create policy shares_owner_read on public.shares for select to authenticated using (owner_id = auth.uid() or public.share_recipient_permission(shares.id, coalesce(auth.jwt()->>'email', '')) is not null);
create policy shares_owner_insert on public.shares for insert to authenticated with check (owner_id = auth.uid());
create policy shares_owner_update on public.shares for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy recipients_owner_or_self_read on public.share_recipients for select to authenticated using (exists (select 1 from public.shares s where s.id = share_recipients.share_id and s.owner_id = auth.uid()) or lower(recipient_email) = lower(coalesce(auth.jwt()->>'email', '')));
create policy recipients_owner_insert on public.share_recipients for insert to authenticated with check (exists (select 1 from public.shares s where s.id = share_recipients.share_id and s.owner_id = auth.uid()));
create policy recipients_owner_update on public.share_recipients for update to authenticated using (exists (select 1 from public.shares s where s.id = share_recipients.share_id and s.owner_id = auth.uid())) with check (exists (select 1 from public.shares s where s.id = share_recipients.share_id and s.owner_id = auth.uid()));

create policy wrappers_owner_read on public.share_key_wrappers for select to authenticated using (exists (select 1 from public.shares s where s.id = share_key_wrappers.share_id and s.owner_id = auth.uid()));
create policy wrappers_owner_insert on public.share_key_wrappers for insert to authenticated with check (exists (select 1 from public.shares s where s.id = share_key_wrappers.share_id and s.owner_id = auth.uid()));

create policy events_owner_read on public.share_events for select to authenticated using (exists (select 1 from public.shares s where s.id = share_events.share_id and s.owner_id = auth.uid()));
create policy comments_authorized_read on public.share_comments for select to authenticated using (exists (select 1 from public.shares s where s.id = share_comments.share_id and (s.owner_id = auth.uid() or public.share_recipient_permission(s.id, coalesce(auth.jwt()->>'email', '')) in ('COMMENTER', 'EDITOR'))));
create policy comments_authorized_insert on public.share_comments for insert to authenticated with check (author_id = auth.uid() and exists (select 1 from public.shares s where s.id = share_comments.share_id and (s.owner_id = auth.uid() or public.share_recipient_permission(s.id, coalesce(auth.jwt()->>'email', '')) in ('COMMENTER', 'EDITOR'))));
create policy versions_owner_read on public.share_versions for select to authenticated using (exists (select 1 from public.shares s where s.id = share_versions.share_id and s.owner_id = auth.uid()));

insert into storage.buckets (id, name, public) values ('dpriv-shares', 'dpriv-shares', false) on conflict (id) do update set public = false;

-- Storage access is intentionally server-mediated only: the dpriv-shares bucket has
-- no storage.objects policies for anon/authenticated roles, so clients must go
-- through the authorized /api/shares routes (service-role Storage API).

comment on table public.shares is 'Only encrypted share metadata and object references. Document content and raw keys never belong here.';
