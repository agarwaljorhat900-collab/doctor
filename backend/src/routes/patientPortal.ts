import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import {
  generateSessionToken,
  hashPassword,
  sha256,
  verifyPassword,
} from '../auth/crypto.js';
import { recordActivity } from '../auth/store.js';
import { getTodayIST, normalizeIndianPhone, phoneLast10 } from '../config/istTime.js';
import { readLocalStore, writeLocalStore } from '../config/localStore.js';
import { getSupabaseAdmin } from '../config/supabase.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import {
  createExternalAppointment,
  formatTime12h,
  generateAvailableSlotsForDate,
  getAppointmentsSnapshot,
  getDispatchLogsSnapshot,
} from './appointments.js';
import { getBillingSnapshot } from './billing.js';
import { getDoctorProfileSnapshot } from './doctorProfile.js';
import {
  ensurePatientRecord,
  findPatientByIdentifier,
  updatePatientBasicProfile,
} from './patients.js';
import { getPrescriptionsSnapshot } from './prescriptions.js';

export const patientPortalRouter = Router();

interface PatientPortalAccount {
  id: string;
  mrn: string;
  fullName: string;
  phone: string;
  email: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other';
  dob: string;
  address: string;
  bloodGroup: string;
  abhaId: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
}

interface PortalAppointment {
  id: string;
  bookingId: string;
  specialty: string;
  appointmentDate: string;
  startTime: string;
  endTime: string;
  visitType: 'in_person' | 'video';
  status: 'pending_approval' | 'approved' | 'rescheduled' | 'cancelled' | 'completed';
  doctorName: string;
}

interface PatientCredentialRecord {
  patientId: string;
  mrn: string;
  phoneLast10: string;
  passwordHash: string;
  mustChangePassword: boolean;
  supabaseUserId?: string;
  updatedAt: string;
}

const patientCredentials = readLocalStore<PatientCredentialRecord[]>('patient_credentials', []);
const portalSessions = new Map<string, PatientPortalAccount>(); // tokenHash -> account

function persistCredentials(): void {
  writeLocalStore<PatientCredentialRecord[]>('patient_credentials', patientCredentials);
}

export function revokePatientPortalAccess(patientId: string, phone?: string): number {
  const targetLast10 = phone ? phoneLast10(phone) : '';
  let removedCount = 0;
  for (let i = patientCredentials.length - 1; i >= 0; i -= 1) {
    const cred = patientCredentials[i];
    if (cred.patientId === patientId || (targetLast10 && cred.phoneLast10 === targetLast10)) {
      patientCredentials.splice(i, 1);
      removedCount += 1;
    }
  }
  if (removedCount > 0) {
    persistCredentials();
  }
  for (const [tokenHash, account] of portalSessions.entries()) {
    if (account.id === patientId || (targetLast10 && phoneLast10(account.phone) === targetLast10)) {
      portalSessions.delete(tokenHash);
    }
  }
  return removedCount;
}

async function syncPatientToSupabaseAuth(
  mrn: string,
  phone: string,
  password: string,
  existingUserId?: string
): Promise<string | undefined> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return existingUserId;
  const syntheticEmail = `${mrn.toLowerCase().replace(/[^a-z0-9]/g, '')}@patient.curaos.local`;
  try {
    if (existingUserId) {
      await supabase.auth.admin.updateUserById(existingUserId, { password });
      return existingUserId;
    }
    const { data } = await supabase.auth.admin.createUser({
      email: syntheticEmail,
      phone: normalizeIndianPhone(phone).replace(/\s+/g, ''),
      password,
      email_confirm: true,
      user_metadata: { mrn, role: 'patient' },
    });
    return data.user?.id;
  } catch {
    return existingUserId;
  }
}

