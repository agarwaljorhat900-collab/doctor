import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { requirePermission } from '../auth/rbac.js';
import { recordActivity } from '../auth/store.js';
import { deleteInSupabase } from '../config/db.js';
import { normalizeIndianPhone, phoneLast10 } from '../config/istTime.js';
import {
  readLocalStore,
  writeLocalStore,
} from '../config/localStore.js';
import { syncPatientToSupabase } from '../config/supabaseHydrate.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { revokePatientPortalAccess } from './patientPortal.js';
import { moveToRecycleBin } from './recycleBin.js';

export const patientsRouter = Router();

export interface PatientVisit {
  id: string;
  visitDate: string;
  doctorName: string;
  chiefComplaint: string;
  diagnosis: string;
  vitals: string;
  prescriptionSummary: string;
}

export interface PatientReport {
  id: string;
  title: string;
  category: string;
  fileName: string;
  fileSizeKb: number;
  fileUrl: string;
  uploadedBy: string;
  uploadedAt: string;
}

export interface TimelineEvent {
  id: string;
  eventType: 'registration' | 'profile_update' | 'visit' | 'report' | 'note' | 'appointment';
  title: string;
  description: string;
  actorName: string;
  actorRole: string;
  createdAt: string;
}

export interface PatientRecord {
  id: string;
  mrn: string;
  fullName: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other';
  dob: string;
  phone: string;
  email: string;
  address: string;
  occupation: string;
  bloodGroup: string;
  emergencyContact: {
    name: string;
    phone: string;
    relation: string;
  };
  medicalHistory: string;
  allergies: string[];
  chronicDiseases: string[];
  currentMedicines: string[];
  insurance: {
    provider: string;
    policyNumber: string;
    validTill: string;
  };
  abhaId: string;
  notes: string;
  previousVisits: PatientVisit[];
  uploadedReports: PatientReport[];
  timeline: TimelineEvent[];
  isArchived?: boolean;
  createdAt: string;
  updatedAt: string;
}

const patientInputSchema = z.object({
  fullName: z.string().min(2).max(120),
  age: z.coerce.number().int().min(0).max(130),
  gender: z.enum(['Male', 'Female', 'Other']),
  dob: z.string().min(4),
  phone: z.string().min(7).max(25),
  email: z.string().email().optional().or(z.literal('')).default(''),
  address: z.string().max(300).default(''),
  occupation: z.string().max(120).default(''),
  bloodGroup: z.string().max(10).default('O+'),
  emergencyContact: z.object({
    name: z.string().default(''),
    phone: z.string().default(''),
    relation: z.string().default(''),
  }),
  medicalHistory: z.string().max(2000).default(''),
  allergies: z.array(z.string()).default([]),
  chronicDiseases: z.array(z.string()).default([]),
  currentMedicines: z.array(z.string()).default([]),
  insurance: z.object({
    provider: z.string().default(''),
    policyNumber: z.string().default(''),
    validTill: z.string().default(''),
  }),
  abhaId: z.string().max(40).default(''),
  notes: z.string().max(2000).default(''),
});

const patients: PatientRecord[] = readLocalStore<PatientRecord[]>('patients', []);

function persistPatients(): void {
  writeLocalStore<PatientRecord[]>('patients', patients);
}

export function getPatientsSnapshot(): PatientRecord[] {
  return patients;
}

export async function restorePatientFromRecycleBin(payload: unknown): Promise<void> {
  const rec = payload as PatientRecord;
  if (!rec || !rec.id) return;
  rec.isArchived = false;
  rec.updatedAt = new Date().toISOString();
  const existingIdx = patients.findIndex((p) => p.id === rec.id);
  if (existingIdx === -1) {
    patients.unshift(rec);
  } else {
    patients[existingIdx] = rec;
  }
  persistPatients();
  await syncPatientToSupabase(rec);
}

