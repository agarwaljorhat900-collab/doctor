import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { generateSessionToken, sha256 } from '../auth/crypto.js';
import {
  createExternalAppointment,
  formatTime12h,
  generateAvailableSlotsForDate,
  getAppointmentsSnapshot,
  getDispatchLogsSnapshot,
} from './appointments.js';
import { getDoctorProfileSnapshot } from './doctorProfile.js';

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

const portalSessions = new Map<string, string>(); // tokenHash -> patientId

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

const tomorrow = new Date(Date.now() + 86400_000).toISOString().split('T')[0];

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
  const patientId = portalSessions.get(sha256(token));
  if (!patientId || patientId !== portalPatient.id) return null;
  return portalPatient;
}

// 1. Patient Portal Login (Phone / Email + Demo 1-Click)
patientPortalRouter.post('/login', (req, res) => {
  const schema = z.object({
    identifier: z.string().min(3),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter your registered phone number or email.' });
    return;
  }

  const token = generateSessionToken();
  portalSessions.set(sha256(token), portalPatient.id);

  res.json({
    token,
    patient: portalPatient,
    message: `Welcome back, ${portalPatient.fullName}.`,
  });
});

// 2. Get Sanitized Patient Portal Bundle (ZERO internal notes / CRM analytics / staff notes)
patientPortalRouter.get('/me', (req, res) => {
  const patient = requirePatientSession(req.headers.authorization);
  if (!patient) {
    res.status(401).json({ error: 'Patient session required.' });
    return;
  }

  // Sync statuses from live CRM appointments
  const crmApts = getAppointmentsSnapshot();
  const syncedAppointments = portalAppointments.map((pa) => {
    const match = crmApts.find((c) => c.bookingId === pa.bookingId || c.id === pa.id);
    if (!match) return pa;
    return {
      ...pa,
      appointmentDate: match.appointmentDate,
      startTime: match.startTime,
      endTime: match.endTime,
      status: match.status === 'rejected' ? 'cancelled' : match.status,
    };
  });

  const cleanPhone = patient.phone.replace(/\D/g, '').slice(-10);
  const messages = getDispatchLogsSnapshot().filter(
    (d) =>
      d.recipient.replace(/\D/g, '').includes(cleanPhone) ||
      d.recipient.toLowerCase() === patient.email.toLowerCase()
  );

  res.json({
    patient,
    appointments: syncedAppointments,
    prescriptions: portalPrescriptions,
    reports: portalReports,
    invoices: portalInvoices,
    messages,
  });
});

// 3. Update Own Profile
patientPortalRouter.put('/profile', (req, res) => {
  const patient = requirePatientSession(req.headers.authorization);
  if (!patient) {
    res.status(401).json({ error: 'Patient session required.' });
    return;
  }

  const schema = z.object({
    fullName: z.string().min(2),
    phone: z.string().min(7),
    email: z.string().email(),
    address: z.string().max(300),
    emergencyContactName: z.string().max(120),
    emergencyContactPhone: z.string().max(30),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid profile details.' });
    return;
  }

  Object.assign(portalPatient, parsed.data);
  res.json({ patient: portalPatient, message: 'Your profile has been updated.' });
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
