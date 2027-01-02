import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { requirePermission } from '../auth/rbac.js';
import { recordActivity } from '../auth/store.js';
import { deleteInSupabase } from '../config/db.js';
import {
  getMonthPrefixIST,
  getTodayIST,
  isSameDayIST,
  isSameMonthIST,
  normalizeIndianPhone,
} from '../config/istTime.js';
import {
  readLocalStore,
  writeLocalStore,
} from '../config/localStore.js';
import {
  syncInvoiceToSupabase,
  syncTransactionToSupabase,
} from '../config/supabaseHydrate.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { moveToRecycleBin } from './recycleBin.js';

export const billingRouter = Router();

export type PaymentMethod = 'upi' | 'cash' | 'card' | 'net_banking' | 'insurance';

export interface InvoiceItem {
  description: string;
  qty: number;
  unitPrice: number;
}

export interface PaymentTransaction {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  patientName: string;
  txType: 'payment' | 'refund';
  method: PaymentMethod;
  amount: number;
  referenceNo: string;
  note: string;
  createdBy: string;
  createdAt: string;
}

export interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  visitId?: string;
  patientName: string;
  patientPhone: string;
  gstin: string;
  items: InvoiceItem[];
  subtotal: number;
  discountAmount: number;
  gstRate: number;
  gstAmount: number;
  totalAmount: number;
  paidAmount: number;
  refundedAmount: number;
  paymentMethod: PaymentMethod | null;
  status: 'pending' | 'paid' | 'partial' | 'refunded';
  issuedAt: string;
}

export interface BillingSettings {
  defaultConsultationGstRate: number;
  clinicGstin: string;
}

interface BillingStoreData {
  invoices: InvoiceRecord[];
  transactions: PaymentTransaction[];
  settings?: BillingSettings;
}

const storedBilling = readLocalStore<BillingStoreData>('billing', {
  invoices: [],
  transactions: [],
  settings: { defaultConsultationGstRate: 0, clinicGstin: '' },
});

const invoices: InvoiceRecord[] = storedBilling.invoices;
const transactions: PaymentTransaction[] = storedBilling.transactions;

export function getInvoicesSnapshot(): InvoiceRecord[] {
  return invoices;
}

export async function restoreInvoiceFromRecycleBin(payload: unknown): Promise<void> {
  const data = payload as { invoice?: InvoiceRecord; transactions?: PaymentTransaction[] };
  const inv = data?.invoice ?? (payload as InvoiceRecord);
  if (!inv || !inv.id) return;
  if (!invoices.some((i) => i.id === inv.id)) {
    invoices.unshift(inv);
  }
  const txs = Array.isArray(data?.transactions) ? data.transactions : [];
  for (const tx of txs) {
    if (tx?.id && !transactions.some((t) => t.id === tx.id)) {
      transactions.unshift(tx);
      await syncTransactionToSupabase(tx).catch((e) =>
        console.warn('[Supabase:tx_restore]', e.message)
      );
    }
  }
  persistBilling();
  await syncInvoiceToSupabase(inv).catch((e) => console.warn('[Supabase:inv_restore]', e.message));
}
const billingSettings: BillingSettings = storedBilling.settings ?? {
  defaultConsultationGstRate: 0,
  clinicGstin: '',
};

function persistBilling() {
  writeLocalStore<BillingStoreData>('billing', {
    invoices,
    transactions,
    settings: billingSettings,
  });
}