// Unused legacy seed block removed; patients persist in .data/patients.json with 7-day auto-removal.
const _legacySeedUnused: PatientRecord[] = [
  {
    id: '22222222-2222-2222-2222-222222222001',
    mrn: 'MRN-1001',
    fullName: 'Ananya Sharma',
    age: 32,
    gender: 'Female',
    dob: '1994-05-14',
    phone: '+91 7002916522',
    email: 'agarwaljorhat.900@gmail.com',
    address: '18, 12th Main, HAL 2nd Stage, Indiranagar, Bengaluru 560038',
    occupation: 'Product Architect',
    bloodGroup: 'B+',
    emergencyContact: {
      name: 'Siddharth Sharma',
      phone: '+91 98451 99880',
      relation: 'Spouse',
    },
    medicalHistory: 'Hypothyroidism diagnosed in 2021; appendectomy in 2016. No hospitalizations in past 5 years.',
    allergies: ['Penicillin', 'Dust Mites'],
    chronicDiseases: ['Hypothyroidism'],
    currentMedicines: ['Thyronorm 50 mcg (Morning empty stomach)', 'Vitamin D3 60,000 IU (Weekly)'],
    insurance: {
      provider: 'Star Health Comprehensive',
      policyNumber: 'SH-BLR-9948210',
      validTill: '2027-08-31',
    },
    abhaId: '91-4821-7734-1029',
    notes: 'Prefers morning slots before 11 AM. Responds quickly on WhatsApp.',
    previousVisits: [
      {
        id: 'vis-101',
        visitDate: '2026-11-12',
        doctorName: 'Dr. Arjun Mehta, MD',
        chiefComplaint: 'Quarterly TSH & metabolic follow-up',
        diagnosis: 'Subclinical hypothyroidism — well controlled',
        vitals: 'BP 116/74 mmHg · HR 72 bpm · SpO2 99% · BMI 22.4',
        prescriptionSummary: 'Continue Thyronorm 50 mcg; repeat TSH + HbA1c in 3 months.',
      },
      {
        id: 'vis-102',
        visitDate: '2026-08-04',
        doctorName: 'Dr. Arjun Mehta, MD',
        chiefComplaint: 'Fatigue and mild seasonal allergic rhinitis',
        diagnosis: 'Allergic rhinitis + Vitamin D insufficiency',
        vitals: 'BP 114/72 mmHg · Temp 98.4°F · HR 76 bpm',
        prescriptionSummary: 'Montelukast + Levocetirizine SOS; Vitamin D3 supplementation.',
      },
    ],
    uploadedReports: [
      {
        id: 'rep-101',
        title: 'Thyroid Profile & HbA1c Panel',
        category: 'Lab Report',
        fileName: 'ananya_thyroid_nov2026.pdf',
        fileSizeKb: 420,
        fileUrl: '#',
        uploadedBy: 'Priya Nair (Receptionist)',
        uploadedAt: '2026-11-11T10:15:00.000Z',
      },
    ],
    timeline: [
      {
        id: 'tl-103',
        eventType: 'visit',
        title: 'OPD Consultation Completed',
        description: 'Quarterly TSH & metabolic follow-up with Dr. Arjun Mehta, MD. Vitals stable.',
        actorName: 'Dr. Arjun Mehta',
        actorRole: 'doctor',
        createdAt: '2026-11-12T10:30:00.000Z',
      },
      {
        id: 'tl-102',
        eventType: 'report',
        title: 'Lab Report Uploaded',
        description: 'Uploaded Thyroid Profile & HbA1c Panel (ananya_thyroid_nov2026.pdf).',
        actorName: 'Priya Nair',
        actorRole: 'receptionist',
        createdAt: '2026-11-11T10:15:00.000Z',
      },
      {
        id: 'tl-101',
        eventType: 'registration',
        title: 'Patient Profile Created',
        description: 'Registered with MRN-1001 and ABHA ID 91-4821-7734-1029.',
        actorName: 'Priya Nair',
        actorRole: 'receptionist',
        createdAt: '2026-08-01T09:00:00.000Z',
      },
    ],
    createdAt: '2026-08-01T09:00:00.000Z',
    updatedAt: '2026-11-12T10:30:00.000Z',
  },
  {
    id: '22222222-2222-2222-2222-222222222002',
    mrn: 'MRN-1002',
    fullName: 'Rohan Kulkarni',
    age: 45,
    gender: 'Male',
    dob: '1981-09-22',
    phone: '+91 98802 55441',
    email: 'rohan.k@example.com',
    address: '704, Prestige Langleigh, Whitefield, Bengaluru 560066',
    occupation: 'Senior Finance Manager',
    bloodGroup: 'O+',
    emergencyContact: {
      name: 'Kavita Kulkarni',
      phone: '+91 98802 11220',
      relation: 'Spouse',
    },
    medicalHistory: 'Essential hypertension since 2022; L4-L5 disc bulge managed conservatively.',
    allergies: ['Sulfa Drugs'],
    chronicDiseases: ['Hypertension', 'Lumbar Spondylosis'],
    currentMedicines: ['Telmisartan 40 mg (1-0-0)', 'Rosuvastatin 10 mg (0-0-1)'],
    insurance: {
      provider: 'HDFC ERGO Optima Secure',
      policyNumber: 'HE-2026-441902',
      validTill: '2027-03-31',
    },
    abhaId: '91-3309-5512-8841',
    notes: 'Enrolled in 8-week posture & core rehabilitation program.',
    previousVisits: [
      {
        id: 'vis-201',
        visitDate: '2026-12-05',
        doctorName: 'Dr. Arjun Mehta, MD',
        chiefComplaint: 'BP check & lower back stiffness',
        diagnosis: 'Controlled Hypertension; Mechanical Low Back Pain',
        vitals: 'BP 126/80 mmHg · HR 74 bpm · SpO2 98%',
        prescriptionSummary: 'Continue Telmisartan 40 mg; physiotherapy 2x/week.',
      },
    ],
    uploadedReports: [
      {
        id: 'rep-201',
        title: 'MRI Lumbosacral Spine',
        category: 'Radiology',
        fileName: 'rohan_mri_lumbar.pdf',
        fileSizeKb: 1850,
        fileUrl: '#',
        uploadedBy: 'Dr. Arjun Mehta',
        uploadedAt: '2026-12-05T11:20:00.000Z',
      },
    ],
    timeline: [
      {
        id: 'tl-201',
        eventType: 'visit',
        title: 'BP & Rehab Review',
        description: 'BP 126/80 mmHg; referred for spine mobility physiotherapy.',
        actorName: 'Dr. Arjun Mehta',
        actorRole: 'doctor',
        createdAt: '2026-12-05T11:25:00.000Z',
      },
    ],
    createdAt: '2026-09-10T11:00:00.000Z',
    updatedAt: '2026-12-05T11:25:00.000Z',
  },
];

