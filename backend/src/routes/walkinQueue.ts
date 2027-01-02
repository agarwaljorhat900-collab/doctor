import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { requirePermission } from '../auth/rbac.js';
import { recordActivity } from '../auth/store.js';
import {
  getTodayIST,
  normalizeIndianPhone,
  phoneLast10,
} from '../config/istTime.js';
import { deleteInSupabase } from '../config/db.js';
import {
  readLocalStore,
  writeLocalStore,
} from '../config/localStore.js';
import { syncWalkinToSupabase } from '../config/supabaseHydrate.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { markAppointmentCompletedById } from './appointments.js';
import { createWalkinVisitBill, type InvoiceRecord } from './billing.js';
import { getDoctorProfileSnapshot } from './doctorProfile.js';
import { ensurePatientRecord } from './patients.js';
import { moveToRecycleBin } from './recycleBin.js';

export const walkinQueueRouter = Router();

export type WalkinStatus = 'waiting' | 'with_doctor' | 'completed' | 'cancelled';

export interface WalkinEntry {
  id: string;
  appointmentId?: string;
  queueDate: string;
  tokenNumber: number;
  tokenCode: string;
  patientName: string;
  patientPhone: string;
  specialty: string;
  visitReason: string;
  priority: 'normal' | 'urgent';
  status: WalkinStatus;
  checkedInAt: string;
  calledAt: string | null;
  completedAt: string | null;
}

const AVG_CONSULT_MINUTES = 15;
const todayStr = () => getTodayIST();

interface WalkinStoreData {
  nextTokenCounter: number;
  queue: WalkinEntry[];
}

const emptyWalkins: WalkinStoreData = {
  nextTokenCounter: 1,
  queue: [],
};

const storedQueue = readLocalStore<WalkinStoreData>('walkin_queue', emptyWalkins);

let nextTokenCounter = storedQueue.nextTokenCounter || 1;
let queue: WalkinEntry[] = storedQueue.queue;

function persistQueue() {
  writeLocalStore<WalkinStoreData>('walkin_queue', { nextTokenCounter, queue });
}

export function getWalkinSnapshot() {
  return computeQueueSnapshot();
}

export async function restoreWalkinFromRecycleBin(payload: unknown): Promise<void> {
  const rec = payload as WalkinEntry;
  if (!rec || !rec.id) return;
  const idx = queue.findIndex((q) => q.id === rec.id);
  if (idx === -1) {
    queue.unshift(rec);
  } else {
    queue[idx] = rec;
  }
  persistQueue();
  await syncWalkinToSupabase(rec).catch((e) => console.warn('[Supabase:walkin_restore]', e.message));
}

export function enqueueApprovedAppointment(params: {
  appointmentId?: string;
  patientName: string;
  patientPhone: string;
  specialty: string;
  visitReason: string;
}): WalkinEntry {
  const targetPhone10 = phoneLast10(params.patientPhone);
  const existing = queue.find(
    (q) =>
      ((params.appointmentId && q.appointmentId === params.appointmentId) ||
        (q.patientName.toLowerCase() === params.patientName.trim().toLowerCase() &&
          phoneLast10(q.patientPhone) === targetPhone10)) &&
      (q.status === 'waiting' || q.status === 'with_doctor')
  );
  if (existing) return existing;

  const tokenNumber = nextTokenCounter++;
  const tokenCode = `T-${String(tokenNumber).padStart(3, '0')}`;
  const entry: WalkinEntry = {
    id: crypto.randomUUID(),
    appointmentId: params.appointmentId,
    queueDate: todayStr(),
    tokenNumber,
    tokenCode,
    patientName: params.patientName.trim(),
    patientPhone: normalizeIndianPhone(params.patientPhone),
    specialty: params.specialty,
    visitReason: params.visitReason || 'Approved Appointment Visit',
    priority: 'normal',
    status: 'waiting',
    checkedInAt: new Date().toISOString(),
    calledAt: null,
    completedAt: null,
  };
  queue.push(entry);
  persistQueue();
  void syncWalkinToSupabase(entry).catch((e) => console.warn('[Supabase:walkin]', e.message));
  return entry;
}

