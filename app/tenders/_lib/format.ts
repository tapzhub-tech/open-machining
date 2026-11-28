// Formatting helpers (INR, IST dates, countdowns). Safe on server and client.

export function formatINR(v?: number | null, empty = '—') {
  if (v === null || v === undefined || Number.isNaN(v)) return empty;
  if (v === 0) return '₹0';
  const abs = Math.abs(v);
  if (abs >= 1_00_00_000) return `₹${(v / 1_00_00_000).toFixed(2).replace(/\.?0+$/, '')} Cr`;
  if (abs >= 1_00_000) return `₹${(v / 1_00_000).toFixed(2).replace(/\.?0+$/, '')} L`;
  return `₹${Math.round(v).toLocaleString('en-IN')}`;
}

const IST: Intl.DateTimeFormatOptions = { timeZone: 'Asia/Kolkata' };

export function formatDate(iso?: string | null, empty = 'Not stated') {
  if (!iso) return empty;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return empty;
  return d.toLocaleDateString('en-IN', { ...IST, day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(iso?: string | null, empty = 'Not stated') {
  if (!iso) return empty;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return empty;
  return `${d.toLocaleString('en-IN', { ...IST, day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true })} IST`;
}

/** Whole days until the timestamp; NaN when missing. Negative when past. */
export function daysLeft(iso?: string | null, now = Date.now()) {
  if (!iso) return NaN;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return NaN;
  return Math.ceil((t - now) / 86_400_000);
}

export function countdown(iso?: string | null): { text: string; tone: 'none' | 'past' | 'urgent' | 'soon' | 'ok' } {
  const d = daysLeft(iso);
  if (Number.isNaN(d)) return { text: 'No closing date', tone: 'none' };
  if (d < 0) return { text: 'Closed', tone: 'past' };
  if (d === 0) return { text: 'Closes today', tone: 'urgent' };
  if (d <= 3) return { text: `Closes in ${d} day${d === 1 ? '' : 's'}`, tone: 'urgent' };
  if (d <= 7) return { text: `Closes in ${d} days`, tone: 'soon' };
  return { text: `Closes in ${d} days`, tone: 'ok' };
}

export function isPast(iso?: string | null, now = Date.now()) {
  return !!iso && new Date(iso).getTime() < now;
}

export const notStated = 'Not stated — check the official document';

export function yesNo(v?: boolean | null) {
  return v === true ? 'Yes' : v === false ? 'No' : 'Not stated';
}

export function waShareUrl(text: string, number?: string | null) {
  const n = (number ?? '').replace(/\D/g, '');
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
}

export function csvEscape(v: unknown) {
  let s = v === null || v === undefined ? '' : Array.isArray(v) ? v.join('; ') : String(v);
  // Neutralise spreadsheet formulas (CSV injection).
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: Record<string, unknown>[], header?: string[]) {
  const cols = header ?? Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
  return [cols.join(','), ...rows.map((r) => cols.map((c) => csvEscape(r[c])).join(','))].join('\n');
}

export function downloadText(filename: string, text: string, type = 'text/csv') {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
