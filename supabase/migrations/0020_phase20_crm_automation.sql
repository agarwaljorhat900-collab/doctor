-- ============================================================================
-- CuraOS — Phase 20: CRM Automation Engine & Scheduled Job Logs
-- ============================================================================

create table if not exists public.crm_automation_rules (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  rule_key text not null,
  title text not null,
  category text not null check (category in ('notifications', 'clinical', 'billing', 'retention', 'system')),
  schedule_label text not null,
  channels text[] not null default '{}',
  is_enabled boolean not null default true,
  last_run_at timestamptz,
  run_count int not null default 0,
  updated_at timestamptz not null default now(),
  unique(clinic_id, rule_key)
);

create table if not exists public.crm_automation_logs (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  rule_key text not null,
  rule_title text not null,
  trigger_mode text not null check (trigger_mode in ('scheduled', 'event', 'manual')),
  affected_count int not null default 0,
  summary text not null,
  status text not null default 'completed',
  created_at timestamptz not null default now()
);

alter table public.crm_automation_rules enable row level security;
alter table public.crm_automation_logs enable row level security;

create policy "crm_automation_rules_clinic_isolation" on public.crm_automation_rules
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));

create policy "crm_automation_logs_clinic_isolation" on public.crm_automation_logs
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));
