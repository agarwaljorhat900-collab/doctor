import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { recordActivity } from '../auth/store.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { formatTime12h, getAppointmentsSnapshot } from './appointments.js';
import { getBillingSnapshot, getTodaysPatientsLog } from './billing.js';

export const doctorPortalRouter = Router();

interface InternalDoctorNote {
  id: string;
  patientName: string;
  mrn: string;
  note: string;
  author: string;
  createdAt: string;
}

interface FollowUpItem {
  id: string;
  patientName: string;
  patientPhone: string;
  mrn: string;
  reason: string;
  dueDate: string;
  status: 'due' | 'reminded' | 'completed';
}

interface LabReportReviewItem {
  id: string;
  patientName: string;
  mrn: string;
  title: string;
  uploadedAt: string;
  flagged: boolean;
  reviewed: boolean;
}

const internalNotes: InternalDoctorNote[] = [
  {
    id: 'in-1',
    patientName: 'Ananya Sharma',
    mrn: 'MRN-1001',
    note: 'Monitor TSH closely on next visit; consider stepping down Thyronorm if TSH < 1.5.',
    author: 'Dr. Arjun Mehta, MD',
    createdAt: new Date(Date.now() - 2 * 86400_000).toISOString(),
  },
  {
    id: 'in-2',
    patientName: 'Rohan Kulkarni',
    mrn: 'MRN-1002',
    note: 'Patient reported mild morning stiffness; verify physiotherapy adherence before increasing load.',
    author: 'Dr. Arjun Mehta, MD',
    createdAt: new Date(Date.now() - 86400_000).toISOString(),
  },
];

const followUps: FollowUpItem[] = [
  {
    id: 'fu-1',
    patientName: 'Ananya Sharma',
    patientPhone: '+91 98451 22334',
    mrn: 'MRN-1001',
    reason: 'Repeat Thyroid Profile & HbA1c',
    dueDate: new Date(Date.now() + 86400_000 * 2).toISOString().split('T')[0],
    status: 'due',
  },
  {
    id: 'fu-2',
    patientName: 'Rohan Kulkarni',
    patientPhone: '+91 98802 55441',
    mrn: 'MRN-1002',
    reason: 'BP & Spine Rehab Progress Check',
    dueDate: new Date(Date.now() + 86400_000 * 4).toISOString().split('T')[0],
    status: 'due',
  },
];

const labReports: LabReportReviewItem[] = [
  {
    id: 'lr-1',
    patientName: 'Ananya Sharma',
    mrn: 'MRN-1001',
    title: 'Thyroid Profile & HbA1c Panel',
    uploadedAt: '2026-11-11',
    flagged: false,
    reviewed: true,
  },
  {
    id: 'lr-2',
    patientName: 'Rohan Kulkarni',
    mrn: 'MRN-1002',
    title: 'MRI Lumbosacral Spine + Lipid Profile',
    uploadedAt: '2026-12-05',
    flagged: true,
    reviewed: false,
  },
];

// Strict Guard: Only authenticated Doctor or Admin can access Doctor Portal (Patients are blocked)
doctorPortalRouter.use(requireAuth, (req: AuthenticatedRequest, res, next) => {
  if (!req.user || (req.user.role !== 'doctor' && req.user.role !== 'admin')) {
    res.status(403).json({
      error: 'Forbidden: Only Doctor or Admin accounts may access the Doctor Portal.',
    });
    return;
  }
  next();
});

doctorPortalRouter.get('/overview', (_req, res) => {
  const liveApts = getAppointmentsSnapshot();
  const billingSnap = getBillingSnapshot();
  const paidToday = getTodaysPatientsLog().map((p) => ({
    id: `paid-${p.id}`,
    token: p.invoiceNumber,
    patientName: p.patientName,
    mrn: p.patientPhone,
    ageSex: p.paymentMethod.toUpperCase(),
    time: new Date(p.notedAt).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    }),
    complaint: `${p.service} · ₹${p.paidAmount} (${p.paymentMethod.toUpperCase()})`,
    status: p.status === 'paid' ? 'Paid & Noted' : 'Partial Paid',
  }));

  const aptPatients = liveApts
    .filter((a) => a.status !== 'cancelled' && a.status !== 'rejected' && a.status !== 'completed')
    .slice(0, 8)
    .map((a) => ({
      id: a.id,
      token: a.bookingId,
      patientName: a.patientName,
      mrn: a.appointmentDate,
      ageSex: a.visitType === 'video' ? 'Video' : 'In-Clinic',
      time: formatTime12h(a.startTime),
      complaint: a.notes || a.specialty,
      status:
        a.status === 'pending_approval'
          ? 'Pending Approval'
          : a.status === 'approved'
          ? 'Approved'
          : a.status,
    }));

  const todaysPatients = [...paidToday, ...aptPatients];

  res.json({
    todaysPatients,
    revenue: {
      today: billingSnap.summary.dailyCollection,
      thisWeek: Math.max(118400, billingSnap.summary.monthlyCollection),
      thisMonth: Math.max(482600, billingSnap.summary.monthlyCollection),
      pendingDues: billingSnap.summary.outstandingAmount,
    },
    analytics: {
      returningRate: '68.2%',
      noShowRate: '3.1%',
      avgConsultMinutes: 15,
      patientGrowth: '+142 this month',
    },
    labReports,
    internalNotes,
    followUps,
  });
});

doctorPortalRouter.post('/internal-notes', (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    patientName: z.string().min(2),
    mrn: z.string().min(2).default('MRN-1001'),
    note: z.string().min(2).max(1500),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Patient name and note are required.' });
    return;
  }

  const created: InternalDoctorNote = {
    id: crypto.randomUUID(),
    ...parsed.data,
    author: req.user!.fullName,
    createdAt: new Date().toISOString(),
  };
  internalNotes.unshift(created);

  recordActivity({
    userId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'doctor_portal.internal_note_added',
    resource: 'internal_notes',
    details: `Added private clinical note for ${created.patientName} (${created.mrn})`,
    ipAddress: req.ip || '127.0.0.1',
  });

  res.status(201).json({ note: created, internalNotes });
});

doctorPortalRouter.patch('/lab-reports/:id/review', (req, res) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const item = labReports.find((r) => r.id === id);
  if (!item) {
    res.status(404).json({ error: 'Lab report not found.' });
    return;
  }
  item.reviewed = true;
  res.json({ report: item, labReports });
});

doctorPortalRouter.patch('/follow-ups/:id', (req, res) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const item = followUps.find((f) => f.id === id);
  if (!item) {
    res.status(404).json({ error: 'Follow-up not found.' });
    return;
  }
  const status = req.body?.status;
  if (status === 'reminded' || status === 'completed' || status === 'due') {
    item.status = status;
  }
  res.json({ followUp: item, followUps });
});