export function removeQueueEntryForAppointment(appointmentId: string, patientPhone?: string): void {
  const p10 = patientPhone ? phoneLast10(patientPhone) : '';
  const before = queue.length;
  queue = queue.filter(
    (q) =>
      q.appointmentId !== appointmentId &&
      !(p10 && phoneLast10(q.patientPhone) === p10 && q.status === 'waiting')
  );
  if (queue.length !== before) {
    persistQueue();
  }
}

function computeQueueSnapshot() {
  const waitingOrdered = queue
    .filter((q) => q.status === 'waiting')
    .sort((a, b) => {
      if (a.priority !== b.priority) return a.priority === 'urgent' ? -1 : 1;
      return a.tokenNumber - b.tokenNumber;
    });

  const enriched = queue.map((item) => {
    let estimatedWaitMinutes = 0;
    if (item.status === 'waiting') {
      const idx = waitingOrdered.findIndex((w) => w.id === item.id);
      const hasDoctorBusy = queue.some((q) => q.status === 'with_doctor');
      estimatedWaitMinutes = (idx + (hasDoctorBusy ? 1 : 0)) * AVG_CONSULT_MINUTES;
    }
    return { ...item, estimatedWaitMinutes };
  });

  const nowServing = queue.find((q) => q.status === 'with_doctor') ?? null;
  const counts = {
    waiting: queue.filter((q) => q.status === 'waiting').length,
    with_doctor: queue.filter((q) => q.status === 'with_doctor').length,
    completed: queue.filter((q) => q.status === 'completed').length,
    cancelled: queue.filter((q) => q.status === 'cancelled').length,
  };

  return { items: enriched, nowServing, counts, avgConsultMinutes: AVG_CONSULT_MINUTES };
}

// Public / Lobby TV Display endpoint
walkinQueueRouter.get('/display', (_req, res) => {
  const snap = computeQueueSnapshot();
  res.json({
    nowServing: snap.nowServing
      ? { tokenCode: snap.nowServing.tokenCode, patientName: snap.nowServing.patientName }
      : null,
    waitingList: snap.items
      .filter((i) => i.status === 'waiting')
      .map((i) => ({
        id: i.id,
        tokenCode: i.tokenCode,
        patientName: i.patientName,
        priority: i.priority,
        estimatedWaitMinutes: i.estimatedWaitMinutes,
      })),
    avgConsultMinutes: snap.avgConsultMinutes,
  });
});

walkinQueueRouter.use(requireAuth);

walkinQueueRouter.get('/', requirePermission('appointments:read'), (_req, res) => {
  res.json(computeQueueSnapshot());
});

const createWalkinSchema = z.object({
  patientName: z.string().min(2, 'Patient name is required.'),
  patientPhone: z.string().min(7, 'Valid phone number is required.'),
  specialty: z.string().default('General & Preventive Medicine'),
  visitReason: z.string().max(240).default('Walk-in OPD Consultation'),
  priority: z.enum(['normal', 'urgent']).default('normal'),
});

walkinQueueRouter.post(
  '/',
  requirePermission('appointments:manage'),
  (req: AuthenticatedRequest, res) => {
    const parsed = createWalkinSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid walk-in data.' });
      return;
    }

    const tokenNumber = nextTokenCounter++;
    const tokenCode = `T-${String(tokenNumber).padStart(3, '0')}`;
    const entry: WalkinEntry = {
      id: crypto.randomUUID(),
      queueDate: todayStr(),
      tokenNumber,
      tokenCode,
      ...parsed.data,
      patientName: parsed.data.patientName.trim(),
      patientPhone: normalizeIndianPhone(parsed.data.patientPhone),
      status: 'waiting',
      checkedInAt: new Date().toISOString(),
      calledAt: null,
      completedAt: null,
    };

    queue.push(entry);
    persistQueue();
    ensurePatientRecord({
      fullName: entry.patientName,
      phone: entry.patientPhone,
      visitReason: entry.visitReason,
      source: `Walk-In ${entry.tokenCode}`,
    });
    recordActivity({
      userId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      action: 'walkin.token_generated',
      resource: 'walkin_queue',
      details: `Generated walk-in token ${tokenCode} for ${entry.patientName}`,
      ipAddress: req.ip || '127.0.0.1',
    });

    res.status(201).json({
      entry,
      ...computeQueueSnapshot(),
      message: `Walk-in token ${tokenCode} generated for ${entry.patientName}.`,
    });
  }
);

