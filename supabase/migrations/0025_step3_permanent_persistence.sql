-- ============================================================================
-- CuraOS — Step 3: Permanent Supabase Persistence & Additional Tables + RLS
-- ============================================================================

-- Allow 'completed' status on crm_appointments
do $$ begin
  alter type public.crm_appointment_status add value if not exists 'completed';
exception when duplicate_object then null; end $$;

-- Allow 'insurance' payment method on invoices
alter table public.invoices drop constraint if exists invoices_payment_method_check;
alter table public.invoices add constraint invoices_payment_method_check
  check (payment_method in ('upi', 'cash', 'card', 'net_banking', 'insurance'));

-- Soft-delete & archiving support
alter table public.patient_profiles add column if not exists is_archived boolean not null default false;
alter table public.prescriptions add column if not exists is_deleted boolean not null default false;
alter table public.prescriptions add column if not exists deleted_at timestamptz;
alter table public.prescriptions add column if not exists deleted_by text;

-- Pharmacy Stock & Ledger
create table if not exists public.pharmacy_stock (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  name text not null,
  generic_name text not null default '',
  batch_no text not null,
  expiry_date date not null,
  stock_qty int not null default 0,
  min_stock_alert int not null default 20,
  purchase_price numeric(10,2) not null default 0,
  mrp numeric(10,2) not null default 0,
  supplier text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.lab_orders (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  order_number text not null unique,
  patient_name text not null,
  patient_phone text not null,
  test_name text not null,
  sample_type text not null default '',
  fee numeric(10,2) not null default 0,
  status text not null default 'booked',
  findings text not null default '',
  report_file_name text not null default '',
  booked_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Persistent WhatsApp Scheduled Reminders (24h and 2h before visit)
create table if not exists public.whatsapp_reminders (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  appointment_id uuid not null references public.crm_appointments(id) on delete cascade,
  reminder_type text not null check (reminder_type in ('24h', '2h')),
  scheduled_for timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed')),
  sent_at timestamptz,
  error_message text,
  unique(appointment_id, reminder_type)
);

-- Enable RLS on all new tables
alter table public.pharmacy_stock enable row level security;
alter table public.lab_orders enable row level security;
alter table public.whatsapp_reminders enable row level security;

create policy "pharmacy_stock_clinic_isolation" on public.pharmacy_stock
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));

create policy "lab_orders_clinic_isolation" on public.lab_orders
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));

create policy "whatsapp_reminders_clinic_isolation" on public.whatsapp_reminders
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));
