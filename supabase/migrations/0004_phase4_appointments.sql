-- ============================================================================
-- CuraOS — Phase 4: Appointment Management, Slot Engine & Omnichannel Dispatch
-- ============================================================================

create table if not exists public.scheduling_settings (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  appointment_duration_minutes int not null default 20 check (appointment_duration_minutes in (10, 15, 20, 30)),
  weekly_hours jsonb not null default '[]'::jsonb,
  pre_visit_instructions text not null default 'Please arrive 10 minutes early and carry previous lab reports or prescriptions.',
  updated_at timestamptz not null default now(),
  unique(clinic_id)
);

do $$ begin
  create type public.crm_appointment_status as enum (
    'pending_approval',
    'approved',
    'rejected',
    'rescheduled',
    'cancelled'
  );
exception when duplicate_object then null; end $$;

create table if not exists public.crm_appointments (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  booking_id text not null unique,
  patient_name text not null,
  patient_phone text not null,
  patient_email text,
  specialty text not null,
  appointment_date date not null,
  start_time text not null, -- HH:mm
  end_time text not null,   -- HH:mm
  duration_minutes int not null,
  visit_type text not null default 'in_person',
  status public.crm_appointment_status not null default 'pending_approval',
  notes text,
  rejection_reason text,
  reschedule_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.doctor_notifications (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  appointment_id uuid references public.crm_appointments(id) on delete cascade,
  title text not null,
  message text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.notification_dispatches (
  id uuid primary key default uuid_generate_v4(),
  appointment_id uuid not null references public.crm_appointments(id) on delete cascade,
  booking_id text not null,
  channel text not null check (channel in ('whatsapp', 'sms', 'email')),
  recipient text not null,
  payload jsonb not null,
  status text not null default 'sent',
  provider_message_id text,
  created_at timestamptz not null default now()
);

create index if not exists idx_crm_appointments_date on public.crm_appointments(appointment_date, status);
create index if not exists idx_doctor_notifications_read on public.doctor_notifications(is_read, created_at desc);

alter table public.scheduling_settings enable row level security;
alter table public.crm_appointments enable row level security;
alter table public.doctor_notifications enable row level security;
alter table public.notification_dispatches enable row level security;

create policy "scheduling_settings_public_read" on public.scheduling_settings
  for select using (true);

create policy "scheduling_settings_member_write" on public.scheduling_settings
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));

create policy "crm_appointments_member_all" on public.crm_appointments
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));

create policy "doctor_notifications_member_all" on public.doctor_notifications
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));