walkinQueueRouter.patch(
  '/:id/status',
  requirePermission('appointments:manage'),
  (req: AuthenticatedRequest, res) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const item = queue.find((q) => q.id === id);
    if (!item) {
      res.status(404).json({ error: 'Queue entry not found.' });
      return;
    }

    const schema = z.object({
      status: z.enum(['waiting', 'with_doctor', 'completed', 'cancelled']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid status.' });
      return;
    }

    item.status = parsed.data.status;
    const now = new Date().toISOString();
    let completedBill: InvoiceRecord | null = null;
    if (parsed.data.status === 'with_doctor') item.calledAt = now;
    if (parsed.data.status === 'completed') {
      item.completedAt = now;
      const fee = getDoctorProfileSnapshot().consultationFee;
      completedBill = createWalkinVisitBill({
        visitId: item.id,
        patientName: item.patientName,
        patientPhone: item.patientPhone,
        visitReason: item.visitReason,
        amount: fee > 0 ? fee : 600,
      });
    }
    persistQueue();

    recordActivity({
      userId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      action: `walkin.status_${parsed.data.status}`,
      resource: 'walkin_queue',
      details: `Token ${item.tokenCode} (${item.patientName}) marked ${parsed.data.status}`,
      ipAddress: req.ip || '127.0.0.1',
    });

    res.json({
      entry: item,
      completedBill,
      completedQueueId: completedBill ? item.id : null,
      ...computeQueueSnapshot(),
      message: completedBill
        ? `Token ${item.tokenCode} completed. Bill ${completedBill.invoiceNumber} (₹${completedBill.totalAmount}) generated & stored.`
        : `Token ${item.tokenCode} updated to ${parsed.data.status.replace('_', ' ')}.`,
    });
  }
);

walkinQueueRouter.post(
  '/call-next',
  requirePermission('appointments:manage'),
  (req: AuthenticatedRequest, res) => {
    const now = new Date().toISOString();
    let completedBill: InvoiceRecord | null = null;
    let completedQueueId: string | null = null;

    // Complete current with_doctor patient and auto-generate & store their visit bill
    const fee = getDoctorProfileSnapshot().consultationFee;
    for (const q of queue) {
      if (q.status === 'with_doctor') {
        q.status = 'completed';
        q.completedAt = now;
        completedQueueId = q.id;
        completedBill = createWalkinVisitBill({
          visitId: q.id,
          patientName: q.patientName,
          patientPhone: q.patientPhone,
          visitReason: q.visitReason,
          amount: fee > 0 ? fee : 600,
        });
      }
    }

    const nextWaiting = queue
      .filter((q) => q.status === 'waiting')
      .sort((a, b) => {
        if (a.priority !== b.priority) return a.priority === 'urgent' ? -1 : 1;
        return a.tokenNumber - b.tokenNumber;
      })[0];

    if (!nextWaiting) {
      persistQueue();
      res.json({
        completedBill,
        completedQueueId,
        ...computeQueueSnapshot(),
        message: completedBill
          ? `Visit completed & bill ${completedBill.invoiceNumber} (₹${completedBill.totalAmount}) stored. No more waiting patients.`
          : 'No waiting patients in the queue.',
      });
      return;
    }

    nextWaiting.status = 'with_doctor';
    nextWaiting.calledAt = now;
    persistQueue();

    recordActivity({
      userId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      action: 'walkin.called_next',
      resource: 'walkin_queue',
      details: `Called next token ${nextWaiting.tokenCode} (${nextWaiting.patientName})${
        completedBill ? ` · Auto-generated bill ${completedBill.invoiceNumber}` : ''
      }`,
      ipAddress: req.ip || '127.0.0.1',
    });

    res.json({
      entry: nextWaiting,
      completedBill,
      completedQueueId,
      ...computeQueueSnapshot(),
      message: completedBill
        ? `Generated bill ${completedBill.invoiceNumber} (₹${completedBill.totalAmount}). Now serving ${nextWaiting.tokenCode} — ${nextWaiting.patientName}.`
        : `Now serving ${nextWaiting.tokenCode} — ${nextWaiting.patientName}.`,
    });
  }
);

walkinQueueRouter.post(
  '/bulk-delete',
  requirePermission('appointments:manage'),
  async (req: AuthenticatedRequest, res) => {
    if (req.user?.role !== 'admin' && req.user?.role !== 'doctor') {
      res.status(403).json({ error: 'Only an admin or doctor can bulk-delete queue entries.' });
      return;
    }
    const ids = Array.isArray(req.body?.ids) ? (req.body.ids as string[]) : [];
    if (ids.length === 0) {
      res.status(400).json({ error: 'Select at least one queue entry to delete.' });
      return;
    }
    let deletedCount = 0;
    for (const id of ids) {
      const idx = queue.findIndex((q) => q.id === id);
      if (idx !== -1) {
        const [removed] = queue.splice(idx, 1);
        await moveToRecycleBin({
          entityType: 'walkin',
          entityId: removed.id,
          displayName: `${removed.tokenCode} · ${removed.patientName}`,
          summary: `${removed.queueDate} · ${removed.visitReason || removed.specialty}`,
          payload: removed,
          deletedBy: req.user.fullName,
          deletedByRole: req.user.role,
        });
        void deleteInSupabase('walkin_queue', { id: removed.id }).catch((e) =>
          console.warn('[Supabase:walkin_delete]', e.message)
        );
        recordActivity({
          userId: req.user.id,
          actorName: req.user.fullName,
          actorRole: req.user.role,
          action: 'walkin.deleted',
          resource: 'walkin_queue',
          details: `Moved walk-in queue entry ${removed.tokenCode} (${removed.patientName}) to Recycle Bin`,
          ipAddress: req.ip || '127.0.0.1',
        });
        deletedCount += 1;
      }
    }
    persistQueue();
    res.json({
      ...computeQueueSnapshot(),
      deletedCount,
      message: `Moved ${deletedCount} queue entry(s) to Recycle Bin.`,
    });
  }
);

walkinQueueRouter.delete(
  '/:id',
  requirePermission('appointments:manage'),
  async (req: AuthenticatedRequest, res) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const keepAppointment = String(req.query.keepAppointment || '') === 'true';
    const idx = queue.findIndex((q) => q.id === id);
    if (idx !== -1) {
      const [removed] = queue.splice(idx, 1);
      if (!keepAppointment && removed.appointmentId) {
        markAppointmentCompletedById(removed.appointmentId);
      }
      if (keepAppointment) {
        await moveToRecycleBin({
          entityType: 'walkin',
          entityId: removed.id,
          displayName: `${removed.tokenCode} · ${removed.patientName}`,
          summary: `${removed.queueDate} · ${removed.visitReason || removed.specialty}`,
          payload: removed,
          deletedBy: req.user!.fullName,
          deletedByRole: req.user!.role,
        });
      }
      persistQueue();
      void deleteInSupabase('walkin_queue', { id }).catch((e) =>
        console.warn('[Supabase:walkin_delete]', e.message)
      );
      recordActivity({
        userId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: req.user!.role,
        action: keepAppointment ? 'walkin.deleted' : 'walkin.paid_removed',
        resource: 'walkin_queue',
        details: keepAppointment
          ? `Moved walk-in queue entry ${removed.tokenCode} (${removed.patientName}) to Recycle Bin; patient record kept`
          : `Removed paid walk-in ${removed.tokenCode} (${removed.patientName}) from active queue`,
        ipAddress: req.ip || '127.0.0.1',
      });
    }
    res.json({ ...computeQueueSnapshot(), removed: idx !== -1 });
  }
);