// Seeded patient portal account (explicitly excludes internalNotes, staffNotes, crmAnalytics)
const portalPatient: PatientPortalAccount = {
  id: 'patient-portal-1001',
  mrn: 'MRN-1001',
  fullName: 'Ananya Sharma',
  phone: '+91 7002916522',
  email: 'agarwaljorhat.900@gmail.com',
  age: 32,
  gender: 'Female',
  dob: '1994-05-14',
  address: '18, 12th Main, HAL 2nd Stage, Indiranagar, Bengaluru 560038',
  bloodGroup: 'B+',
  abhaId: '91-4821-7734-1029',
  emergencyContactName: 'Siddharth Sharma',
  emergencyContactPhone: '+91 98451 99880',
};

const tomorrow = getTodayIST(1);

const portalAppointments: PortalAppointment[] = [
  {
    id: 'pa-1',
    bookingId: 'APT-482101',
    specialty: 'General & Preventive Medicine',
    appointmentDate: tomorrow,
    startTime: '10:00',
    endTime: '10:20',
    visitType: 'in_person',
    status: 'approved',
    doctorName: 'Dr. Arjun Mehta, MD',
  },
  {
    id: 'pa-2',
    bookingId: 'APT-479012',
    specialty: 'General & Preventive Medicine',
    appointmentDate: '2026-11-12',
    startTime: '10:30',
    endTime: '10:50',
    visitType: 'in_person',
    status: 'completed',
    doctorName: 'Dr. Arjun Mehta, MD',
  },
];

// Prescriptions visible to patient (no internal doctor/staff notes)
const portalPrescriptions = [
  {
    id: 'prx-1',
    rxNumber: 'RX-884120',
    date: '2026-11-12',
    doctorName: 'Dr. Arjun Mehta, MD',
    diagnosis: 'Subclinical Hypothyroidism — Well Controlled',
    medicines: [
      {
        brandName: 'Thyronorm 50',
        genericName: 'Levothyroxine Sodium 50 mcg',
        dosage: '1-0-0',
        duration: '90 days',
        timing: 'Empty stomach',
      },
      {
        brandName: 'Uprise-D3 60K',
        genericName: 'Cholecalciferol 60,000 IU',
        dosage: '1 cap weekly',
        duration: '8 weeks',
        timing: 'After breakfast',
      },
    ],
    labTests: ['TSH', 'HbA1c'],
    advice: 'Continue morning walk 30 min daily; repeat thyroid panel in 3 months.',
    followUpDate: '2027-02-12',
  },
];

const portalReports = [
  {
    id: 'prep-1',
    title: 'Digital RVG Dental X-Ray (Upper Molar #16)',
    category: 'Dental X-Ray',
    date: '2026-11-11',
    fileName: 'ananya_rvg_xray_nov2026.pdf',
    summary: 'Periapical radiolucency noted on #16; ideal candidate for single-sitting RCT.',
  },
  {
    id: 'prep-2',
    title: 'OPG Full Jaw Panoramic Scan',
    category: 'Radiology',
    date: '2026-08-03',
    fileName: 'ananya_opg_aug2026.pdf',
    summary: 'Normal bone trabeculation; wisdom tooth #38 vertical alignment.',
  },
];

const portalInvoices = [
  {
    id: 'pinv-1',
    invoiceNumber: 'INV-2026-0101',
    date: '2026-11-12',
    description: 'Internal Medicine Consultation + Thyroid & HbA1c Panel',
    subtotal: 2000,
    discount: 100,
    gstAmount: 95,
    totalAmount: 1995,
    status: 'paid',
    paymentMethod: 'UPI',
  },
];

function requirePatientSession(tokenHeader?: string): PatientPortalAccount | null {
  const token = tokenHeader?.startsWith('Bearer ') ? tokenHeader.slice(7) : null;
  if (!token) return null;
  const sessionAccount = portalSessions.get(sha256(token));
  if (!sessionAccount) return null;
  return resolvePatientAccount(sessionAccount.mrn) ?? sessionAccount;
}

