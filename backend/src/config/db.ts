import { env } from './env.js';
import { getSupabaseAdmin } from './supabase.js';

export const DEFAULT_CLINIC_ID = '11111111-1111-1111-1111-111111111111';

export async function ensureDefaultClinicInSupabase(): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return;

  const { error } = await supabase.from('clinics').upsert(
    {
      id: DEFAULT_CLINIC_ID,
      name: 'Aurelia Dental Studio',
      slug: 'aurelia-dental',
      specialty: 'dentist',
      timezone: 'Asia/Kolkata',
      currency: 'INR',
    },
    { onConflict: 'id' }
  );

  if (error) {
    console.error('[Supabase Clinic Bootstrap Error]', error.message);
  }
}

/**
 * Persist a record to Supabase PostgreSQL.
 * Throws an error if Supabase is configured and the write fails so callers can surface it.
 */
export async function syncToSupabase(
  table: string,
  payload: Record<string, unknown>,
  options: { upsert?: boolean; onConflict?: string } = {}
): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    if (env.NODE_ENV === 'production') {
      throw new Error('Supabase is not configured. Cannot save data permanently.');
    }
    return;
  }

  const query = options.upsert
    ? supabase
        .from(table)
        .upsert(payload, options.onConflict ? { onConflict: options.onConflict } : undefined)
    : supabase.from(table).insert(payload);

  const { error } = await query;
  if (error) {
    console.error(`[Supabase Sync:${table}]`, error.message);
    throw new Error(`Database save failed (${table}): ${error.message}`);
  }
}

export async function updateInSupabase(
  table: string,
  match: Record<string, unknown>,
  updates: Record<string, unknown>
): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    if (env.NODE_ENV === 'production') {
      throw new Error('Supabase is not configured. Cannot update data permanently.');
    }
    return;
  }

  let query = supabase.from(table).update(updates);
  for (const [k, v] of Object.entries(match)) {
    query = query.eq(k, v);
  }
  const { error } = await query;
  if (error) {
    console.error(`[Supabase Update:${table}]`, error.message);
    throw new Error(`Database update failed (${table}): ${error.message}`);
  }
}

export async function deleteInSupabase(
  table: string,
  match: Record<string, unknown>
): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return;

  let query = supabase.from(table).delete();
  for (const [k, v] of Object.entries(match)) {
    query = query.eq(k, v);
  }
  const { error } = await query;
  if (error) {
    console.error(`[Supabase Delete:${table}]`, error.message);
    throw new Error(`Database delete failed (${table}): ${error.message}`);
  }
}
