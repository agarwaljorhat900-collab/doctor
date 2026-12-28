-- ============================================================================
-- CuraOS — Phase 23: Future-Ready Architecture (Telehealth, AI, Labs, Mobile)
-- ============================================================================

create table if not exists public.clinic_branches (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  branch_code text not null,
  name text not null,
  city text not null,
  address text,
  is_primary boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(clinic_id, branch_code)
);

create table if not exists public.teleconsultation_sessions (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  appointment_id uuid references public.crm_appointments(id) on delete set null,
  room_code text not null unique,
  provider text not null default 'webrtc_livekit',
  status text not null default 'scheduled' check (status in ('scheduled', 'active', 'ended')),
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.partner_integrations (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  integration_type text not null check (integration_type in ('lab', 'pharmacy', 'marketplace', 'ai_cds')),
  partner_name text not null,
  webhook_url text,
  is_enabled boolean not null default false,
  config jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.clinic_branches enable row level security;
alter table public.teleconsultation_sessions enable row level security;
alter table public.partner_integrations enable row level security;

create policy "branches_clinic_isolation" on public.clinic_branches
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));

create policy "teleconsult_clinic_isolation" on public.teleconsultation_sessions
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));

create policy "partner_integrations_clinic_isolation" on public.partner_integrations
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));