function resolvePatientAccount(identifier: string): PatientPortalAccount | null {
  const crmPatient = findPatientByIdentifier(identifier);
  if (crmPatient) {
    return {
      id: crmPatient.id,
      mrn: crmPatient.mrn,
      fullName: crmPatient.fullName,
      phone: crmPatient.phone,
      email: crmPatient.email || 'patient@aureliahealth.in',
      age: crmPatient.age,
      gender: crmPatient.gender,
      dob: crmPatient.dob,
      address: crmPatient.address,
      bloodGroup: crmPatient.bloodGroup,
      abhaId: crmPatient.abhaId,
      emergencyContactName: crmPatient.emergencyContact.name,
      emergencyContactPhone: crmPatient.emergencyContact.phone,
    };
  }

  return null;
}

// 1A. Patient Self Sign-Up (Mobile Number + Name + Password)
patientPortalRouter.post('/signup', async (req, res) => {
  const schema = z.object({
    fullName: z.string().min(2, 'Full name is required.'),
    phone: z.string().min(10, 'Valid 10-digit mobile number is required.'),
    email: z.string().email().optional().or(z.literal('')),
    password: z.string().min(8, 'Password must be at least 8 characters.'),
    confirmPassword: z.string().min(8),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid signup details.' });
    return;
  }
  if (parsed.data.password !== parsed.data.confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }

  const p10 = phoneLast10(parsed.data.phone);
  if (p10.length < 10) {
    res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile number.' });
    return;
  }

  const existingCred = patientCredentials.find((c) => c.phoneLast10 === p10);
  if (existingCred) {
    res.status(409).json({
      error: 'An account with this mobile number already exists. Please sign in.',
    });
    return;
  }

  const crmPatient = ensurePatientRecord({
    fullName: parsed.data.fullName,
    phone: parsed.data.phone,
    email: parsed.data.email || undefined,
    source: 'Patient Portal Sign Up',
  });

  const supabaseUserId = await syncPatientToSupabaseAuth(
    crmPatient.mrn,
    crmPatient.phone,
    parsed.data.password
  );

  patientCredentials.unshift({
    patientId: crmPatient.id,
    mrn: crmPatient.mrn,
    phoneLast10: p10,
    passwordHash: hashPassword(parsed.data.password),
    mustChangePassword: false,
    supabaseUserId,
    updatedAt: new Date().toISOString(),
  });
  persistCredentials();

  const account = resolvePatientAccount(crmPatient.mrn)!;
  const token = generateSessionToken();
  portalSessions.set(sha256(token), account);

  res.status(201).json({
    token,
    patient: account,
    mustChangePassword: false,
    message: `Account created (${crmPatient.mrn}). Welcome, ${account.fullName}.`,
  });
});

// 1B. Patient Password Login (Mobile Number or Patient ID / MRN + Password)
patientPortalRouter.post('/login', (req, res) => {
  const schema = z.object({
    identifier: z.string().min(3, 'Enter your mobile number or Patient ID (MRN).'),
    password: z.string().min(1, 'Password is required.'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Credentials required.' });
    return;
  }

  const account = resolvePatientAccount(parsed.data.identifier);
  if (!account) {
    res.status(401).json({ error: 'Invalid mobile number / Patient ID or password.' });
    return;
  }

  const p10 = phoneLast10(account.phone);
  const cred = patientCredentials.find(
    (c) =>
      c.patientId === account.id ||
      c.mrn.toLowerCase() === account.mrn.toLowerCase() ||
      (p10 && c.phoneLast10 === p10)
  );

  if (!cred || !verifyPassword(parsed.data.password, cred.passwordHash)) {
    res.status(401).json({ error: 'Invalid mobile number / Patient ID or password.' });
    return;
  }

  const token = generateSessionToken();
  portalSessions.set(sha256(token), account);

  res.json({
    token,
    patient: account,
    mustChangePassword: cred.mustChangePassword,
    message: cred.mustChangePassword
      ? 'Please create a new permanent password before continuing.'
      : `Welcome back, ${account.fullName}.`,
  });
});

// 1C. First-Login Password Creation / Confirmation
patientPortalRouter.post('/set-password', async (req, res) => {
  const patient = requirePatientSession(req.headers.authorization);
  if (!patient) {
    res.status(401).json({ error: 'Patient session required.' });
    return;
  }

  const schema = z.object({
    password: z.string().min(8, 'Password must be at least 8 characters.'),
    confirmPassword: z.string().min(8),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid password.' });
    return;
  }
  if (parsed.data.password !== parsed.data.confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }

  const p10 = phoneLast10(patient.phone);
  const cred = patientCredentials.find(
    (c) => c.patientId === patient.id || (p10 && c.phoneLast10 === p10)
  );
  if (!cred) {
    res.status(404).json({ error: 'Patient credential record not found.' });
    return;
  }

  cred.passwordHash = hashPassword(parsed.data.password);
  cred.mustChangePassword = false;
  cred.updatedAt = new Date().toISOString();
  cred.supabaseUserId = await syncPatientToSupabaseAuth(
    patient.mrn,
    patient.phone,
    parsed.data.password,
    cred.supabaseUserId
  );
  persistCredentials();

  res.json({ updated: true, message: 'New password saved securely.' });
});

// 1D. Doctor / Authorized Admin-Only: Create Account or Reset Temporary Password (Server-side + Logged)
patientPortalRouter.post(
  '/admin-reset-password',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    if (!req.user || (req.user.role !== 'doctor' && req.user.role !== 'admin')) {
      res.status(403).json({
        error: 'Forbidden: Only that clinic’s Doctor or authorized Admin can issue a temporary password.',
      });
      return;
    }

    const schema = z.object({
      patientId: z.string().min(2),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Patient ID or MRN is required.' });
      return;
    }

    const crmPatient = findPatientByIdentifier(parsed.data.patientId);
    if (!crmPatient) {
      res.status(404).json({ error: 'Patient not found in this clinic.' });
      return;
    }

    const tempPassword = `Tmp@${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const p10 = phoneLast10(crmPatient.phone);
    const existing = patientCredentials.find(
      (c) => c.patientId === crmPatient.id || (p10 && c.phoneLast10 === p10)
    );

    const supabaseUserId = await syncPatientToSupabaseAuth(
      crmPatient.mrn,
      crmPatient.phone,
      tempPassword,
      existing?.supabaseUserId
    );

    if (existing) {
      existing.passwordHash = hashPassword(tempPassword);
      existing.mustChangePassword = true;
      existing.supabaseUserId = supabaseUserId;
      existing.updatedAt = new Date().toISOString();
    } else {
      patientCredentials.unshift({
        patientId: crmPatient.id,
        mrn: crmPatient.mrn,
        phoneLast10: p10,
        passwordHash: hashPassword(tempPassword),
        mustChangePassword: true,
        supabaseUserId,
        updatedAt: new Date().toISOString(),
      });
    }
    persistCredentials();

    recordActivity({
      userId: req.user.id,
      actorName: req.user.fullName,
      actorRole: req.user.role,
      action: 'patient.temp_password_issued',
      resource: 'patient_credentials',
      details: `Issued one-time temporary portal password for ${crmPatient.fullName} (${crmPatient.mrn})`,
      ipAddress: req.ip || '127.0.0.1',
    });

    res.json({
      mrn: crmPatient.mrn,
      patientName: crmPatient.fullName,
      phone: crmPatient.phone,
      tempPassword,
      message: `One-time temporary password issued for ${crmPatient.fullName} (${crmPatient.mrn}). Patient must change it on first login.`,
    });
  }
);

// 2. Get Sanitized Patient Portal Bundle (ZERO internal notes / CRM analytics / staff notes)
patientPortalRouter.get('/me', (req, res) => {
  const patient = requirePatientSession(req.headers.authorization);
  if (!patient) {
    res.status(401).json({ error: 'Patient session required.' });
    return;
  }

  // Sync statuses from live CRM appointments (strictly own records matched by patientId, never by name)
  const cleanPhone = phoneLast10(patient.phone);
  const crmApts = getAppointmentsSnapshot().filter(
    (c) =>
      (c as unknown as { patientId?: string }).patientId === patient.id ||
      (cleanPhone && phoneLast10(c.patientPhone) === cleanPhone)
  );
  const syncedAppointments = crmApts.map((c) => ({
    id: c.id,
    bookingId: c.bookingId,
    specialty: c.specialty,
    appointmentDate: c.appointmentDate,
    startTime: c.startTime,
    endTime: c.endTime,
    visitType: c.visitType,
    status: c.status === 'rejected' ? 'cancelled' : c.status,
    doctorName: getDoctorProfileSnapshot().doctorName,
  }));

  const ownRx = getPrescriptionsSnapshot().filter(
    (r) =>
      (r as unknown as { patientId?: string }).patientId === patient.id ||
      (cleanPhone && phoneLast10(r.patientPhone) === cleanPhone)
  );
  const ownInvoices = getBillingSnapshot().invoices.filter(
    (inv) =>
      (inv as unknown as { patientId?: string }).patientId === patient.id ||
      (cleanPhone && phoneLast10(inv.patientPhone) === cleanPhone)
  );

  const messages = getDispatchLogsSnapshot().filter(
    (d) =>
      (cleanPhone && d.recipient.replace(/\D/g, '').includes(cleanPhone)) ||
      (patient.email && d.recipient.toLowerCase() === patient.email.toLowerCase())
  );

  res.json({
    patient,
    appointments: syncedAppointments,
    prescriptions: ownRx,
    invoices: ownInvoices,
    messages,
  });
});

// 3. Update Own Profile (persisted to the enrolled patient's own record)
patientPortalRouter.put('/profile', (req, res) => {
  const patient = requirePatientSession(req.headers.authorization);
  if (!patient) {
    res.status(401).json({ error: 'Patient session required.' });
    return;
  }

  const schema = z.object({
    fullName: z.string().min(2),
    phone: z.string().min(7),
    email: z.string().email().optional().or(z.literal('')).default(''),
    address: z.string().max(300).default(''),
    emergencyContactName: z.string().max(120).default(''),
    emergencyContactPhone: z.string().max(30).default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid profile details.' });
    return;
  }

  updatePatientBasicProfile(patient.id, parsed.data);
  const updatedAccount = resolvePatientAccount(patient.mrn) ?? {
    ...patient,
    ...parsed.data,
  };
  const tokenHeader = req.headers.authorization;
  const rawToken = tokenHeader?.startsWith('Bearer ') ? tokenHeader.slice(7) : null;
  if (rawToken) {
    portalSessions.set(sha256(rawToken), updatedAccount);
  }

  res.json({ patient: updatedAccount, message: 'Your profile has been updated.' });
});

// 4. Book Appointment (within working hours only)
patientPortalRouter.post('/appointments', (req, res) => {
  const patient = requirePatientSession(req.headers.authorization);
  if (!patient) {
    res.status(401).json({ error: 'Patient session required.' });
    return;
  }

  const schema = z.object({
    specialty: z.string().min(2),
    appointmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    startTime: z.string().regex(/^\d{2}:\d{2}$/),
    visitType: z.enum(['in_person', 'video']).default('in_person'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid date, time, and specialty are required.' });
    return;
  }

  const availability = generateAvailableSlotsForDate(parsed.data.appointmentDate);
  const slot = availability.slots.find((s) => s.startTime === parsed.data.startTime);
  if (!availability.isOpen || !slot) {
    res.status(409).json({
      error: availability.reason || 'Selected slot is outside clinic working hours.',
    });
    return;
  }

  const profile = getDoctorProfileSnapshot();
  const crmCreated = createExternalAppointment({
    patientName: patient.fullName,
    patientPhone: patient.phone,
    patientEmail: patient.email,
    specialty: parsed.data.specialty,
    appointmentDate: parsed.data.appointmentDate,
    startTime: slot.startTime,
    endTime: slot.endTime,
    durationMinutes: availability.durationMinutes,
    visitType: parsed.data.visitType,
    notes: 'Booked via Patient Portal',
  });

  const created: PortalAppointment = {
    id: crmCreated.id,
    bookingId: crmCreated.bookingId,
    specialty: parsed.data.specialty,
    appointmentDate: parsed.data.appointmentDate,
    startTime: slot.startTime,
    endTime: slot.endTime,
    visitType: parsed.data.visitType,
    status: 'pending_approval',
    doctorName: profile.doctorName,
  };

  portalAppointments.unshift(created);
  res.status(201).json({
    appointment: created,
    appointments: portalAppointments,
    message: `Booked ${created.bookingId} (${created.appointmentDate} at ${formatTime12h(
      created.startTime
    )}). Status: Pending Approval.`,
  });
});

// 5. Reschedule Own Appointment
patientPortalRouter.post('/appointments/:id/reschedule', (req, res) => {
  const patient = requirePatientSession(req.headers.authorization);
  if (!patient) {
    res.status(401).json({ error: 'Patient session required.' });
    return;
  }

  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const apt = portalAppointments.find((a) => a.id === id);
  if (!apt || apt.status === 'cancelled' || apt.status === 'completed') {
    res.status(404).json({ error: 'Active appointment not found.' });
    return;
  }

  const schema = z.object({
    appointmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    startTime: z.string().regex(/^\d{2}:\d{2}$/),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid new date and slot are required.' });
    return;
  }

  const availability = generateAvailableSlotsForDate(parsed.data.appointmentDate);
  const slot = availability.slots.find((s) => s.startTime === parsed.data.startTime);
  if (!availability.isOpen || !slot) {
    res.status(409).json({
      error: availability.reason || 'Selected slot is unavailable.',
    });
    return;
  }

  apt.appointmentDate = parsed.data.appointmentDate;
  apt.startTime = slot.startTime;
  apt.endTime = slot.endTime;
  apt.status = 'rescheduled';

  res.json({
    appointment: apt,
    appointments: portalAppointments,
    message: `Rescheduled ${apt.bookingId} to ${apt.appointmentDate} at ${formatTime12h(
      apt.startTime
    )}.`,
  });
});

// 6. Cancel Own Appointment
patientPortalRouter.post('/appointments/:id/cancel', (req, res) => {
  const patient = requirePatientSession(req.headers.authorization);
  if (!patient) {
    res.status(401).json({ error: 'Patient session required.' });
    return;
  }

  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const apt = portalAppointments.find((a) => a.id === id);
  if (!apt) {
    res.status(404).json({ error: 'Appointment not found.' });
    return;
  }

  apt.status = 'cancelled';
  res.json({
    appointment: apt,
    appointments: syncedAppointmentsOrFallback(),
    message: `Cancelled appointment ${apt.bookingId}.`,
  });
});

function syncedAppointmentsOrFallback() {
  return portalAppointments;
}

// 7. Patient Uploads External Lab / Dental X-Ray Report
patientPortalRouter.post('/reports', (req, res) => {
  const patient = requirePatientSession(req.headers.authorization);
  if (!patient) {
    res.status(401).json({ error: 'Patient session required.' });
    return;
  }

  const schema = z.object({
    title: z.string().min(2).max(160),
    category: z.string().default('Dental X-Ray'),
    fileName: z
      .string()
      .min(1)
      .max(200)
      .regex(/^[a-zA-Z0-9._\-\s()]+\.(pdf|png|jpg|jpeg)$/i, 'Only PDF, PNG, and JPG files are allowed.'),
    summary: z.string().max(400).default('Uploaded by patient for doctor review.'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Report title and file are required.' });
    return;
  }

  const created = {
    id: crypto.randomUUID(),
    title: parsed.data.title,
    category: parsed.data.category,
    date: new Date().toISOString().split('T')[0],
    fileName: parsed.data.fileName,
    summary: parsed.data.summary,
  };
  portalReports.unshift(created);
  res.status(201).json({
    report: created,
    reports: portalReports,
    message: `Report "${created.title}" uploaded and shared with your dentist.`,
  });
});
