// Read-only backup of the EXISTING website's tables (everything not prefixed tm_).
// Produces a .zip with one JSON (exact rows) and one CSV (for spreadsheets) per table.
// Only SELECTs are issued; nothing is written to any table.

import { deflateRawSync } from 'zlib';
import { supabaseAdmin } from '@/lib/supabase';

// Tables created by migrations 002–005 and database_tables.sql; used if the live table list can't be read.
const KNOWN_TABLES = [
  'cam_softwares', 'cities', 'employee_roles', 'employees', 'machine_categories', 'machine_sizes', 'machine_types', 'machines',
  'programmer_counts', 'programming_manuals', 'programming_subtypes', 'rfqs', 'states', 'technical_staff_counts', 'tenders',
  'vendor_designs', 'vendor_programmings', 'vendor_staff_summary', 'vendors',
];

const PAGE = 1000;
const MAX_ROWS_PER_TABLE = 200_000;

async function liveTableNames(): Promise<string[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return [];
  try {
    const res = await fetch(`${url.replace(/\/$/, '')}/rest/v1/`, {
      headers: { apikey: key, Authorization: `Bearer ${key}`, Accept: 'application/openapi+json' },
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const spec = await res.json();
    return Object.keys(spec?.definitions ?? {});
  } catch {
    return [];
  }
}

export async function existingTableNames(): Promise<string[]> {
  const live = await liveTableNames();
  const all = new Set<string>([...live, ...(live.length ? [] : KNOWN_TABLES)]);
  return Array.from(all).filter((t) => !t.startsWith('tm_')).sort();
}

async function readTable(table: string): Promise<{ rows: any[]; truncated: boolean }> {
  const rows: any[] = [];
  let ordered = true;
  for (let from = 0; from < MAX_ROWS_PER_TABLE; from += PAGE) {
    let q: any = supabaseAdmin!.from(table).select('*').range(from, from + PAGE - 1);
    if (ordered) q = q.order('id', { ascending: true });
    let { data, error } = await q;
    if (error && ordered && from === 0) {
      // table has no `id` column: read unordered
      ordered = false;
      ({ data, error } = await supabaseAdmin!.from(table).select('*').range(from, from + PAGE - 1));
    }
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return { rows, truncated: false };
  }
  return { rows, truncated: true };
}

function toCsv(rows: any[]): string {
  const cols = Array.from(rows.reduce((s: Set<string>, r) => { Object.keys(r).forEach((k) => s.add(k)); return s; }, new Set<string>()));
  const cell = (v: unknown) => {
    if (v === null || v === undefined) return '';
    let s = typeof v === 'object' ? JSON.stringify(v) : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // stop spreadsheets running cell text as formulas
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '﻿' + [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\r\n');
}

// ── minimal zip writer (deflate) ─────────────────────────────────────────────
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf: Buffer) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function zip(files: { name: string; data: string | Buffer }[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  for (const f of files) {
    const raw = Buffer.isBuffer(f.data) ? f.data : Buffer.from(f.data, 'utf8');
    const comp = deflateRawSync(raw);
    const name = Buffer.from(f.name, 'utf8');
    const crc = crc32(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(8, 8);
    local.writeUInt16LE(dosTime, 10); local.writeUInt16LE(dosDate, 12); local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(comp.length, 18); local.writeUInt32LE(raw.length, 22); local.writeUInt16LE(name.length, 26); local.writeUInt16LE(0, 28);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10); central.writeUInt16LE(dosTime, 12); central.writeUInt16LE(dosDate, 14); central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(comp.length, 20); central.writeUInt32LE(raw.length, 24); central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, name, comp);
    centrals.push(central, name);
    offset += local.length + name.length + comp.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

export async function buildExistingTablesBackup(): Promise<{ file: Buffer; filename: string; summary: { table: string; rows: number; truncated?: boolean; error?: string }[] }> {
  if (!supabaseAdmin) throw new Error('Supabase is not configured on the server');
  const tables = await existingTableNames();
  const files: { name: string; data: string }[] = [];
  const summary: { table: string; rows: number; truncated?: boolean; error?: string }[] = [];
  for (const t of tables) {
    try {
      const { rows, truncated } = await readTable(t);
      files.push({ name: `json/${t}.json`, data: JSON.stringify(rows, null, 1) });
      files.push({ name: `csv/${t}.csv`, data: toCsv(rows) });
      summary.push({ table: t, rows: rows.length, ...(truncated ? { truncated: true } : {}) });
    } catch (e: any) {
      summary.push({ table: t, rows: 0, error: e?.message ?? String(e) });
    }
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  files.unshift({
    name: 'README.txt',
    data: [
      `Open Machining database backup — existing website tables (tm_* tables excluded)`,
      `Created: ${new Date().toISOString()}`,
      ``,
      `json/  exact rows for each table (use these to restore)`,
      `csv/   the same rows for Excel / Google Sheets (cells starting with = + - @ are prefixed with ' )`,
      ``,
      `CONTAINS PERSONAL DATA (Aadhaar, PAN, phone numbers). Store privately.`,
      `Uploaded files in Supabase Storage are not included.`,
      ``,
      ...summary.map((s) => `${s.table.padEnd(32)} ${s.error ? `ERROR: ${s.error}` : `${s.rows} rows${s.truncated ? ' (TRUNCATED)' : ''}`}`),
    ].join('\r\n'),
  });
  files.push({ name: 'manifest.json', data: JSON.stringify({ created_at: new Date().toISOString(), tables: summary }, null, 2) });
  return { file: zip(files), filename: `openmachining-backup-${stamp}.zip`, summary };
}
