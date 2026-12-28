-- ============================================================================
-- CuraOS — Phase 22: India-Specific Features (ABDM, ABHA, Data Residency, UPI)
-- ============================================================================

create table if not exists public.india_data_residency (
  clinic_id uuid primary key references public.clinics(id) on delete cascade,
  primary_region text not null default 'ap-south-1 (Mumbai, India)',
  backup_region text not null default 'ap-south-2 (Hyderabad, India)',
  abdm_facility_id text,
  abdm_hie_enabled boolean not null default true,
  fhir_r4_export_enabled boolean not null default true,
  clinic_upi_id text not null default 'aureliahealth@okaxis',
  clinic_gstin text,
  preferred_languages text[] not null default '{en,hi,kn,ta}',
  updated_at timestamptz not null default now()
);

create table if not exists public.abdm_health_links (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid references public.patient_profiles(id) on delete cascade,
  abha_number text not null, -- 14-digit XX-XXXX-XXXX-XXXX
  abha_address text,         -- name@abdm
  consent_status text not null default 'granted' check (consent_status in ('requested', 'granted', 'revoked')),
  linked_at timestamptz not null default now()
);

alter table public.india_data_residency enable row level security;
alter table public.abdm_health_links enable row level security;

create policy "india_residency_clinic_isolation" on public.india_data_residency
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));

create policy "abdm_links_clinic_isolation" on public.abdm_health_links
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));