function generateUniqueMrn(): string {
  let maxNum = 1000;
  for (const p of patients) {
    const m = /^MRN-(\d+)$/.exec(p.mrn);
    if (m) {
      const n = Number(m[1]);
      if (n > maxNum) maxNum = n;
    }
  }
  return `MRN-${maxNum + 1}`;
}

export function updatePatientBasicProfile(
  patientId: string,
  updates: {
    fullName: string;
    phone: string;
    email?: string;
    address?: string;
    emergencyContactName?: string;
    emergencyContactPhone?: string;
  }
): PatientRecord | null {
  const target = patients.find((p) => p.id === patientId);
  if (!target) return null;
  target.fullName = updates.fullName.trim();
  target.phone = normalizeIndianPhone(updates.phone);
  if (updates.email !== undefined) target.email = updates.email;
  if (updates.address !== undefined) target.address = updates.address;
  if (updates.emergencyContactName !== undefined) {
    target.emergencyContact.name = updates.emergencyContactName;
  }
  if (updates.emergencyContactPhone !== undefined) {
    target.emergencyContact.phone = normalizeIndianPhone(updates.emergencyContactPhone);
  }
  target.updatedAt = new Date().toISOString();
  persistPatients();
  return target;
}

export function findPatientByIdentifier(identifier: string): PatientRecord | undefined {
  const raw = identifier.trim().toLowerCase();
  const digits = phoneLast10(raw);
  return patients.find(
    (p) =>
      p.id.toLowerCase() === raw ||
      p.mrn.toLowerCase() === raw ||
      (p.email && p.email.toLowerCase() === raw) ||
      (digits.length >= 10 && phoneLast10(p.phone) === digits)
  );
}

