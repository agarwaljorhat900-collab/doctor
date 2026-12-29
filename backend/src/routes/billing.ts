import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { requirePermission } from '../auth/rbac.js';
import { recordActivity } from '../auth/store.js';
import { getMonthPrefixIST, getTodayIST, normalizeIndianPhone } from '../config/istTime.js';
import {
  pruneOlderThanRetention,
  readLocalStore,
  writeLocalStore,
} from '../config/localStore.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';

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

interface BillingStoreData {
  invoices: InvoiceRecord[];
  transactions: PaymentTransaction[];
}

const storedBilling = readLocalStore<BillingStoreData>('billing', {
  invoices: [],
  transactions: [],
});

let invoices: InvoiceRecord[] = pruneOlderThanRetention(storedBilling.invoices, (i) => i.issuedAt);
let transactions: PaymentTransaction[] = pruneOlderThanRetention(
  storedBilling.transactions,
  (t) => t.createdAt
);

function persistBilling() {
  invoices = pruneOlderThanRetention(invoices, (i) => i.issuedAt);
  transactions = pruneOlderThanRetention(transactions, (t) => t.createdAt);
  writeLocalStore<BillingStoreData>('billing', { invoices, transactions });
}

function computeRevenueSummary() {
  const todayStr = getTodayIST();
  const monthPrefix = getMonthPrefixIST();

  const dailyCollection = transactions
    .filter((t) => t.txType === 'payment' && t.createdAt.startsWith(todayStr))
    .reduce((sum, t) => sum + t.amount, 0);

  const monthlyCollection = transactions
    .filter((t) => t.txType === 'payment' && t.createdAt.startsWith(monthPrefix))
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
  patientName: string;
  patientPhone: string;
  visitReason: string;
  amount?: number;
}): InvoiceRecord {
  const unitPrice = params.amount && params.amount > 0 ? params.amount : 600;
  const gstRate = 5;
  const gstAmount = Number(((unitPrice * gstRate) / 100).toFixed(2));
  const totalAmount = Number((unitPrice + gstAmount).toFixed(2));
  const invoiceNumber = `INV-2026-${String(101 + invoices.length).padStart(4, '0')}`;
  const created: InvoiceRecord = {
    id: crypto.randomUUID(),
    invoiceNumber,
    patientName: params.patientName.trim(),
    patientPhone: normalizeIndianPhone(params.patientPhone),
    gstin: '29AABCA1234F1Z5',
    items: [
      {
        description: params.visitReason || 'Dental Consultation & Checkup',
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
    if (tx.txType === 'payment' && tx.createdAt.startsWith(todayStr)) {
      if (!paidTodayTxByInvoice.has(tx.invoiceId)) {
        paidTodayTxByInvoice.set(tx.invoiceId, tx);
      }
    }
  }

  return invoices
    .filter((inv) => inv.issuedAt.startsWith(todayStr) && inv.paidAmount > 0)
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
    summary: computeRevenueSummary(),
  });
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
  gstRate: z.coerce.number().min(0).max(28).default(5),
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

  const invoiceNumber = `INV-2026-${String(101 + invoices.length).padStart(4, '0')}`;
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
    transactions.unshift({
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
    });
  }

  persistBilling();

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

  const remaining = Math.max(0, inv.totalAmount - inv.paidAmount);
  const payAmt = Math.min(parsed.data.amount, remaining || parsed.data.amount);
  inv.paidAmount = Number((inv.paidAmount + payAmt).toFixed(2));
  inv.paymentMethod = parsed.data.method;
  inv.status = inv.paidAmount >= inv.totalAmount ? 'paid' : 'partial';

  transactions.unshift({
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
  });
  persistBilling();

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
