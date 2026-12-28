-- ============================================================================
-- CuraOS — Phase 10: Email Automation & Branded Templates
-- ============================================================================

create table if not exists public.email_templates (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  event_key text not null,
  title text not null,
  subject text not null,
  heading text not null,
  body_template text not null,
  cta_label text not null default 'View Details',
  is_enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  unique(clinic_id, event_key)
);

create table if not exists public.email_dispatch_logs (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  event_key text not null,
  recipient_name text not null,
  recipient_email text not null,
  subject text not null,
  status text not null default 'sent',
  provider_message_id text,
  created_at timestamptz not null default now()
);

alter table public.email_templates enable row level security;
alter table public.email_dispatch_logs enable row level security;

create policy "email_templates_clinic_isolation" on public.email_templates
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));

create policy "email_logs_clinic_isolation" on public.email_dispatch_logs
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));
