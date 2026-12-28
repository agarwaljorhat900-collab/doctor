-- ============================================================================
-- CuraOS — Phase 11: e-Prescription Builder, Formulary & Templates
-- ============================================================================

create table if not exists public.medicine_formulary (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid references public.clinics(id) on delete cascade,
  brand_name text not null,
  generic_name text not null,
  strength text not null,
  form text not null default 'Tablet',
  default_dosage text not null default '1-0-1',
  default_duration text not null default '5 days',
  timing text not null default 'After food',
  is_favourite boolean not null default false
);

create table if not exists public.prescriptions (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  rx_number text not null unique,
  patient_id uuid references public.patient_profiles(id) on delete set null,
  patient_name text not null,
  patient_phone text not null,
  patient_email text,
  doctor_name text not null,
  vitals jsonb not null default '{}'::jsonb,
  diagnosis text not null,
  medicines jsonb not null default '[]'::jsonb,
  lab_tests text[] not null default '{}',
  advice text,
  follow_up_date date,
  created_at timestamptz not null default now()
);

alter table public.medicine_formulary enable row level security;
alter table public.prescriptions enable row level security;

create policy "prescriptions_clinic_isolation" on public.prescriptions
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));
