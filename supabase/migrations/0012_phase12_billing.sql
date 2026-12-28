-- ============================================================================
-- CuraOS — Phase 12: Billing, GST Invoicing, Payments, Refunds & Revenue
-- ============================================================================

create table if not exists public.invoices (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  invoice_number text not null unique,
  patient_id uuid references public.patient_profiles(id) on delete set null,
  patient_name text not null,
  patient_phone text not null,
  gstin text,
  items jsonb not null default '[]'::jsonb,
  subtotal numeric(10,2) not null,
  discount_amount numeric(10,2) not null default 0,
  gst_rate numeric(5,2) not null default 0,
  gst_amount numeric(10,2) not null default 0,
  total_amount numeric(10,2) not null,
  paid_amount numeric(10,2) not null default 0,
  refunded_amount numeric(10,2) not null default 0,
  payment_method text check (payment_method in ('upi', 'cash', 'card', 'net_banking')),
  status text not null default 'pending' check (status in ('pending', 'paid', 'partial', 'refunded')),
  issued_at timestamptz not null default now()
);

create table if not exists public.payment_transactions (
  id uuid primary key default uuid_generate_v4(),
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  tx_type text not null check (tx_type in ('payment', 'refund')),
  method text not null check (method in ('upi', 'cash', 'card', 'net_banking')),
  amount numeric(10,2) not null,
  reference_no text,
  note text,
  created_by text not null,
  created_at timestamptz not null default now()
);

alter table public.invoices enable row level security;
alter table public.payment_transactions enable row level security;

create policy "invoices_clinic_isolation" on public.invoices
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));

create policy "payment_tx_clinic_isolation" on public.payment_transactions
  for all using (exists (
    select 1 from public.invoices i where i.id = invoice_id and public.is_clinic_member(i.clinic_id)
  ));
