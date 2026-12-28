-- ============================================================================
-- CuraOS — Phase 6: Walk-In Patient Management, Token & Queue Engine
-- ============================================================================

do $$ begin
  create type public.walkin_status as enum (
    'waiting',
    'with_doctor',
    'completed',
    'cancelled'
  );
exception when duplicate_object then null; end $$;

create table if not exists public.walkin_queue (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  queue_date date not null default current_date,
  token_number int not null,
  token_code text not null,
  patient_name text not null,
  patient_phone text not null,
  specialty text not null default 'General & Preventive Medicine',
  visit_reason text,
  priority text not null default 'normal' check (priority in ('normal', 'urgent')),
  status public.walkin_status not null default 'waiting',
  checked_in_at timestamptz not null default now(),
  called_at timestamptz,
  completed_at timestamptz,
  created_by uuid references auth.users(id),
  unique(clinic_id, queue_date, token_number)
);

create index if not exists idx_walkin_queue_date_status on public.walkin_queue(clinic_id, queue_date, status);

alter table public.walkin_queue enable row level security;

create policy "walkin_queue_clinic_isolation" on public.walkin_queue
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));
