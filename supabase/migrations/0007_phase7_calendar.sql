-- ============================================================================
-- CuraOS — Phase 7: Calendar Management, Doctor Leave & Clinic Holidays
-- ============================================================================

do $$ begin
  create type public.calendar_block_type as enum (
    'clinic_holiday',
    'doctor_leave'
  );
exception when duplicate_object then null; end $$;

create table if not exists public.calendar_blocks (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  block_date date not null,
  block_type public.calendar_block_type not null,
  title text not null,
  note text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique(clinic_id, block_date, block_type)
);

-- Prevent double-booking active appointments at the database level
create unique index if not exists idx_unique_active_appointment_slot
  on public.crm_appointments(clinic_id, appointment_date, start_time)
  where status in ('pending_approval', 'approved', 'rescheduled');

alter table public.calendar_blocks enable row level security;

create policy "calendar_blocks_public_read" on public.calendar_blocks
  for select using (true);

create policy "calendar_blocks_member_write" on public.calendar_blocks
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));
