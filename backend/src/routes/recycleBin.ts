import crypto from 'node:crypto';
import { Router } from 'express';
import { recordActivity } from '../auth/store.js';
import { deleteInSupabase, syncToSupabase } from '../config/db.js';
import { readLocalStore, writeLocalStore } from '../config/localStore.js';
import { getSupabaseAdmin } from '../config/supabase.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { restoreAppointmentFromRecycleBin } from './appointments.js';
import { restoreInvoiceFromRecycleBin } from './billing.js';
import { restorePatientFromRecycleBin } from './patients.js';
import { restoreWalkinFromRecycleBin } from './walkinQueue.js';

export type RecycleEntityType = 'patient' | 'appointment' | 'walkin' | 'invoice';

export interface RecycleBinItem {
  id: string;
  entityType: RecycleEntityType;
  entityId: string;
  displayName: string;
  summary: string;
  payload: unknown;
  deletedBy: string;
  deletedByRole: string;
  deletedAt: string;
}

const DEFAULT_CLINIC_ID = '11111111-1111-1111-1111-111111111111';

const recycleBinItems = readLocalStore<RecycleBinItem[]>('recycle_bin', []);

function persistRecycleBin(): void {
  writeLocalStore<RecycleBinItem[]>('recycle_bin', recycleBinItems);
}

export async function hydrateRecycleBinFromSupabase(): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return;
  try {
    const { data, error } = await supabase
      .from('recycle_bin')
      .select('*')
      .eq('clinic_id', DEFAULT_CLINIC_ID)
      .order('deleted_at', { ascending: false });
    if (error || !data) return;

    const existingIds = new Set(recycleBinItems.map((i) => i.id));
    for (const row of data) {
      if (!existingIds.has(String(row.id))) {
        recycleBinItems.push({
          id: String(row.id),
          entityType: row.entity_type as RecycleEntityType,
          entityId: String(row.entity_id),
          displayName: String(row.display_name),
          summary: String(row.summary || ''),
          payload: row.payload,
          deletedBy: String(row.deleted_by),
          deletedByRole: String(row.deleted_by_role),
          deletedAt: String(row.deleted_at),
        });
      }
    }
    persistRecycleBin();
  } catch {
    // Table may not exist yet before migration 0026 is run
  }
}

export async function moveToRecycleBin(params: {
  entityType: RecycleEntityType;
  entityId: string;
  displayName: string;
  summary: string;
  payload: unknown;
  deletedBy: string;
  deletedByRole: string;
}): Promise<RecycleBinItem> {
  const item: RecycleBinItem = {
    id: crypto.randomUUID(),
    entityType: params.entityType,
    entityId: params.entityId,
    displayName: params.displayName,
    summary: params.summary,
    payload: params.payload,
    deletedBy: params.deletedBy,
    deletedByRole: params.deletedByRole,
    deletedAt: new Date().toISOString(),
  };

  recycleBinItems.unshift(item);
  persistRecycleBin();

  void syncToSupabase(
    'recycle_bin',
    {
      id: item.id,
      clinic_id: DEFAULT_CLINIC_ID,
      entity_type: item.entityType,
      entity_id: item.entityId,
      display_name: item.displayName,
      summary: item.summary,
      payload: item.payload,
      deleted_by: item.deletedBy,
      deleted_by_role: item.deletedByRole,
      deleted_at: item.deletedAt,
    },
    { upsert: true, onConflict: 'id' }
  ).catch((e) => console.warn('[Supabase:recycle_bin]', e.message));

  return item;
}

export const recycleBinRouter = Router();

recycleBinRouter.use(requireAuth);

function requireDoctorOrAdmin(req: AuthenticatedRequest): boolean {
  return req.user?.role === 'doctor' || req.user?.role === 'admin';
}

recycleBinRouter.get('/', (req: AuthenticatedRequest, res) => {
  if (!requireDoctorOrAdmin(req)) {
    res.status(403).json({ error: 'Only a doctor or admin can view the Recycle Bin.' });
    return;
  }
  const typeFilter = String(req.query.entityType || '').trim();
  const items = typeFilter
    ? recycleBinItems.filter((i) => i.entityType === typeFilter)
    : recycleBinItems;
  res.json({ items, total: items.length });
});

recycleBinRouter.post('/:id/restore', async (req: AuthenticatedRequest, res) => {
  if (!requireDoctorOrAdmin(req)) {
    res.status(403).json({ error: 'Only a doctor or admin can restore items from the Recycle Bin.' });
    return;
  }

  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const idx = recycleBinItems.findIndex((i) => i.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Recycle Bin item not found.' });
    return;
  }

  const item = recycleBinItems[idx];

  try {
    if (item.entityType === 'patient') {
      await restorePatientFromRecycleBin(item.payload);
    } else if (item.entityType === 'appointment') {
      await restoreAppointmentFromRecycleBin(item.payload);
    } else if (item.entityType === 'walkin') {
      await restoreWalkinFromRecycleBin(item.payload);
    } else if (item.entityType === 'invoice') {
      await restoreInvoiceFromRecycleBin(item.payload);
    }
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to restore item.',
    });
    return;
  }

  recycleBinItems.splice(idx, 1);
  persistRecycleBin();
  void deleteInSupabase('recycle_bin', { id: item.id }).catch((e) =>
    console.warn('[Supabase:recycle_bin_delete]', e.message)
  );

  recordActivity({
    userId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'recycle_bin.restored',
    resource: item.entityType,
    details: `Restored ${item.entityType} "${item.displayName}" (${item.entityId}) from Recycle Bin`,
    ipAddress: req.ip || '127.0.0.1',
  });

  res.json({
    restored: true,
    item,
    items: recycleBinItems,
    message: `Restored ${item.displayName} (${item.entityType}).`,
  });
});

recycleBinRouter.delete('/:id', async (req: AuthenticatedRequest, res) => {
  if (!requireDoctorOrAdmin(req)) {
    res.status(403).json({ error: 'Only a doctor or admin can permanently delete Recycle Bin items.' });
    return;
  }

  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const idx = recycleBinItems.findIndex((i) => i.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Recycle Bin item not found.' });
    return;
  }

  const [removed] = recycleBinItems.splice(idx, 1);
  persistRecycleBin();
  void deleteInSupabase('recycle_bin', { id: removed.id }).catch((e) =>
    console.warn('[Supabase:recycle_bin_purge]', e.message)
  );

  recordActivity({
    userId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'recycle_bin.purged',
    resource: removed.entityType,
    details: `Permanently deleted ${removed.entityType} "${removed.displayName}" from Recycle Bin`,
    ipAddress: req.ip || '127.0.0.1',
  });

  res.json({
    purged: true,
    items: recycleBinItems,
    message: `Permanently deleted ${removed.displayName}.`,
  });
});
