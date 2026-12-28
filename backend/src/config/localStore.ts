import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), '.data');
export const RETENTION_DAYS = 7;
const RETENTION_MS = RETENTION_DAYS * 24 * 60 * 60 * 1000;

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

export function isWithinRetentionDays(isoTimestamp?: string | null, days = RETENTION_DAYS): boolean {
  if (!isoTimestamp) return true;
  const ts = Date.parse(isoTimestamp);
  if (Number.isNaN(ts)) return true;
  const maxAgeMs = days * 24 * 60 * 60 * 1000;
  return Date.now() - ts <= maxAgeMs;
}

export function pruneOlderThanRetention<T>(
  items: T[],
  getTimestamp: (item: T) => string | null | undefined
): T[] {
  const cutoff = Date.now() - RETENTION_MS;
  return items.filter((item) => {
    const raw = getTimestamp(item);
    if (!raw) return true;
    const ts = Date.parse(raw);
    return Number.isNaN(ts) || ts >= cutoff;
  });
}
