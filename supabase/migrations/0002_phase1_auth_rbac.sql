-- ============================================================================
-- CuraOS — Phase 1 Extension: Authentication, RBAC, Sessions, OTP & Audit Logs
-- ============================================================================

-- 1. Granular Role & Permission Tables
do $$ begin
  create type public.app_role as enum (
    'admin',
    'doctor',
    'receptionist',
    'assistant'
  );
exception when duplicate_object then null; end $$;

create table if not exists public.role_permissions (
  role public.app_role not null,
  permission text not null,
  description text not null,
  primary key (role, permission)
);

-- Seed canonical RBAC permissions
insert into public.role_permissions (role, permission, description) values
  ('admin', 'clinic:manage', 'Manage clinic settings, billing plans, and integrations'),
  ('admin', 'users:manage', 'Invite, suspend, and assign roles to clinic staff'),
  ('admin', 'roles:view', 'View RBAC role matrix and security policies'),
  ('admin', 'patients:read', 'View patient directory and profiles'),
  ('admin', 'patients:write', 'Create and update patient records'),
  ('admin', 'appointments:manage', 'Schedule, reschedule, and cancel appointments'),
  ('admin', 'clinical:write', 'Write clinical notes and e-prescriptions'),
  ('admin', 'billing:manage', 'Create invoices, record payments, and view revenue'),
  ('admin', 'audit:read', 'View clinic-wide activity logs and login history'),

  ('doctor', 'patients:read', 'View patient directory and 360° EHR'),
  ('doctor', 'patients:write', 'Update patient clinical profiles'),
  ('doctor', 'appointments:manage', 'Manage own consultation schedule'),
  ('doctor', 'clinical:write', 'Write SOAP notes, diagnoses, and e-prescriptions'),
  ('doctor', 'billing:read', 'View consultation fee summaries'),
  ('doctor', 'audit:read_self', 'View own login history and activity logs'),

  ('receptionist', 'patients:read', 'View patient contact & demographic info'),
  ('receptionist', 'patients:write', 'Register new patients and update demographics'),
  ('receptionist', 'appointments:manage', 'Book, check-in, and manage waiting queue'),
  ('receptionist', 'billing:manage', 'Generate invoices and collect payments'),
  ('receptionist', 'audit:read_self', 'View own login history and activity logs'),

  ('assistant', 'patients:read', 'View assigned patient queue and basic vitals'),
  ('assistant', 'vitals:write', 'Record pre-consultation vitals (BP, Temp, SpO2)'),
  ('assistant', 'appointments:read', 'View daily appointment queue'),
  ('assistant', 'audit:read_self', 'View own login history and activity logs')
on conflict do nothing;

-- 2. User Security Settings (2FA, password rotation)
create table if not exists public.user_security_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  two_factor_enabled boolean not null default false,
  two_factor_method text not null default 'otp_email',
  password_updated_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Active Session Management
create table if not exists public.user_sessions (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  clinic_id uuid references public.clinics(id) on delete set null,
  token_hash text not null unique,
  device_label text not null default 'Web Browser',
  ip_address text,
  remember_me boolean not null default false,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_active_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- 4. OTP Challenges (Login OTP, 2FA, Forgot Password)
create table if not exists public.otp_challenges (
  id uuid primary key default uuid_generate_v4(),
  email text not null,
  purpose text not null check (purpose in ('login_otp', 'forgot_password', 'two_factor')),
  code_hash text not null,
  attempts int not null default 0,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

-- 5. Login History
create table if not exists public.login_history (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references auth.users(id) on delete set null,
  email text not null,
  status text not null check (status in ('success', 'failed', 'otp_required')),
  method text not null default 'password',
  ip_address text,
  user_agent text,
  failure_reason text,
  created_at timestamptz not null default now()
);

create index if not exists idx_user_sessions_user on public.user_sessions(user_id, revoked_at);
create index if not exists idx_otp_challenges_email on public.otp_challenges(email, purpose, created_at desc);
create index if not exists idx_login_history_user on public.login_history(user_id, created_at desc);

-- RLS Policies
alter table public.role_permissions enable row level security;
alter table public.user_security_settings enable row level security;
alter table public.user_sessions enable row level security;
alter table public.login_history enable row level security;

create policy "role_permissions_read_authenticated" on public.role_permissions
  for select using (auth.uid() is not null);

create policy "user_security_self" on public.user_security_settings
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "user_sessions_self" on public.user_sessions
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "login_history_self" on public.login_history
  for select using (user_id = auth.uid());
