-- ============================================================================
-- CuraOS — Phase 8: WhatsApp Cloud API Automation & Customizable Templates
-- ============================================================================

create table if not exists public.whatsapp_templates (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  event_key text not null,
  title text not null,
  category text not null check (category in ('appointment', 'clinical', 'engagement', 'billing')),
  body_template text not null,
  is_enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  unique(clinic_id, event_key)
);

create table if not exists public.whatsapp_dispatch_logs (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  event_key text not null,
  recipient_name text not null,
  recipient_phone text not null,
  rendered_message text not null,
  status text not null default 'sent',
  provider_message_id text,
  triggered_by text not null default 'auto',
  created_at timestamptz not null default now()
);

create index if not exists idx_whatsapp_logs_created on public.whatsapp_dispatch_logs(clinic_id, created_at desc);

alter table public.whatsapp_templates enable row level security;
alter table public.whatsapp_dispatch_logs enable row level security;

create policy "whatsapp_templates_clinic_isolation" on public.whatsapp_templates
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));

create policy "whatsapp_logs_clinic_isolation" on public.whatsapp_dispatch_logs
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));