function generateUniqueInvoiceNumber(): string {
  const year = getTodayIST().slice(0, 4);
  const prefix = `INV-${year}-`;
  let maxSeq = 0;
  for (const inv of invoices) {
    if (inv.invoiceNumber.startsWith(prefix)) {
      const seq = Number(inv.invoiceNumber.slice(prefix.length));
      if (!Number.isNaN(seq) && seq > maxSeq) maxSeq = seq;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

function computeRevenueSummary() {
  const todayStr = getTodayIST();
  const monthPrefix = getMonthPrefixIST();

  const dailyCollection = transactions
    .filter((t) => t.txType === 'payment' && isSameDayIST(t.createdAt, todayStr))
    .reduce((sum, t) => sum + t.amount, 0);

  const monthlyCollection = transactions
    .filter((t) => t.txType === 'payment' && isSameMonthIST(t.createdAt, monthPrefix))
    .reduce((sum, t) => sum + t.amount, 0);

  const totalRefunds = transactions
    .filter((t) => t.txType === 'refund')
    .reduce((sum, t) => sum + t.amount, 0);

  const outstandingAmount = invoices
    .filter((i) => i.status === 'pending' || i.status === 'partial')
    .reduce((sum, i) => sum + Math.max(0, i.totalAmount - i.paidAmount), 0);

  const byMethod: Record<PaymentMethod, number> = {
    upi: 0,
    cash: 0,
    card: 0,
    net_banking: 0,
    insurance: 0,
  };
  for (const t of transactions) {
    if (t.txType === 'payment') byMethod[t.method] += t.amount;
  }

  return {
    dailyCollection,
    monthlyCollection,
    outstandingAmount,
    totalRefunds,
    byMethod,
  };
}

export function createWalkinVisitBill(params: {
  visitId?: string;
  patientName: string;
  patientPhone: string;
  visitReason: string;
  amount?: number;
  gstRate?: number;
}): InvoiceRecord {
  if (params.visitId) {
    const existing = invoices.find((i) => i.visitId === params.visitId);
    if (existing) return existing;
  }

  const unitPrice = params.amount && params.amount > 0 ? params.amount : 600;
  const gstRate = params.gstRate ?? billingSettings.defaultConsultationGstRate ?? 0;
  const gstAmount = Number(((unitPrice * gstRate) / 100).toFixed(2));
  const totalAmount = Number((unitPrice + gstAmount).toFixed(2));
  const invoiceNumber = generateUniqueInvoiceNumber();
  const created: InvoiceRecord = {
    id: crypto.randomUUID(),
    invoiceNumber,
    visitId: params.visitId,
    patientName: params.patientName.trim(),
    patientPhone: normalizeIndianPhone(params.patientPhone),
    gstin: billingSettings.clinicGstin || '',
    items: [
      {
        description: params.visitReason || 'OPD Consultation',
        qty: 1,
        unitPrice,
      },
    ],
    subtotal: unitPrice,
    discountAmount: 0,
    gstRate,
    gstAmount,
    totalAmount,
    paidAmount: 0,
    refundedAmount: 0,
    paymentMethod: null,
    status: 'pending',
    issuedAt: new Date().toISOString(),
  };
  invoices.unshift(created);
  persistBilling();
  void syncInvoiceToSupabase(created).catch((e) => console.warn('[Supabase:invoice]', e.message));
  return created;
}

export function getBillingSnapshot() {
  return {
    invoices,
    transactions,
    summary: computeRevenueSummary(),
  };
}

export function getTodaysPatientsLog() {
  const todayStr = getTodayIST();
  const paidTodayTxByInvoice = new Map<string, PaymentTransaction>();
  for (const tx of transactions) {
    if (tx.txType === 'payment' && isSameDayIST(tx.createdAt, todayStr)) {
      if (!paidTodayTxByInvoice.has(tx.invoiceId)) {
        paidTodayTxByInvoice.set(tx.invoiceId, tx);
      }
    }
  }

  return invoices
    .filter((inv) => isSameDayIST(inv.issuedAt, todayStr) && inv.paidAmount > 0)
    .map((inv) => {
      const tx = paidTodayTxByInvoice.get(inv.id);
      return {
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        patientName: inv.patientName,
        patientPhone: inv.patientPhone,
        service: inv.items.map((i) => i.description).join(', ') || 'Consultation',
        subtotal: inv.subtotal,
        gstAmount: inv.gstAmount,
        totalAmount: inv.totalAmount,
        paidAmount: inv.paidAmount,
        paymentMethod: inv.paymentMethod ?? tx?.method ?? 'cash',
        referenceNo: tx?.referenceNo ?? inv.invoiceNumber,
        status: inv.status,
        notedAt: tx?.createdAt ?? inv.issuedAt,
      };
    });
}

billingRouter.use(requireAuth);

billingRouter.get('/', requirePermission('billing:read'), (_req, res) => {
  res.json({
    invoices,
    transactions,
    settings: billingSettings,
    summary: computeRevenueSummary(),
  });
});

billingRouter.put('/settings', requirePermission('billing:manage'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    defaultConsultationGstRate: z.coerce.number().min(0).max(28),
    clinicGstin: z.string().max(20).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid GST rate (0-28%) is required.' });
    return;
  }
  billingSettings.defaultConsultationGstRate = parsed.data.defaultConsultationGstRate;
  billingSettings.clinicGstin = parsed.data.clinicGstin;
  persistBilling();
  recordActivity({
    userId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'billing.settings_updated',
    resource: 'billing_settings',
    details: `Updated default consultation GST rate to ${billingSettings.defaultConsultationGstRate}%`,
    ipAddress: req.ip || '127.0.0.1',
  });
  res.json({ settings: billingSettings, message: 'Billing GST settings saved.' });
});

billingRouter.get('/today-patients', requirePermission('billing:read'), (_req, res) => {
  const patients = getTodaysPatientsLog();
  const totalCollected = patients.reduce((sum, p) => sum + p.paidAmount, 0);
  res.json({
    date: getTodayIST(),
    count: patients.length,
    totalCollected,
    patients,
  });
});

const createInvoiceSchema = z.object({
  patientName: z.string().min(2),
  patientPhone: z.string().min(7),
  gstin: z.string().max(20).optional().default(''),
  items: z
    .array(
      z.object({
        description: z.string().min(2),
        qty: z.coerce.number().int().min(1),
        unitPrice: z.coerce.number().min(0),
      })
    )
    .min(1),
  discountAmount: z.coerce.number().min(0).default(0),
  gstRate: z.coerce.number().min(0).max(28).default(0),
  paymentMethod: z.enum(['upi', 'cash', 'card', 'net_banking', 'insurance']).optional(),
  markPaid: z.boolean().default(false),
});

billingRouter.post('/invoices', requirePermission('billing:manage'), (req: AuthenticatedRequest, res) => {
  const parsed = createInvoiceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid invoice payload.' });
    return;
  }

  const d = parsed.data;
  const subtotal = d.items.reduce((sum, item) => sum + item.qty * item.unitPrice, 0);
  const discount = Math.min(d.discountAmount, subtotal);
  const taxable = subtotal - discount;
  const gstAmount = Number(((taxable * d.gstRate) / 100).toFixed(2));
  const totalAmount = Number((taxable + gstAmount).toFixed(2));

  const invoiceNumber = generateUniqueInvoiceNumber();
  const now = new Date().toISOString();
  const isPaid = d.markPaid && Boolean(d.paymentMethod);

  const created: InvoiceRecord = {
    id: crypto.randomUUID(),
    invoiceNumber,
    patientName: d.patientName,
    patientPhone: d.patientPhone,
    gstin: d.gstin,
    items: d.items,
    subtotal,
    discountAmount: discount,
    gstRate: d.gstRate,
    gstAmount,
    totalAmount,
    paidAmount: isPaid ? totalAmount : 0,
    refundedAmount: 0,
    paymentMethod: isPaid ? d.paymentMethod! : null,
    status: isPaid ? 'paid' : 'pending',
    issuedAt: now,
  };

  invoices.unshift(created);

  if (isPaid && d.paymentMethod) {
    const tx: PaymentTransaction = {
      id: crypto.randomUUID(),
      invoiceId: created.id,
      invoiceNumber,
      patientName: created.patientName,
      txType: 'payment',
      method: d.paymentMethod,
      amount: totalAmount,
      referenceNo: `${d.paymentMethod.toUpperCase()}-${Math.floor(100000 + Math.random() * 900000)}`,
      note: 'Collected at invoice creation',
      createdBy: req.user!.fullName,
      createdAt: now,
    };
    transactions.unshift(tx);
    void syncTransactionToSupabase(tx).catch((e) =>
      console.warn('[Supabase:billing_tx]', e.message)
    );
  }

  persistBilling();
  void syncInvoiceToSupabase(created).catch((e) =>
    console.warn('[Supabase:billing_invoice]', e.message)
  );

  recordActivity({
    userId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'billing.invoice_created',
    resource: 'invoices',
    details: `Created ${invoiceNumber} for ${created.patientName} (INR ${totalAmount})`,
    ipAddress: req.ip || '127.0.0.1',
  });

  res.status(201).json({
    invoice: created,
    summary: computeRevenueSummary(),
    message: `Invoice ${invoiceNumber} created (₹${totalAmount}).`,
  });
});

billingRouter.post('/invoices/:id/pay', requirePermission('billing:manage'), (req: AuthenticatedRequest, res) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const inv = invoices.find((i) => i.id === id);
  if (!inv) {
    res.status(404).json({ error: 'Invoice not found.' });
    return;
  }

  const schema = z.object({
    method: z.enum(['upi', 'cash', 'card', 'net_banking', 'insurance']),
    amount: z.coerce.number().positive(),
    referenceNo: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid payment method and amount required.' });
    return;
  }

  const remaining = Number(Math.max(0, inv.totalAmount - inv.paidAmount).toFixed(2));
  if (inv.status === 'paid' || remaining <= 0) {
    res.status(409).json({ error: `Invoice ${inv.invoiceNumber} is already fully paid.` });
    return;
  }
  if (parsed.data.amount > remaining + 0.01) {
    res.status(400).json({
      error: `Payment ₹${parsed.data.amount} exceeds remaining balance of ₹${remaining}.`,
    });
    return;
  }
  const payAmt = Number(Math.min(parsed.data.amount, remaining).toFixed(2));
  inv.paidAmount = Number((inv.paidAmount + payAmt).toFixed(2));
  inv.paymentMethod = parsed.data.method;
  inv.status = inv.paidAmount >= inv.totalAmount - 0.01 ? 'paid' : 'partial';

  const payTx: PaymentTransaction = {
    id: crypto.randomUUID(),
    invoiceId: inv.id,
    invoiceNumber: inv.invoiceNumber,
    patientName: inv.patientName,
    txType: 'payment',
    method: parsed.data.method,
    amount: payAmt,
    referenceNo:
      parsed.data.referenceNo ||
      `${parsed.data.method.toUpperCase()}-${Math.floor(100000 + Math.random() * 900000)}`,
    note: 'Invoice settlement',
    createdBy: req.user!.fullName,
    createdAt: new Date().toISOString(),
  };
  transactions.unshift(payTx);
  persistBilling();
  void syncInvoiceToSupabase(inv).catch((e) =>
    console.warn('[Supabase:billing_invoice]', e.message)
  );
  void syncTransactionToSupabase(payTx).catch((e) =>
    console.warn('[Supabase:billing_tx]', e.message)
  );

  res.json({
    invoice: inv,
    transactions,
    summary: computeRevenueSummary(),
    message: `Recorded ₹${payAmt} via ${parsed.data.method.toUpperCase()} for ${inv.invoiceNumber}.`,
  });
});

billingRouter.post('/invoices/:id/refund', requirePermission('billing:manage'), (req: AuthenticatedRequest, res) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const inv = invoices.find((i) => i.id === id);
  if (!inv) {
    res.status(404).json({ error: 'Invoice not found.' });
    return;
  }

  const schema = z.object({
    amount: z.coerce.number().positive(),
    reason: z.string().min(2).default('Consultation refund'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid refund amount required.' });
    return;
  }

  const refundable = Math.max(0, inv.paidAmount - inv.refundedAmount);
  if (parsed.data.amount > refundable) {
    res.status(400).json({ error: `Max refundable amount is ₹${refundable}.` });
    return;
  }

  inv.refundedAmount = Number((inv.refundedAmount + parsed.data.amount).toFixed(2));
  inv.status = 'refunded';

  transactions.unshift({
    id: crypto.randomUUID(),
    invoiceId: inv.id,
    invoiceNumber: inv.invoiceNumber,
    patientName: inv.patientName,
    txType: 'refund',
    method: inv.paymentMethod || 'upi',
    amount: parsed.data.amount,
    referenceNo: `REF-${Math.floor(100000 + Math.random() * 900000)}`,
    note: parsed.data.reason,
    createdBy: req.user!.fullName,
    createdAt: new Date().toISOString(),
  });
  persistBilling();

  recordActivity({
    userId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'billing.refund_issued',
    resource: 'invoices',
    details: `Refunded INR ${parsed.data.amount} on ${inv.invoiceNumber}`,
    ipAddress: req.ip || '127.0.0.1',
  });

  res.json({
    invoice: inv,
    transactions,
    summary: computeRevenueSummary(),
    message: `Refunded ₹${parsed.data.amount} on ${inv.invoiceNumber}.`,
  });
});

// Edit unpaid invoice (items, discount, tax, gstin)
billingRouter.put(
  '/invoices/:id',
  requirePermission('billing:manage'),
  async (req: AuthenticatedRequest, res) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const inv = invoices.find((i) => i.id === id);
    if (!inv) {
      res.status(404).json({ error: 'Invoice not found.' });
      return;
    }
    if (inv.status !== 'pending' || inv.paidAmount > 0) {
      res.status(409).json({ error: 'Only unpaid invoices can be edited.' });
      return;
    }

    const editSchema = z.object({
      gstin: z.string().max(20).optional(),
      items: z
        .array(
          z.object({
            description: z.string().min(2),
            qty: z.coerce.number().int().min(1),
            unitPrice: z.coerce.number().min(0),
          })
        )
        .min(1),
      discountAmount: z.coerce.number().min(0).default(0),
      gstRate: z.coerce.number().min(0).max(28).default(0),
    });

    const parsed = editSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid items, discount, and GST rate are required.' });
      return;
    }

    const d = parsed.data;
    const subtotal = d.items.reduce((sum, item) => sum + item.qty * item.unitPrice, 0);
    const discount = Math.min(d.discountAmount, subtotal);
    const taxable = subtotal - discount;
    const gstAmount = Number(((taxable * d.gstRate) / 100).toFixed(2));
    const totalAmount = Number((taxable + gstAmount).toFixed(2));

    inv.items = d.items;
    if (d.gstin !== undefined) inv.gstin = d.gstin;
    inv.subtotal = subtotal;
    inv.discountAmount = discount;
    inv.gstRate = d.gstRate;
    inv.gstAmount = gstAmount;
    inv.totalAmount = totalAmount;

    persistBilling();
    await syncInvoiceToSupabase(inv).catch((e) =>
      console.warn('[Supabase:billing_update]', e.message)
    );

    recordActivity({
      userId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      action: 'billing.invoice_updated',
      resource: 'invoices',
      details: `Updated unpaid invoice ${inv.invoiceNumber} (New total: ₹${totalAmount})`,
      ipAddress: req.ip || '127.0.0.1',
    });

    res.json({
      invoice: inv,
      invoices,
      summary: computeRevenueSummary(),
      message: `Updated ${inv.invoiceNumber} (₹${totalAmount}).`,
    });
  }
);

