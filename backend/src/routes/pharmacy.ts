import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { requirePermission } from '../auth/rbac.js';
import { recordActivity } from '../auth/store.js';
import { readLocalStore, writeLocalStore } from '../config/localStore.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';

export const pharmacyRouter = Router();

export interface MedicineStockItem {
  id: string;
  name: string;
  genericName: string;
  batchNo: string;
  expiryDate: string; // YYYY-MM-DD
  stockQty: number;
  minStockAlert: number;
  purchasePrice: number;
  mrp: number;
  supplier: string;
  updatedAt: string;
}

export interface PharmacyEntry {
  id: string;
  type: 'purchase' | 'sale';
  medicineId: string;
  medicineName: string;
  batchNo: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  partyName: string; // supplier or patient
  createdBy: string;
  createdAt: string;
}

interface PharmacyStoreData {
  stock: MedicineStockItem[];
  entries: PharmacyEntry[];
}

const defaultStock: MedicineStockItem[] = [
  {
    id: 'med-s1',
    name: 'Augmentin 625 Duo',
    genericName: 'Amoxicillin + Clavulanate',
    batchNo: 'AUG-26A',
    expiryDate: '2027-08-30',
    stockQty: 84,
    minStockAlert: 25,
    purchasePrice: 145,
    mrp: 205,
    supplier: 'MedPlus Distributors',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'med-s2',
    name: 'Ketorol DT 10mg',
    genericName: 'Ketorolac Tromethamine',
    batchNo: 'KET-11C',
    expiryDate: '2027-01-15',
    stockQty: 14,
    minStockAlert: 20,
    purchasePrice: 48,
    mrp: 72,
    supplier: 'Apollo Pharma Supply',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'med-s3',
    name: 'Pan-D Capsule',
    genericName: 'Pantoprazole + Domperidone',
    batchNo: 'PAN-92B',
    expiryDate: '2027-11-20',
    stockQty: 110,
    minStockAlert: 30,
    purchasePrice: 130,
    mrp: 190,
    supplier: 'MedPlus Distributors',
    updatedAt: new Date().toISOString(),
  },
];

const storedPharmacy = readLocalStore<PharmacyStoreData>('pharmacy', {
  stock: defaultStock,
  entries: [],
});

const stock: MedicineStockItem[] = storedPharmacy.stock;
const entries: PharmacyEntry[] = storedPharmacy.entries;

function persistPharmacy(): void {
  writeLocalStore<PharmacyStoreData>('pharmacy', { stock, entries });
}

function computeAlerts() {
  const now = Date.now();
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
  const lowStock = stock.filter((m) => m.stockQty <= m.minStockAlert);
  const expiringSoon = stock.filter((m) => {
    const exp = Date.parse(m.expiryDate);
    return !Number.isNaN(exp) && exp - now <= thirtyDaysMs;
  });
  return { lowStock, expiringSoon };
}

pharmacyRouter.use(requireAuth);

pharmacyRouter.get('/', requirePermission('patients:read'), (_req, res) => {
  res.json({
    stock,
    entries: entries.slice(0, 60),
    alerts: computeAlerts(),
  });
});

const purchaseSchema = z.object({
  medicineId: z.string().optional(),
  name: z.string().min(2),
  genericName: z.string().default(''),
  batchNo: z.string().min(1),
  expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  quantity: z.coerce.number().int().min(1),
  purchasePrice: z.coerce.number().min(0),
  mrp: z.coerce.number().min(0),
  minStockAlert: z.coerce.number().int().min(1).default(20),
  supplier: z.string().default('Direct Supplier'),
});

pharmacyRouter.post('/purchase', requirePermission('clinical:write'), (req: AuthenticatedRequest, res) => {
  const parsed = purchaseSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid purchase entry.' });
    return;
  }

  const d = parsed.data;
  const now = new Date().toISOString();
  let item = stock.find(
    (m) =>
      (d.medicineId && m.id === d.medicineId) ||
      (m.name.toLowerCase() === d.name.toLowerCase() && m.batchNo === d.batchNo)
  );

  if (item) {
    item.stockQty += d.quantity;
    item.purchasePrice = d.purchasePrice;
    item.mrp = d.mrp;
    item.expiryDate = d.expiryDate;
    item.supplier = d.supplier;
    item.updatedAt = now;
  } else {
    item = {
      id: crypto.randomUUID(),
      name: d.name,
      genericName: d.genericName,
      batchNo: d.batchNo,
      expiryDate: d.expiryDate,
      stockQty: d.quantity,
      minStockAlert: d.minStockAlert,
      purchasePrice: d.purchasePrice,
      mrp: d.mrp,
      supplier: d.supplier,
      updatedAt: now,
    };
    stock.unshift(item);
  }

  const entry: PharmacyEntry = {
    id: crypto.randomUUID(),
    type: 'purchase',
    medicineId: item.id,
    medicineName: item.name,
    batchNo: item.batchNo,
    quantity: d.quantity,
    unitPrice: d.purchasePrice,
    totalAmount: Number((d.quantity * d.purchasePrice).toFixed(2)),
    partyName: d.supplier,
    createdBy: req.user!.fullName,
    createdAt: now,
  };
  entries.unshift(entry);
  persistPharmacy();

  recordActivity({
    userId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'pharmacy.purchase_entry',
    resource: 'pharmacy_stock',
    details: `Purchased ${d.quantity}x ${item.name} (Batch ${item.batchNo})`,
    ipAddress: req.ip || '127.0.0.1',
  });

  res.status(201).json({
    item,
    entry,
    stock,
    entries: entries.slice(0, 60),
    alerts: computeAlerts(),
    message: `Added ${d.quantity} units of ${item.name} to stock.`,
  });
});

const saleSchema = z.object({
  medicineId: z.string().min(1),
  quantity: z.coerce.number().int().min(1),
  patientName: z.string().min(2).default('Walk-In Patient'),
});

pharmacyRouter.post('/sale', requirePermission('clinical:write'), (req: AuthenticatedRequest, res) => {
  const parsed = saleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid medicine and quantity required.' });
    return;
  }

  const item = stock.find((m) => m.id === parsed.data.medicineId);
  if (!item) {
    res.status(404).json({ error: 'Medicine not found in stock.' });
    return;
  }
  if (item.stockQty < parsed.data.quantity) {
    res.status(409).json({ error: `Only ${item.stockQty} units available in stock.` });
    return;
  }

  const now = new Date().toISOString();
  item.stockQty -= parsed.data.quantity;
  item.updatedAt = now;

  const entry: PharmacyEntry = {
    id: crypto.randomUUID(),
    type: 'sale',
    medicineId: item.id,
    medicineName: item.name,
    batchNo: item.batchNo,
    quantity: parsed.data.quantity,
    unitPrice: item.mrp,
    totalAmount: Number((parsed.data.quantity * item.mrp).toFixed(2)),
    partyName: parsed.data.patientName,
    createdBy: req.user!.fullName,
    createdAt: now,
  };
  entries.unshift(entry);
  persistPharmacy();

  recordActivity({
    userId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'pharmacy.sale_entry',
    resource: 'pharmacy_sales',
    details: `Dispensed ${parsed.data.quantity}x ${item.name} to ${parsed.data.patientName}`,
    ipAddress: req.ip || '127.0.0.1',
  });

  res.status(201).json({
    item,
    entry,
    stock,
    entries: entries.slice(0, 60),
    alerts: computeAlerts(),
    message: `Recorded sale of ${parsed.data.quantity}x ${item.name} (₹${entry.totalAmount}).`,
  });
});
