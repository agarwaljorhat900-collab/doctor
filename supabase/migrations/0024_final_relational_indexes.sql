-- ============================================================================
-- CuraOS — Final Relational Database Optimization & Composite Indexes
-- ============================================================================
-- Ensures complete relational coverage for:
-- Doctors, Patients, Appointments, Medical Records, Medicines, Prescriptions,
-- Invoices, Payments, Reports, Enquiries, Notifications, Audit Logs,
-- Users, Roles, Permissions, and Automation Logs.
-- ============================================================================

-- Consolidated Medical Records table linking Patients, Doctors, and Visits
create table if not exists public.medical_records (
  id uuid primary key default uuid_generate_v4(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid not null references public.patient_profiles(id) on delete cascade,
  doctor_id uuid references public.doctor_profiles(id) on delete set null,
  record_type text not null check (record_type in ('soap_note', 'vitals', 'lab_report', 'prescription', 'imaging')),
  title text not null,
  clinical_data jsonb not null default '{}'::jsonb,
  is_confidential boolean not null default false,
  recorded_at timestamptz not null default now()
);

alter table public.medical_records enable row level security;

create policy "medical_records_clinic_isolation" on public.medical_records
  for all using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));

-- High-Performance Composite Indexes for Optimized Queries
create index if not exists idx_medical_records_patient_date
  on public.medical_records(clinic_id, patient_id, recorded_at desc);

create index if not exists idx_prescriptions_clinic_created
  on public.prescriptions(clinic_id, created_at desc);

create index if not exists idx_medicine_formulary_search
  on public.medicine_formulary(brand_name, generic_name);

create index if not exists idx_invoices_clinic_status_issued
  on public.invoices(clinic_id, status, issued_at desc);

create index if not exists idx_payment_tx_invoice_created
  on public.payment_transactions(invoice_id, created_at desc);

create index if not exists idx_patient_reports_patient_uploaded
  on public.patient_reports(clinic_id, patient_id, uploaded_at desc);

create index if not exists idx_crm_automation_logs_clinic_created
  on public.crm_automation_logs(clinic_id, created_at desc);