export function ensurePatientRecord(params: {
  fullName: string;
  phone: string;
  email?: string;
  age?: number;
  gender?: 'Male' | 'Female' | 'Other';
  visitReason?: string;
  source?: string;
}): PatientRecord {
  const normalizedPhone = phoneLast10(params.phone);
  const formattedPhone = normalizeIndianPhone(params.phone);
  const targetName = params.fullName.trim().toLowerCase();
  const existing = patients.find(
    (p) =>
      p.fullName.trim().toLowerCase() === targetName &&
      (!normalizedPhone || phoneLast10(p.phone) === normalizedPhone)
  );
  const now = new Date().toISOString();
  if (existing) {
    existing.updatedAt = now;
    existing.phone = formattedPhone;
    if (params.email && !existing.email) existing.email = params.email;
    if (params.visitReason) {
      existing.notes = params.visitReason;
      existing.timeline.unshift({
        id: crypto.randomUUID(),
        eventType: 'visit',
        title: params.source || 'Clinic Visit',
        description: params.visitReason,
        actorName: 'Clinic Desk',
        actorRole: 'receptionist',
        createdAt: now,
      });
    }
    persistPatients();
    void syncPatientToSupabase(existing).catch((e) => console.warn('[Supabase:patient]', e.message));
    return existing;
  }

  const mrn = generateUniqueMrn();
  const created: PatientRecord = {
    id: crypto.randomUUID(),
    mrn,
    fullName: params.fullName.trim(),
    age: params.age ?? 30,
    gender: params.gender ?? 'Female',
    dob: '1996-01-01',
    phone: formattedPhone,
    email: params.email || '',
    address: '',
    occupation: '',
    bloodGroup: 'O+',
    emergencyContact: { name: '', phone: '', relation: '' },
    medicalHistory: '',
    allergies: [],
    chronicDiseases: [],
    currentMedicines: [],
    insurance: { provider: '', policyNumber: '', validTill: '' },
    abhaId: '',
    notes: params.visitReason || '',
    previousVisits: [],
    uploadedReports: [],
    timeline: [
      {
        id: crypto.randomUUID(),
        eventType: 'registration',
        title: params.source || 'Auto-Registered Patient',
        description: params.visitReason || `Registered ${params.fullName} (${mrn})`,
        actorName: 'Clinic Desk',
        actorRole: 'receptionist',
        createdAt: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
  patients.unshift(created);
  persistPatients();
  void syncPatientToSupabase(created).catch((e) => console.warn('[Supabase:patient]', e.message));
  return created;
}

patientsRouter.use(requireAuth);

// 1. List / Search Patients
patientsRouter.get('/', requirePermission('patients:read'), (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const includeArchived = String(req.query.includeArchived || '') === 'true';
  const visible = includeArchived ? patients : patients.filter((p) => !p.isArchived);
  const filtered = !q
    ? visible
    : visible.filter(
        (p) =>
          p.fullName.toLowerCase().includes(q) ||
          p.phone.toLowerCase().includes(q) ||
          p.mrn.toLowerCase().includes(q) ||
          p.abhaId.toLowerCase().includes(q) ||
          p.chronicDiseases.some((d) => d.toLowerCase().includes(q))
      );

  res.json({ patients: filtered, total: filtered.length });
});

// Delete a patient -> moves to Recycle Bin (admin or doctor only)
async function deleteSinglePatientToRecycleBin(
  patient: PatientRecord,
  actor: { id: string; fullName: string; role: string },
  ipAddress: string
): Promise<void> {
  revokePatientPortalAccess(patient.id, patient.phone);
  await moveToRecycleBin({
    entityType: 'patient',
    entityId: patient.id,
    displayName: `${patient.fullName} (${patient.mrn})`,
    summary: `Phone: ${patient.phone} · ${patient.age}y ${patient.gender}`,
    payload: patient,
    deletedBy: actor.fullName,
    deletedByRole: actor.role,
  });

  const idx = patients.findIndex((p) => p.id === patient.id);
  if (idx !== -1) patients.splice(idx, 1);
  persistPatients();
  await deleteInSupabase('patient_profiles', { id: patient.id }).catch((e) =>
    console.warn('[Supabase:patient_delete]', e.message)
  );

  recordActivity({
    userId: actor.id,
    actorName: actor.fullName,
    actorRole: actor.role as any,
    action: 'patient.deleted',
    resource: 'patients',
    details: `Moved patient ${patient.fullName} (${patient.mrn}) to Recycle Bin and removed portal access.`,
    ipAddress,
  });
}

patientsRouter.post('/bulk-delete', requirePermission('patients:write'), async (req: AuthenticatedRequest, res) => {
  if (req.user?.role !== 'admin' && req.user?.role !== 'doctor') {
    res.status(403).json({ error: 'Only an admin or doctor can delete patients.' });
    return;
  }
  const ids = Array.isArray(req.body?.ids) ? (req.body.ids as string[]) : [];
  if (ids.length === 0) {
    res.status(400).json({ error: 'Select at least one patient to delete.' });
    return;
  }

  let deletedCount = 0;
  for (const id of ids) {
    const patient = patients.find((p) => p.id === id);
    if (patient) {
      await deleteSinglePatientToRecycleBin(patient, req.user, req.ip || '127.0.0.1');
      deletedCount += 1;
    }
  }

  res.json({
    deletedCount,
    message: `Moved ${deletedCount} patient(s) to Recycle Bin.`,
  });
});

patientsRouter.delete('/:id', requirePermission('patients:write'), async (req: AuthenticatedRequest, res) => {
  if (req.user?.role !== 'admin' && req.user?.role !== 'doctor') {
    res.status(403).json({ error: 'Only an admin or doctor can delete patients.' });
    return;
  }

  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const patient = patients.find((p) => p.id === id);
  if (!patient) {
    res.status(404).json({ error: 'Patient not found.' });
    return;
  }

  await deleteSinglePatientToRecycleBin(patient, req.user, req.ip || '127.0.0.1');

  res.json({
    action: 'deleted',
    id: patient.id,
    message: `Moved ${patient.fullName} (${patient.mrn}) to Recycle Bin.`,
  });
});

// 2. Get Single 360° Patient Profile
patientsRouter.get('/:id', requirePermission('patients:read'), (req, res) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const patient = patients.find((p) => p.id === id);
  if (!patient) {
    res.status(404).json({ error: 'Patient not found.' });
    return;
  }
  res.json({ patient });
});

// 3. Create New Patient Profile
patientsRouter.post('/', requirePermission('patients:write'), async (req: AuthenticatedRequest, res) => {
  const parsed = patientInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Validation failed for patient profile.',
      details: parsed.error.flatten(),
    });
    return;
  }

  const now = new Date().toISOString();
  const mrn = generateUniqueMrn();
  const created: PatientRecord = {
    id: crypto.randomUUID(),
    mrn,
    ...parsed.data,
    fullName: parsed.data.fullName.trim(),
    phone: normalizeIndianPhone(parsed.data.phone),
    previousVisits: [],
    uploadedReports: [],
    timeline: [
      {
        id: crypto.randomUUID(),
        eventType: 'registration',
        title: 'Patient Profile Created',
        description: `Registered ${parsed.data.fullName.trim()} (${mrn})${
          parsed.data.medicalHistory ? ` · Problem: ${parsed.data.medicalHistory}` : ''
        }`,
        actorName: req.user!.fullName,
        actorRole: req.user!.role,
        createdAt: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  try {
    await syncPatientToSupabase(created);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to save patient to Supabase.',
    });
    return;
  }

  patients.unshift(created);
  persistPatients();
  recordActivity({
    userId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'patient.created',
    resource: 'patient_profiles',
    details: `Registered patient ${created.fullName} (${created.mrn})`,
    ipAddress: req.ip || '127.0.0.1',
  });

  res.status(201).json({ patient: created, message: `Patient ${created.mrn} registered.` });
});

