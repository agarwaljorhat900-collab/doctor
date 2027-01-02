import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), '.data');

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function readLocalStore<T>(name: string, fallback: T): T {
  try {
    ensureDataDir();
    const filePath = path.join(DATA_DIR, `${name}.json`);
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeLocalStore<T>(name: string, data: T): void {
  try {
    ensureDataDir();
    const filePath = path.join(DATA_DIR, `${name}.json`);
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.warn(`[localStore:${name}] write failed:`, err instanceof Error ? err.message : err);
  }
}

/**
 * 7-day auto-delete has been permanently removed.
 * All clinic, patient, appointment, and billing records are retained indefinitely.
 */
export function isWithinRetentionDays(_isoTimestamp?: string | null): boolean {
  return true;
}

export function pruneOlderThanRetention<T>(
  items: T[],
  _getTimestamp?: (item: T) => string | null | undefined
): T[] {
  return items;
}