async function deleteInvoiceToRecycleBin(
  inv: InvoiceRecord,
  actor: { id: string; fullName: string; role: string },
  ipAddress: string
): Promise<void> {
  const matchingTxs = transactions.filter((t) => t.invoiceId === inv.id);
  await moveToRecycleBin({
    entityType: 'invoice',
    entityId: inv.id,
    displayName: `${inv.invoiceNumber} · ${inv.patientName}`,
    summary: `Total ₹${inv.totalAmount} · Paid ₹${inv.paidAmount} · ${inv.status.toUpperCase()}`,
    payload: { invoice: inv, transactions: matchingTxs },
    deletedBy: actor.fullName,
    deletedByRole: actor.role,
  });

  const idx = invoices.findIndex((i) => i.id === inv.id);
  if (idx !== -1) invoices.splice(idx, 1);
  for (let i = transactions.length - 1; i >= 0; i -= 1) {
    if (transactions[i].invoiceId === inv.id) {
      transactions.splice(i, 1);
    }
  }

  persistBilling();
  await deleteInSupabase('payment_transactions', { invoice_id: inv.id }).catch((e) =>
    console.warn('[Supabase:tx_delete]', e.message)
  );
  await deleteInSupabase('invoices', { id: inv.id }).catch((e) =>
    console.warn('[Supabase:invoice_delete]', e.message)
  );

  recordActivity({
    userId: actor.id,
    actorName: actor.fullName,
    actorRole: actor.role as any,
    action: 'billing.invoice_deleted',
    resource: 'invoices',
    details: `Moved invoice ${inv.invoiceNumber} (${inv.patientName}, ₹${inv.totalAmount}, ${inv.status}) to Recycle Bin`,
    ipAddress,
  });
}

