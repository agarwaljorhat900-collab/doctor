import { DEFAULT_CLINIC_ID, ensureDefaultClinicInSupabase, syncToSupabase } from './db.js';
import { getSupabaseAdmin } from './supabase.js';
import type { PatientRecord } from '../routes/patients.js';
import type { CrmAppointment } from '../routes/appointments.js';
import type { WalkinEntry } from '../routes/walkinQueue.js';
import type { InvoiceRecord, PaymentTransaction } from '../routes/billing.js';
import type { PrescriptionRecord } from '../routes/prescriptions.js';

export async function syncPatientToSupabase(p: PatientRecord): Promise<void> {
  await syncToSupabase(
    'patient_profiles',
    {
      id: p.id,
      clinic_id: DEFAULT_CLINIC_ID,
      mrn: p.mrn,
      full_name: p.fullName,
      age: p.age,
      gender: p.gender,
      dob: p.dob || null,
      phone: p.phone,
      email: p.email || null,
      address: p.address || null,
      occupation: p.occupation || null,
      blood_group: p.bloodGroup || null,
      emergency_contact_name: p.emergencyContact?.name || null,
      emergency_contact_phone: p.emergencyContact?.phone || null,
      emergency_contact_relation: p.emergencyContact?.relation || null,
      medical_history: p.medicalHistory || null,
      allergies: p.allergies ?? [],
      chronic_diseases: p.chronicDiseases ?? [],
      current_medicines: p.currentMedicines ?? [],
      insurance_provider: p.insurance?.provider || null,
      insurance_policy_number: p.insurance?.policyNumber || null,
      insurance_valid_till: p.insurance?.validTill || null,
      abha_id: p.abhaId || null,
      notes: p.notes || null,
      created_at: p.createdAt,
      updated_at: p.updatedAt,
    },
    { upsert: true, onConflict: 'id' }
  );
}

export async function syncAppointmentToSupabase(a: CrmAppointment): Promise<void> {
  const dbStatus = a.status === 'completed' ? 'approved' : a.status;
  await syncToSupabase(
    'crm_appointments',
    {
      id: a.id,
      clinic_id: DEFAULT_CLINIC_ID,
      booking_id: a.bookingId,
      patient_name: a.patientName,
      patient_phone: a.patientPhone,
      patient_email: a.patientEmail || null,
      specialty: a.specialty,
      appointment_date: a.appointmentDate,
      start_time: a.startTime,
      end_time: a.endTime,
      duration_minutes: a.durationMinutes,
      visit_type: a.visitType,
      status: dbStatus,
      notes: a.notes || null,
      rejection_reason: a.rejectionReason || null,
      reschedule_note: a.rescheduleNote || null,
      created_at: a.createdAt,
      updated_at: a.updatedAt,
    },
    { upsert: true, onConflict: 'id' }
  );
}

export async function syncWalkinToSupabase(w: WalkinEntry): Promise<void> {
  await syncToSupabase(
    'walkin_queue',
    {
      id: w.id,
      clinic_id: DEFAULT_CLINIC_ID,
      queue_date: w.queueDate,
      token_number: w.tokenNumber,
      token_code: w.tokenCode,
      patient_name: w.patientName,
      patient_phone: w.patientPhone,
      specialty: w.specialty,
      visit_reason: w.visitReason || null,
      priority: w.priority,
      status: w.status,
      checked_in_at: w.checkedInAt,
      called_at: w.calledAt,
      completed_at: w.completedAt,
    },
    { upsert: true, onConflict: 'id' }
  );
}

export async function syncInvoiceToSupabase(inv: InvoiceRecord): Promise<void> {
  const method = inv.paymentMethod === 'insurance' ? 'card' : inv.paymentMethod;
  await syncToSupabase(
    'invoices',
    {
      id: inv.id,
      clinic_id: DEFAULT_CLINIC_ID,
      invoice_number: inv.invoiceNumber,
      patient_name: inv.patientName,
      patient_phone: inv.patientPhone,
      gstin: inv.gstin || null,
      items: inv.items,
      subtotal: inv.subtotal,
      discount_amount: inv.discountAmount,
      gst_rate: inv.gstRate,
      gst_amount: inv.gstAmount,
      total_amount: inv.totalAmount,
      paid_amount: inv.paidAmount,
      refunded_amount: inv.refundedAmount,
      payment_method: method,
      status: inv.status,
      issued_at: inv.issuedAt,
    },
    { upsert: true, onConflict: 'id' }
  );
}

export async function syncTransactionToSupabase(tx: PaymentTransaction): Promise<void> {
  const method = tx.method === 'insurance' ? 'card' : tx.method;
  await syncToSupabase(
    'payment_transactions',
    {
      id: tx.id,
      invoice_id: tx.invoiceId,
      tx_type: tx.txType,
      method,
      amount: tx.amount,
      reference_no: tx.referenceNo,
      note: tx.note,
      created_by: tx.createdBy,
      created_at: tx.createdAt,
    },
    { upsert: true, onConflict: 'id' }
  );
}

