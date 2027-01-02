export const IST_TIMEZONE = 'Asia/Kolkata';

export function toDateStringIST(input: string | number | Date): string {
  const target = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(target.getTime())) return String(input).slice(0, 10);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(target);
  const y = parts.find((p) => p.type === 'year')?.value ?? '2027';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

export function getTodayIST(offsetDays = 0, baseMs = Date.now()): string {
  return toDateStringIST(baseMs + offsetDays * 86400_000);
}

export function getMonthPrefixIST(baseMs = Date.now()): string {
  return getTodayIST(0, baseMs).slice(0, 7);
}

export function isSameDayIST(isoTimestamp: string, istDateStr: string): boolean {
  return toDateStringIST(isoTimestamp) === istDateStr;
}

export function isSameMonthIST(isoTimestamp: string, istMonthPrefix: string): boolean {
  return toDateStringIST(isoTimestamp).slice(0, 7) === istMonthPrefix;
}

export function formatTimeIST(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString('en-IN', {
    timeZone: IST_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatDateIST(dateOrIso: string): string {
  const d = new Date(dateOrIso.length === 10 ? `${dateOrIso}T00:00:00+05:30` : dateOrIso);
  if (Number.isNaN(d.getTime())) return dateOrIso;
  return d.toLocaleDateString('en-IN', {
    timeZone: IST_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    const local = digits.slice(2);
    return `+91 ${local.slice(0, 5)} ${local.slice(5)}`;
  }
  return raw.trim();
}

export function phoneLast10(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}
