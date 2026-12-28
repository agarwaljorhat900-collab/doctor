-- ============================================================================
-- CuraOS — Multi-Tenant Healthcare CRM PostgreSQL / Supabase Schema (Phase 1)
-- ============================================================================
-- Supports: Individual Doctors, Clinics, Hospitals, Dentists, Physiotherapists,
-- Psychologists, Dermatologists, Pediatricians, and Multi-Specialty Practices.
-- Security: Strict multi-tenant isolation via Supabase Row-Level Security (RLS).
-- ============================================================================

create extension if not exists "uuid-ossp";

-- 1. Enumerated Types
do $$ begin
  create type public.specialty_type as enum (
    'general_physician',
    'dentist',
    'physiotherapist',
    'psychologist',
    'dermatologist',
    'pediatrician',
    'hospital_multispecialty',
    'other'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.member_role as enum (
    'owner',
    'doctor',
    'receptionist',
    'nurse',
    'billing_admin',
    'viewer'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.appointment_status as enum (
    'scheduled',
    'checked_in',
    'in_consultation',
    'completed',
    'cancelled',
    'no_show'
  );
exception when duplicate_object then null; end $$;

-- 2. Clinics / Tenants
create table if not exists public.clinics (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  slug text unique not null,
  specialty public.specialty_type not null default 'general_physician',
  phone text,
  email text,
  address text,
  city text,
  country text default 'IN',
  timezone text not null default 'Asia/Kolkata',
  currency text not null default 'INR',
  google_place_id text,
  latitude numeric(9,6),
  longitude numeric(9,6),
  logo_url text,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Clinic Memberships (Users <-> Clinics with RBAC)
create table if not exists public.clinic_members (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null,
  role public.member_role not null default 'doctor',
  specialty_title text,
  license_number text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(clinic_id, user_id)
);

-- 4. Patients (Core CRM Entity — expanded in Phase 2)
create table if not exists public.patients (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  mrn text not null, -- Medical Record Number (per clinic)
  first_name text not null,
  last_name text not null,
  phone text not null,
  email text,
  date_of_birth date,
  gender text,
  blood_group text,
  allergies text[] default '{}',
  tags text[] default '{}',
  whatsapp_opt_in boolean not null default true,
  sms_opt_in boolean not null default true,
  email_opt_in boolean not null default true,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(clinic_id, mrn)
);

-- 5. Appointments (Core Scheduling Entity — expanded in Phase 3)
create table if not exists public.appointments (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  doctor_id uuid references public.clinic_members(id),
  title text not null default 'Consultation',
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status public.appointment_status not null default 'scheduled',
  token_number int,
  visit_type text not null default 'in_person', -- in_person | video | follow_up
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 6. Audit Logs (HIPAA / DISHA aligned)
create table if not exists public.audit_logs (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  actor_user_id uuid references auth.users(id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  ip_address text,
  created_at timestamptz not null default now()
);

-- Indexes for fast multi-tenant queries
create index if not exists idx_clinic_members_user on public.clinic_members(user_id);
create index if not exists idx_clinic_members_clinic on public.clinic_members(clinic_id);
create index if not exists idx_patients_clinic_phone on public.patients(clinic_id, phone);
create index if not exists idx_appointments_clinic_starts on public.appointments(clinic_id, starts_at);
create index if not exists idx_audit_logs_clinic_created on public.audit_logs(clinic_id, created_at desc);

-- ============================================================================
-- Row-Level Security (RLS) Helper & Policies
-- ============================================================================
create or replace function public.is_clinic_member(target_clinic_id uuid)
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1
    from public.clinic_members cm
    where cm.clinic_id = target_clinic_id
      and cm.user_id = auth.uid()
      and cm.is_active = true
  );
$$;

alter table public.clinics enable row level security;
alter table public.clinic_members enable row level security;
alter table public.patients enable row level security;
alter table public.appointments enable row level security;
alter table public.audit_logs enable row level security;

-- Clinics: members can view their clinics; authenticated users can create a clinic
create policy "clinics_select_member" on public.clinics
  for select using (public.is_clinic_member(id));

create policy "clinics_insert_authenticated" on public.clinics
  for insert with check (auth.uid() is not null);

create policy "clinics_update_owner" on public.clinics
  for update using (
    exists (
      select 1 from public.clinic_members cm
      where cm.clinic_id = id and cm.user_id = auth.uid() and cm.role = 'owner'
    )
  );

-- Clinic Members: members can see colleagues in the same clinic
create policy "clinic_members_select" on public.clinic_members
  for select using (public.is_clinic_member(clinic_id));

create policy "clinic_members_insert_self_or_owner" on public.clinic_members
  for insert with check (
    user_id = auth.uid()
    or exists (
      select 1 from public.clinic_members cm
      where cm.clinic_id = clinic_id and cm.user_id = auth.uid() and cm.role = 'owner'
    )
  );

-- Patients: strict clinic isolation
create policy "patients_clinic_isolation" on public.patients
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));

-- Appointments: strict clinic isolation
create policy "appointments_clinic_isolation" on public.appointments
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));

-- Audit Logs: read-only for clinic members, insertable by members
create policy "audit_logs_select_member" on public.audit_logs
  for select using (public.is_clinic_member(clinic_id));

create policy "audit_logs_insert_member" on public.audit_logs
  for insert with check (public.is_clinic_member(clinic_id));