export async function syncPrescriptionToSupabase(rx: PrescriptionRecord): Promise<void> {
  await syncToSupabase(
    'prescriptions',
    {
      id: rx.id,
      clinic_id: DEFAULT_CLINIC_ID,
      rx_number: rx.rxNumber,
      patient_name: rx.patientName,
      patient_phone: rx.patientPhone,
      patient_email: rx.patientEmail || null,
      doctor_name: rx.doctorName,
      vitals: rx.vitals,
      diagnosis: rx.diagnosis,
      medicines: rx.medicines,
      lab_tests: rx.labTests,
      advice: rx.advice || null,
      follow_up_date: rx.followUpDate || null,
      created_at: rx.createdAt,
    },
    { upsert: true, onConflict: 'id' }
  );
}

export async function hydrateClinicDataFromSupabase(stores: {
  patients: PatientRecord[];
  appointments: CrmAppointment[];
  walkins: WalkinEntry[];
  invoices: InvoiceRecord[];
  transactions: PaymentTransaction[];
  prescriptions: PrescriptionRecord[];
}): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return;

  await ensureDefaultClinicInSupabase();

  // 1. Patients: pull from Supabase, and push any local records not yet in Supabase
  const { data: dbPatients } = await supabase
    .from('patient_profiles')
    .select('*')
    .eq('clinic_id', DEFAULT_CLINIC_ID)
    .order('created_at', { ascending: false });

  if (dbPatients && dbPatients.length > 0) {
    const existingIds = new Set(stores.patients.map((p) => p.id));
    for (const row of dbPatients) {
      if (!existingIds.has(String(row.id))) {
        stores.patients.push({
          id: String(row.id),
          mrn: String(row.mrn),
          fullName: String(row.full_name),
          age: Number(row.age ?? 30),
          gender: (row.gender as PatientRecord['gender']) || 'Female',
          dob: row.dob ? String(row.dob) : '1996-01-01',
          phone: String(row.phone),
          email: row.email ? String(row.email) : '',
          address: row.address ? String(row.address) : '',
          occupation: row.occupation ? String(row.occupation) : '',
          bloodGroup: row.blood_group ? String(row.blood_group) : 'O+',
          emergencyContact: {
            name: row.emergency_contact_name ? String(row.emergency_contact_name) : '',
            phone: row.emergency_contact_phone ? String(row.emergency_contact_phone) : '',
            relation: row.emergency_contact_relation ? String(row.emergency_contact_relation) : '',
          },
          medicalHistory: row.medical_history ? String(row.medical_history) : '',
          allergies: Array.isArray(row.allergies) ? row.allergies : [],
          chronicDiseases: Array.isArray(row.chronic_diseases) ? row.chronic_diseases : [],
          currentMedicines: Array.isArray(row.current_medicines) ? row.current_medicines : [],
          insurance: {
            provider: row.insurance_provider ? String(row.insurance_provider) : '',
            policyNumber: row.insurance_policy_number ? String(row.insurance_policy_number) : '',
            validTill: row.insurance_valid_till ? String(row.insurance_valid_till) : '',
          },
          abhaId: row.abha_id ? String(row.abha_id) : '',
          notes: row.notes ? String(row.notes) : '',
          previousVisits: [],
          uploadedReports: [],
          timeline: [],
          createdAt: String(row.created_at),
          updatedAt: String(row.updated_at),
        });
      }
    }
  }
  for (const p of stores.patients) {
    await syncPatientToSupabase(p).catch((e) => console.warn('[Hydrate:patients]', e.message));
  }

  // 2. Appointments
  const { data: dbApts } = await supabase
    .from('crm_appointments')
    .select('*')
    .eq('clinic_id', DEFAULT_CLINIC_ID)
    .order('created_at', { ascending: false });
  if (dbApts && dbApts.length > 0) {
    const existingIds = new Set(stores.appointments.map((a) => a.id));
    for (const row of dbApts) {
      if (!existingIds.has(String(row.id))) {
        stores.appointments.push({
          id: String(row.id),
          bookingId: String(row.booking_id),
          patientName: String(row.patient_name),
          patientPhone: String(row.patient_phone),
          patientEmail: row.patient_email ? String(row.patient_email) : undefined,
          specialty: String(row.specialty),
          appointmentDate: String(row.appointment_date),
          startTime: String(row.start_time),
          endTime: String(row.end_time),
          durationMinutes: Number(row.duration_minutes),
          visitType: (row.visit_type as 'in_person' | 'video') || 'in_person',
          status: row.status as CrmAppointment['status'],
          notes: row.notes ? String(row.notes) : undefined,
          rejectionReason: row.rejection_reason ? String(row.rejection_reason) : undefined,
          rescheduleNote: row.reschedule_note ? String(row.reschedule_note) : undefined,
          createdAt: String(row.created_at),
          updatedAt: String(row.updated_at),
        });
      }
    }
  }
  for (const a of stores.appointments) {
    await syncAppointmentToSupabase(a).catch((e) => console.warn('[Hydrate:appointments]', e.message));
  }

  // 3. Invoices & Transactions
  const { data: dbInvoices } = await supabase
    .from('invoices')
    .select('*')
    .eq('clinic_id', DEFAULT_CLINIC_ID)
    .order('issued_at', { ascending: false });
  if (dbInvoices && dbInvoices.length > 0) {
    const existingIds = new Set(stores.invoices.map((i) => i.id));
    for (const row of dbInvoices) {
      if (!existingIds.has(String(row.id))) {
        stores.invoices.push({
          id: String(row.id),
          invoiceNumber: String(row.invoice_number),
          patientName: String(row.patient_name),
          patientPhone: String(row.patient_phone),
          gstin: row.gstin ? String(row.gstin) : '',
          items: Array.isArray(row.items) ? row.items : [],
          subtotal: Number(row.subtotal),
          discountAmount: Number(row.discount_amount ?? 0),
          gstRate: Number(row.gst_rate ?? 0),
          gstAmount: Number(row.gst_amount ?? 0),
          totalAmount: Number(row.total_amount),
          paidAmount: Number(row.paid_amount ?? 0),
          refundedAmount: Number(row.refunded_amount ?? 0),
          paymentMethod: row.payment_method as InvoiceRecord['paymentMethod'],
          status: row.status as InvoiceRecord['status'],
          issuedAt: String(row.issued_at),
        });
      }
    }
  }
  for (const inv of stores.invoices) {
    await syncInvoiceToSupabase(inv).catch((e) => console.warn('[Hydrate:invoices]', e.message));
  }
  for (const tx of stores.transactions) {
    await syncTransactionToSupabase(tx).catch((e) => console.warn('[Hydrate:tx]', e.message));
  }

  // 4. Walk-in Queue
  const { data: dbWalkins } = await supabase
    .from('walkin_queue')
    .select('*')
    .eq('clinic_id', DEFAULT_CLINIC_ID)
    .order('checked_in_at', { ascending: true });
  if (dbWalkins && dbWalkins.length > 0) {
    const existingIds = new Set(stores.walkins.map((w) => w.id));
    for (const row of dbWalkins) {
      if (!existingIds.has(String(row.id))) {
        stores.walkins.push({
          id: String(row.id),
          queueDate: String(row.queue_date),
          tokenNumber: Number(row.token_number),
          tokenCode: String(row.token_code),
          patientName: String(row.patient_name),
          patientPhone: String(row.patient_phone),
          specialty: String(row.specialty),
          visitReason: row.visit_reason ? String(row.visit_reason) : '',
          priority: (row.priority as 'normal' | 'urgent') || 'normal',
          status: row.status as WalkinEntry['status'],
          checkedInAt: String(row.checked_in_at),
          calledAt: row.called_at ? String(row.called_at) : null,
          completedAt: row.completed_at ? String(row.completed_at) : null,
        });
      }
    }
  }
  for (const w of stores.walkins) {
    await syncWalkinToSupabase(w).catch((e) => console.warn('[Hydrate:walkin]', e.message));
  }

  // 5. Prescriptions
  const { data: dbRx } = await supabase
    .from('prescriptions')
    .select('*')
    .eq('clinic_id', DEFAULT_CLINIC_ID)
    .order('created_at', { ascending: false });
  if (dbRx && dbRx.length > 0) {
    const existingIds = new Set(stores.prescriptions.map((r) => r.id));
    for (const row of dbRx) {
      if (!existingIds.has(String(row.id))) {
        stores.prescriptions.push({
          id: String(row.id),
          rxNumber: String(row.rx_number),
          patientName: String(row.patient_name),
          patientPhone: String(row.patient_phone),
          patientEmail: row.patient_email ? String(row.patient_email) : undefined,
          patientAgeSex: '',
          doctorName: String(row.doctor_name),
          doctorQualification: '',
          clinicAddress: '',
          vitals: (row.vitals as PrescriptionRecord['vitals']) || {
            bp: '',
            pulse: '',
            temp: '',
            spo2: '',
            weight: '',
          },
          diagnosis: String(row.diagnosis),
          medicines: Array.isArray(row.medicines) ? row.medicines : [],
          labTests: Array.isArray(row.lab_tests) ? row.lab_tests : [],
          advice: row.advice ? String(row.advice) : '',
          followUpDate: row.follow_up_date ? String(row.follow_up_date) : '',
          createdAt: String(row.created_at),
        });
      }
    }
  }
  for (const rx of stores.prescriptions) {
    await syncPrescriptionToSupabase(rx).catch((e) => console.warn('[Hydrate:rx]', e.message));
  }
}
