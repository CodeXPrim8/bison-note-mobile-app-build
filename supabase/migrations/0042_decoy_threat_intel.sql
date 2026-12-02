-- Decoy admin honeypot + threat intelligence for Super Admin.
-- Service-role writes only; no public/anon access to incident rows.

create table if not exists public.bu_decoy_events (
  id uuid primary key default gen_random_uuid(),
  session_id text,
  event_type text not null,
  severity text not null default 'info',
  path text,
  method text,
  ip inet,
  ip_raw text,
  user_agent text,
  referer text,
  accept_language text,
  country text,
  city text,
  username_attempt text,
  password_len integer,
  password_fingerprint text,
  risk_score integer not null default 0,
  tags text[] not null default '{}',
  headers jsonb not null default '{}'::jsonb,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.bu_decoy_incidents (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  summary text not null default '',
  severity text not null default 'medium',
  status text not null default 'open',
  primary_ip text,
  session_id text,
  risk_score integer not null default 0,
  event_count integer not null default 1,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  tags text[] not null default '{}',
  iocs jsonb not null default '{}'::jsonb,
  notes text,
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists bu_decoy_events_created_idx
  on public.bu_decoy_events (created_at desc);
create index if not exists bu_decoy_events_session_idx
  on public.bu_decoy_events (session_id, created_at desc);
create index if not exists bu_decoy_events_ip_idx
  on public.bu_decoy_events (ip_raw, created_at desc);
create index if not exists bu_decoy_events_type_idx
  on public.bu_decoy_events (event_type, created_at desc);
create index if not exists bu_decoy_incidents_status_idx
  on public.bu_decoy_incidents (status, last_seen_at desc);
create index if not exists bu_decoy_incidents_severity_idx
  on public.bu_decoy_incidents (severity, last_seen_at desc);

alter table public.bu_decoy_events enable row level security;
alter table public.bu_decoy_incidents enable row level security;

grant all on public.bu_decoy_events to service_role;
grant all on public.bu_decoy_incidents to service_role;
