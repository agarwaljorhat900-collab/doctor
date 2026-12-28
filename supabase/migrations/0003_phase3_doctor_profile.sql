-- ============================================================================
-- CuraOS — Phase 3: Doctor Profile, Credentials, Schedules & Media
-- ============================================================================

create table if not exists public.doctor_profiles (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  doctor_name text not null,
  qualification text not null,
  experience_years int not null default 1,
  bio text,
  certificates jsonb not null default '[]'::jsonb,
  awards jsonb not null default '[]'::jsonb,
  languages_spoken text[] not null default '{}',
  consultation_fee numeric(10,2) not null default 800,
  currency text not null default 'INR',
  specializations text[] not null default '{}',
  working_hours jsonb not null default '[]'::jsonb,
  holiday_schedule jsonb not null default '[]'::jsonb,
  clinic_address text not null,
  google_maps_url text,
  google_maps_embed_url text,
  emergency_number text not null,
  profile_picture_url text,
  clinic_images jsonb not null default '[]'::jsonb,
  video_intro_url text,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(clinic_id)
);

alter table public.doctor_profiles enable row level security;

create policy "doctor_profiles_public_read" on public.doctor_profiles
  for select using (is_published = true or public.is_clinic_member(clinic_id));

create policy "doctor_profiles_member_write" on public.doctor_profiles
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));
