-- ============================================================================
-- CuraOS — Phase 9: SMS Automation & Delivery Logs
-- ============================================================================

create table if not exists public.sms_templates (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  event_key text not null,
  title text not null,
  dlt_template_id text,
  body_template text not null,
  is_enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  unique(clinic_id, event_key)
);

create table if not exists public.sms_dispatch_logs (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  event_key text not null,
  recipient_name text not null,
  recipient_phone text not null,
  rendered_message text not null,
  segments int not null default 1,
  status text not null default 'sent',
  provider_message_id text,
  created_at timestamptz not null default now()
);

alter table public.sms_templates enable row level security;
alter table public.sms_dispatch_logs enable row level security;

create policy "sms_templates_clinic_isolation" on public.sms_templates
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));

create policy "sms_logs_clinic_isolation" on public.sms_dispatch_logs
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));
