import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { requirePermission } from '../auth/rbac.js';
import { recordActivity } from '../auth/store.js';
import { readLocalStore, writeLocalStore } from '../config/localStore.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';

export const laboratoryRouter = Router();

export type LabSampleStatus = 'booked' | 'sample_collected' | 'processing' | 'report_ready';

export interface LabTestOrder {
  id: string;
  orderNumber: string;
  patientName: string;
  patientPhone: string;
  testName: string;
  sampleType: string;
  fee: number;
  status: LabSampleStatus;
  findings: string;
  reportFileName: string;
  bookedAt: string;
  updatedAt: string;
}

const storedOrders = readLocalStore<LabTestOrder[]>('laboratory', [
  {
    id: 'lab-1',
    orderNumber: 'LAB-1001',
    patientName: 'Priya Verma',
    patientPhone: '+91 9845211009',
    testName: 'CBCT Dental 3D Scan + Digital OPG',
    sampleType: 'Imaging / Digital Scan',
    fee: 1400,
    status: 'sample_collected',
    findings: '',
    reportFileName: '',
    bookedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
]);

const labOrders: LabTestOrder[] = storedOrders;

function persistLab(): void {
  writeLocalStore<LabTestOrder[]>('laboratory', labOrders);
}

laboratoryRouter.use(requireAuth);

laboratoryRouter.get('/', requirePermission('patients:read'), (_req, res) => {
  res.json({ orders: labOrders });
});

const bookSchema = z.object({
  patientName: z.string().min(2),
  patientPhone: z.string().min(7),
  testName: z.string().min(2),
  sampleType: z.string().default('Blood / Swab / Imaging'),
  fee: z.coerce.number().min(0).default(500),
});

laboratoryRouter.post('/book', requirePermission('clinical:write'), (req: AuthenticatedRequest, res) => {
  const parsed = bookSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid test booking.' });
    return;
  }

  const now = new Date().toISOString();
  const orderNumber = `LAB-${1001 + labOrders.length}`;
  const created: LabTestOrder = {
    id: crypto.randomUUID(),
    orderNumber,
    ...parsed.data,
    status: 'booked',
    findings: '',
    reportFileName: '',
    bookedAt: now,
    updatedAt: now,
  };
  labOrders.unshift(created);
  persistLab();

  recordActivity({
    userId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'lab.test_booked',
    resource: 'lab_orders',
    details: `Booked ${created.testName} (${orderNumber}) for ${created.patientName}`,
    ipAddress: req.ip || '127.0.0.1',
  });

  res.status(201).json({ order: created, orders: labOrders, message: `Booked ${orderNumber}.` });
});

laboratoryRouter.patch('/:id/status', requirePermission('clinical:write'), (req: AuthenticatedRequest, res) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const order = labOrders.find((o) => o.id === id);
  if (!order) {
    res.status(404).json({ error: 'Lab order not found.' });
    return;
  }

  const schema = z.object({
    status: z.enum(['booked', 'sample_collected', 'processing', 'report_ready']),
    findings: z.string().optional(),
    reportFileName: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid status update.' });
    return;
  }

  order.status = parsed.data.status;
  if (parsed.data.findings !== undefined) order.findings = parsed.data.findings;
  if (parsed.data.reportFileName !== undefined) order.reportFileName = parsed.data.reportFileName;
  order.updatedAt = new Date().toISOString();
  persistLab();

  recordActivity({
    userId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'lab.status_updated',
    resource: 'lab_orders',
    details: `${order.orderNumber} updated to ${order.status}`,
    ipAddress: req.ip || '127.0.0.1',
  });

  res.json({ order, orders: labOrders, message: `${order.orderNumber} updated to ${order.status.replace('_', ' ')}.` });
});