// 4. Update Patient Profile (logs interaction in Timeline)
patientsRouter.put('/:id', requirePermission('patients:write'), (req: AuthenticatedRequest, res) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const idx = patients.findIndex((p) => p.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Patient not found.' });
    return;
  }

  const parsed = patientInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed.', details: parsed.error.flatten() });
    return;
  }

  const now = new Date().toISOString();
  const existing = patients[idx];
  const updated: PatientRecord = {
    ...existing,
    ...parsed.data,
    updatedAt: now,
    timeline: [
      {
        id: crypto.randomUUID(),
        eventType: 'profile_update',
        title: 'Patient Profile Updated',
        description: 'Updated demographics, clinical history, insurance, or notes.',
        actorName: req.user!.fullName,
        actorRole: req.user!.role,
        createdAt: now,
      },
      ...existing.timeline,
    ],
  };

  patients[idx] = updated;
  persistPatients();
  recordActivity({
    userId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'patient.updated',
    resource: 'patient_profiles',
    details: `Updated profile for ${updated.fullName} (${updated.mrn})`,
    ipAddress: req.ip || '127.0.0.1',
  });

  res.json({ patient: updated, message: 'Patient profile updated.' });
});

// 5. Log Previous/New Visit
patientsRouter.post('/:id/visits', requirePermission('patients:write'), (req: AuthenticatedRequest, res) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const patient = patients.find((p) => p.id === id);
  if (!patient) {
    res.status(404).json({ error: 'Patient not found.' });
    return;
  }

  const visitSchema = z.object({
    visitDate: z.string().min(4),
    doctorName: z.string().min(2),
    chiefComplaint: z.string().min(2),
    diagnosis: z.string().default(''),
    vitals: z.string().default(''),
    prescriptionSummary: z.string().default(''),
  });
  const parsed = visitSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Visit details are incomplete.' });
    return;
  }

  const now = new Date().toISOString();
  const visit: PatientVisit = { id: crypto.randomUUID(), ...parsed.data };
  patient.previousVisits.unshift(visit);
  patient.updatedAt = now;
  persistPatients();
  patient.timeline.unshift({
    id: crypto.randomUUID(),
    eventType: 'visit',
    title: `Visit Logged (${visit.visitDate})`,
    description: `${visit.doctorName} — ${visit.chiefComplaint}${
      visit.diagnosis ? ` · Dx: ${visit.diagnosis}` : ''
    }`,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    createdAt: now,
  });

  res.status(201).json({ patient, message: 'Visit added to patient history & timeline.' });
});