// Bulk delete invoices (paid or unpaid) -> Recycle Bin (admin or doctor only)
billingRouter.post(
  '/invoices/bulk-delete',
  requirePermission('billing:manage'),
  async (req: AuthenticatedRequest, res) => {
    if (req.user?.role !== 'admin' && req.user?.role !== 'doctor') {
      res.status(403).json({ error: 'Only an admin or doctor can delete invoices.' });
      return;
    }
    const ids = Array.isArray(req.body?.ids) ? (req.body.ids as string[]) : [];
    if (ids.length === 0) {
      res.status(400).json({ error: 'Select at least one invoice to delete.' });
      return;
    }
    let deletedCount = 0;
    for (const id of ids) {
      const inv = invoices.find((item) => item.id === id);
      if (inv) {
        await deleteInvoiceToRecycleBin(inv, req.user, req.ip || '127.0.0.1');
        deletedCount += 1;
      }
    }
    res.json({
      deletedCount,
      invoices,
      transactions,
      summary: computeRevenueSummary(),
      message: `Moved ${deletedCount} invoice(s) to Recycle Bin.`,
    });
  }
);

// Delete an invoice (paid or unpaid) -> Recycle Bin (admin or doctor only)
billingRouter.delete(
  '/invoices/:id',
  requirePermission('billing:manage'),
  async (req: AuthenticatedRequest, res) => {
    if (req.user?.role !== 'admin' && req.user?.role !== 'doctor') {
      res.status(403).json({ error: 'Only an admin or doctor can delete invoices.' });
      return;
    }

    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const inv = invoices.find((item) => item.id === id);
    if (!inv) {
      res.status(404).json({ error: 'Invoice not found.' });
      return;
    }

    await deleteInvoiceToRecycleBin(inv, req.user, req.ip || '127.0.0.1');

    res.json({
      deleted: true,
      id: inv.id,
      invoices,
      transactions,
      summary: computeRevenueSummary(),
      message: `Moved invoice ${inv.invoiceNumber} to Recycle Bin.`,
    });
  }
);
