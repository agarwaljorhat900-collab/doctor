-- Migration 0026: Recycle Bin (soft delete & restore), Clinic Settings (UPI QR / Doctor Profile), and Audit Tracking

create table if not exists public.recycle_bin (
  id uuid primary key,
  clinic_id uuid not null,
  entity_type text not null check (entity_type in ('patient', 'appointment', 'walkin', 'invoice')),
  entity_id text not null,
  display_name text not null,
  summary text not null default '',
  payload jsonb not null,
  deleted_by text not null,
  deleted_by_role text not null,
  deleted_at timestamptz not null default now()
);

create index if not exists idx_recycle_bin_clinic_deleted_at
  on public.recycle_bin (clinic_id, deleted_at desc);

create table if not exists public.clinic_settings (
  clinic_id uuid primary key,
  doctor_profile jsonb,
  billing_settings jsonb,
  updated_at timestamptz not null default now()
);

alter table if exists public.india_abdm_config
  alter column clinic_upi_id set default '';

alter table public.recycle_bin enable row level security;
alter table public.clinic_settings enable row level security;

drop policy if exists "Service role full access recycle_bin" on public.recycle_bin;
create policy "Service role full access recycle_bin"
  on public.recycle_bin for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');

drop policy if exists "Service role full access clinic_settings" on public.clinic_settings;
create policy "Service role full access clinic_settings"
  on public.clinic_settings for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');