// 6. Upload Medical Report
patientsRouter.post('/:id/reports', requirePermission('patients:write'), (req: AuthenticatedRequest, res) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const patient = patients.find((p) => p.id === id);
  if (!patient) {
    res.status(404).json({ error: 'Patient not found.' });
    return;
  }

  const reportSchema = z.object({
    title: z.string().min(2).max(160),
    category: z.string().default('Lab Report'),
    fileName: z
      .string()
      .min(1)
      .max(200)
      .regex(/^[a-zA-Z0-9._\-\s()]+\.(pdf|png|jpg|jpeg)$/i, 'Only PDF, PNG, and JPG files are allowed.'),
    fileSizeKb: z.number().min(1).max(5120, 'File size must not exceed 5 MB.'),
    fileUrl: z.string().min(1),
  });
  const parsed = reportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid report payload.' });
    return;
  }

  const now = new Date().toISOString();
  const report: PatientReport = {
    id: crypto.randomUUID(),
    ...parsed.data,
    uploadedBy: `${req.user!.fullName} (${req.user!.role})`,
    uploadedAt: now,
  };
  patient.uploadedReports.unshift(report);
  patient.updatedAt = now;
  persistPatients();
  patient.timeline.unshift({
    id: crypto.randomUUID(),
    eventType: 'report',
    title: `Report Uploaded: ${report.title}`,
    description: `${report.category} · ${report.fileName} (${report.fileSizeKb} KB)`,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    createdAt: now,
  });

  res.status(201).json({ patient, message: 'Report uploaded and recorded in timeline.' });
});

// 7. Add Interaction Note to Timeline
patientsRouter.post('/:id/notes', requirePermission('patients:read'), (req: AuthenticatedRequest, res) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const patient = patients.find((p) => p.id === id);
  if (!patient) {
    res.status(404).json({ error: 'Patient not found.' });
    return;
  }

  const noteSchema = z.object({
    title: z.string().min(2).default('Clinical / Staff Interaction Note'),
    description: z.string().min(2).max(1500),
  });
  const parsed = noteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid note.' });
    return;
  }

  const now = new Date().toISOString();
  patient.updatedAt = now;
  persistPatients();
  patient.timeline.unshift({
    id: crypto.randomUUID(),
    eventType: 'note',
    title: parsed.data.title,
    description: parsed.data.description,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    createdAt: now,
  });

  res.status(201).json({ patient, message: 'Interaction logged to patient timeline.' });
});
