-- ============================================================================
-- CuraOS — Phase 18: Enquiry & Lead Management (Staff/Doctor Only)
-- ============================================================================

do $$ begin
  create type public.lead_source as enum (
    'website',
    'whatsapp',
    'phone',
    'walk_in',
    'facebook',
    'instagram',
    'google'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.lead_status as enum (
    'new',
    'interested',
    'follow_up',
    'converted',
    'lost'
  );
exception when duplicate_object then null; end $$;

create table if not exists public.enquiries (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  lead_code text not null unique,
  name text not null,
  phone text not null,
  email text,
  subject text not null,
  message text,
  lead_source public.lead_source not null default 'website',
  lead_status public.lead_status not null default 'new',
  assigned_to text,
  next_follow_up date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_enquiries_status_source on public.enquiries(clinic_id, lead_status, lead_source);

alter table public.enquiries enable row level security;

-- Strictly staff/clinic members only; patients cannot view enquiries
create policy "enquiries_staff_only" on public.enquiries
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));
