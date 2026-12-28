import { getSupabaseAdmin } from './supabase.js';

/**
 * Dual-mode Supabase persistence helper.
 * When SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are configured in .env,
 * writes and reads are mirrored to PostgreSQL/Supabase with RLS isolation.
 * In local demo mode (no Supabase credentials), operations succeed against the in-memory store.
 */
export async function syncToSupabase(
  table: string,
  payload: Record<string, unknown>,
  options: { upsert?: boolean; onConflict?: string } = {}
): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return;

  try {
    if (options.upsert) {
      await supabase
        .from(table)
        .upsert(payload, options.onConflict ? { onConflict: options.onConflict } : undefined);
    } else {
      await supabase.from(table).insert(payload);
    }
  } catch (err) {
    // Non-fatal in hybrid/offline-resilient mode; log for observability
    console.warn(`[Supabase Sync:${table}]`, err instanceof Error ? err.message : err);
  }
}

export async function updateInSupabase(
  table: string,
  match: Record<string, unknown>,
  updates: Record<string, unknown>
): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return;

  try {
    let query = supabase.from(table).update(updates);
    for (const [k, v] of Object.entries(match)) {
      query = query.eq(k, v);
    }
    await query;
  } catch (err) {
    console.warn(`[Supabase Update:${table}]`, err instanceof Error ? err.message : err);
  }
}
