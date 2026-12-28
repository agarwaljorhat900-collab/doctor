-- ============================================================================
-- CuraOS — Phase 5: Complete Patient CRM, Visits, Reports & Interaction Timeline
-- ============================================================================

create table if not exists public.patient_profiles (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  mrn text not null,
  full_name text not null,
  age int,
  gender text,
  dob date,
  phone text not null,
  email text,
  address text,
  occupation text,
  blood_group text,
  emergency_contact_name text,
  emergency_contact_phone text,
  emergency_contact_relation text,
  medical_history text,
  allergies text[] not null default '{}',
  chronic_diseases text[] not null default '{}',
  current_medicines text[] not null default '{}',
  insurance_provider text,
  insurance_policy_number text,
  insurance_valid_till date,
  abha_id text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(clinic_id, mrn)
);

create table if not exists public.patient_visits (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid not null references public.patient_profiles(id) on delete cascade,
  visit_date date not null,
  doctor_name text not null,
  chief_complaint text not null,
  diagnosis text,
  vitals jsonb not null default '{}'::jsonb,
  prescription_summary text,
  created_at timestamptz not null default now()
);

create table if not exists public.patient_reports (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid not null references public.patient_profiles(id) on delete cascade,
  title text not null,
  category text not null default 'Lab Report',
  file_name text not null,
  file_url text not null,
  uploaded_by text not null,
  uploaded_at timestamptz not null default now()
);

create table if not exists public.patient_timeline_events (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid not null references public.patient_profiles(id) on delete cascade,
  event_type text not null,
  title text not null,
  description text not null,
  actor_name text not null,
  actor_role text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_patient_profiles_phone on public.patient_profiles(clinic_id, phone);
create index if not exists idx_patient_profiles_abha on public.patient_profiles(clinic_id, abha_id);
create index if not exists idx_patient_timeline_patient on public.patient_timeline_events(patient_id, created_at desc);

alter table public.patient_profiles enable row level security;
alter table public.patient_visits enable row level security;
alter table public.patient_reports enable row level security;
alter table public.patient_timeline_events enable row level security;

create policy "patient_profiles_clinic_isolation" on public.patient_profiles
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));

create policy "patient_visits_clinic_isolation" on public.patient_visits
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));

create policy "patient_reports_clinic_isolation" on public.patient_reports
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));

create policy "patient_timeline_clinic_isolation" on public.patient_timeline_events
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));
