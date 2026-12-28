-- ============================================================================
-- CuraOS — Phase 21: Security, Encryption, Backups, GDPR & DPDP Compliance
-- ============================================================================

create extension if not exists "pgcrypto";

create table if not exists public.clinic_security_policies (
  clinic_id uuid primary key references public.clinics(id) on delete cascade,
  session_timeout_minutes int not null default 30 check (session_timeout_minutes in (15, 30, 60, 120)),
  enforce_e2e_encryption boolean not null default true,
  enforce_file_encryption boolean not null default true,
  daily_backup_enabled boolean not null default true,
  cloud_backup_region text not null default 'ap-south-1 (Mumbai)',
  gdpr_dpo_email text not null default 'dpo@aureliahealth.in',
  dpdp_grievance_officer text not null default 'Aarav Kapoor (grievance@aureliahealth.in)',
  updated_at timestamptz not null default now()
);

create table if not exists public.encrypted_medical_files (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid references public.patient_profiles(id) on delete cascade,
  file_name text not null,
  encryption_algorithm text not null default 'AES-256-GCM',
  key_fingerprint text not null,
  iv_hex text not null,
  auth_tag_hex text not null,
  encrypted_payload text not null,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.privacy_compliance_requests (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  framework text not null check (framework in ('GDPR', 'DPDP')),
  request_type text not null check (request_type in ('data_export', 'erasure', 'consent_withdrawal', 'grievance')),
  subject_name text not null,
  subject_email text not null,
  status text not null default 'completed' check (status in ('pending', 'completed')),
  created_at timestamptz not null default now()
);

alter table public.clinic_security_policies enable row level security;
alter table public.encrypted_medical_files enable row level security;
alter table public.privacy_compliance_requests enable row level security;

create policy "security_policies_clinic_isolation" on public.clinic_security_policies
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));

create policy "encrypted_files_clinic_isolation" on public.encrypted_medical_files
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));

create policy "privacy_requests_clinic_isolation" on public.privacy_compliance_requests
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));
