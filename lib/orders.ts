// lib/orders.ts
// Order book for /admin: orders received from customers and the orders placed
// with vendors to fulfil them (one received order -> many placed orders).
// Server only; uses the service-role client. Writes only orders_received /
// orders_placed; reads vendors for the vendor picker.

import type { SupabaseClient } from '@supabase/supabase-js';
import { RFQ_BUCKET } from '@/lib/rfq';

export const RECEIVED_STATUSES = ['Received', 'In progress', 'Delivered', 'Closed', 'Cancelled'] as const;
export const PLACED_STATUSES = ['Placed', 'In progress', 'Delivered', 'Accepted', 'Rejected', 'Cancelled'] as const;
export const ORDER_FILE_TYPES = ['pdf', 'dxf', 'dwg', 'step', 'stp', 'igs', 'iges', 'xlsx', 'xls', 'csv', 'doc', 'docx', 'png', 'jpg', 'jpeg', 'zip'];

export interface OrderFile {
  name: string;
  path: string;
}

interface OrderCommon {
  id: string;
  order_no: string;
  description: string | null;
  scope_of_work: string | null;
  quantity: number | null;
  unit: string | null;
  quality_notes: string | null;
  order_value: number | null;
  order_date: string | null;
  due_date: string | null;
  drawings: OrderFile[];
  documents: OrderFile[];
  notes: string | null;
  created_at: string;
  updated_at: string;
}
export interface OrderReceived extends OrderCommon {
  company_name: string;
  status: (typeof RECEIVED_STATUSES)[number];
}
export interface OrderPlaced extends OrderCommon {
  received_id: string;
  vendor_id: string | null;
  vendor_name: string;
  status: (typeof PLACED_STATUSES)[number];
}
export interface OrderSummary extends OrderReceived {
  placed: OrderPlaced[];
  placedValue: number;
  placedQty: number;
  margin: number | null;
}
export interface OrderVendor {
  id: string;
  company_name: string;
  place: string;
}

export class OrderError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}
const fail = (status: number, msg: string): never => {
  throw new OrderError(status, msg);
};
const dbFail = (what: string, error: { message: string; code?: string } | null): never => {
  if (error?.code === '42P01' || /does not exist|schema cache/i.test(error?.message ?? ''))
    fail(503, 'The order tables are not set up yet. Run supabase/migrations/010_orders.sql in the Supabase SQL editor.');
  if (error?.code === '23505') fail(400, 'This order number is already used');
  return fail(500, `${what}: ${error?.message ?? 'unknown error'}`);
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const str = (v: unknown, max = 500) => {
  const s = typeof v === 'string' ? v.trim() : v === null || v === undefined ? '' : String(v).trim();
  return s ? s.slice(0, max) : null;
};
const num = (v: unknown, label: string) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) fail(400, `${label} must be a positive number`);
  return n;
};
const day = (v: unknown) => {
  const s = str(v, 40);
  return s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
};
const files = (v: unknown): OrderFile[] =>
  (Array.isArray(v) ? v : [])
    .map((f: any) => ({ name: str(f?.name, 200) ?? 'file', path: str(f?.path, 300) ?? '' }))
    .filter((f) => {
      if (!f.path) return false;
      if (!f.path.startsWith('orders/') || f.path.includes('..')) fail(400, 'Invalid file');
      return true;
    })
    .slice(0, 30);

function common(input: Record<string, any>) {
  const row: Record<string, unknown> = {
    description: str(input.description, 4000),
    scope_of_work: str(input.scope_of_work, 8000),
    quantity: num(input.quantity, 'Quantity'),
    unit: str(input.unit, 30),
    quality_notes: str(input.quality_notes, 4000),
    order_value: num(input.order_value, 'Order value'),
    order_date: day(input.order_date),
    due_date: day(input.due_date),
    drawings: files(input.drawings),
    documents: files(input.documents),
    notes: str(input.notes, 4000),
  };
  // Keep stored files unless the request sends the lists.
  if (!('drawings' in input)) delete row.drawings;
  if (!('documents' in input)) delete row.documents;
  return row;
}

type Kind = 'orders_received' | 'orders_placed';

async function nextNo(db: SupabaseClient, table: Kind, prefix: 'OR' | 'OP') {
  const head = `${prefix}-${new Date().getFullYear()}-`;
  const { data, error } = await db.from(table).select('order_no').like('order_no', `${head}%`);
  if (error) dbFail('number order', error);
  const max = (data ?? []).reduce((m, r: any) => Math.max(m, Number(String(r.order_no).slice(head.length)) || 0), 0);
  return `${head}${String(max + 1).padStart(4, '0')}`;
}

async function orderNo(db: SupabaseClient, table: Kind, prefix: 'OR' | 'OP', input: Record<string, any>) {
  const given = str(input.order_no, 40);
  if (given) return given;
  if (input.id) {
    const { data } = await db.from(table).select('order_no').eq('id', input.id).maybeSingle();
    if (data?.order_no) return data.order_no as string;
  }
  return nextNo(db, table, prefix);
}

async function write(db: SupabaseClient, table: Kind, id: unknown, row: Record<string, unknown>) {
  if (id !== undefined && id !== null && id !== '') {
    if (typeof id !== 'string' || !UUID_RE.test(id)) fail(404, 'Order not found');
    const { data, error } = await db.from(table).update(row).eq('id', id as string).select().maybeSingle();
    if (error) dbFail('update order', error);
    if (!data) fail(404, 'Order not found');
    return data;
  }
  const { data, error } = await db.from(table).insert([row]).select().single();
  if (error) dbFail('create order', error);
  return data;
}

export async function listOrders(db: SupabaseClient): Promise<{ items: OrderSummary[]; vendors: OrderVendor[] }> {
  const [rec, pl, ven] = await Promise.all([
    db.from('orders_received').select('*').order('created_at', { ascending: false }),
    db.from('orders_placed').select('*').order('created_at', { ascending: true }),
    db.from('vendors').select('id, company_name, city, state').order('company_name', { ascending: true }),
  ]);
  if (rec.error) dbFail('load orders', rec.error);
  if (pl.error) dbFail('load placed orders', pl.error);
  const placed = (pl.data ?? []) as OrderPlaced[];
  const items = ((rec.data ?? []) as OrderReceived[]).map((r) => {
    const mine = placed.filter((p) => p.received_id === r.id);
    const live = mine.filter((p) => p.status !== 'Cancelled' && p.status !== 'Rejected');
    const placedValue = live.reduce((s, p) => s + Number(p.order_value ?? 0), 0);
    const placedQty = live.reduce((s, p) => s + Number(p.quantity ?? 0), 0);
    return { ...r, placed: mine, placedValue, placedQty, margin: r.order_value == null ? null : Number(r.order_value) - placedValue };
  });
  const vendors = ((ven.data ?? []) as any[]).map((v) => ({ id: v.id, company_name: v.company_name, place: [v.city, v.state].filter(Boolean).join(', ') }));
  return { items, vendors };
}

export async function saveReceived(db: SupabaseClient, input: Record<string, any>) {
  const company_name = str(input.company_name, 200) ?? fail(400, 'Enter the customer company name');
  const status = RECEIVED_STATUSES.includes(input.status) ? input.status : 'Received';
  const order_no = await orderNo(db, 'orders_received', 'OR', input);
  return write(db, 'orders_received', input.id, { order_no, company_name, ...common(input), status });
}

export async function savePlaced(db: SupabaseClient, input: Record<string, any>) {
  const received_id = str(input.received_id, 60);
  if (!received_id || !UUID_RE.test(received_id)) fail(400, 'Choose the received order this fulfils');
  const { data: parent } = await db.from('orders_received').select('id').eq('id', received_id as string).maybeSingle();
  if (!parent) fail(400, 'Choose the received order this fulfils');

  const vendor_id = str(input.vendor_id, 60);
  let vendor_name = str(input.vendor_name, 200);
  if (vendor_id) {
    if (!UUID_RE.test(vendor_id)) fail(400, 'Vendor not found');
    const { data: v } = await db.from('vendors').select('company_name').eq('id', vendor_id).maybeSingle();
    if (!v) fail(400, 'Vendor not found');
    vendor_name = v!.company_name;
  }
  if (!vendor_name) fail(400, 'Choose a vendor or type the vendor name');
  const status = PLACED_STATUSES.includes(input.status) ? input.status : 'Placed';
  const order_no = await orderNo(db, 'orders_placed', 'OP', input);
  return write(db, 'orders_placed', input.id, { order_no, received_id, vendor_id: vendor_id ?? null, vendor_name, ...common(input), status });
}

/** Deletes the row (placed orders of a received order go with it via cascade) and its stored files. */
export async function deleteOrder(db: SupabaseClient, table: Kind, id: unknown) {
  if (typeof id !== 'string' || !UUID_RE.test(id)) fail(404, 'Order not found');
  const rows: any[] = [];
  if (table === 'orders_received') {
    const { data } = await db.from('orders_placed').select('drawings, documents').eq('received_id', id as string);
    rows.push(...(data ?? []));
  }
  const { data, error } = await db.from(table).delete().eq('id', id as string).select('drawings, documents');
  if (error) dbFail('delete order', error);
  if (!data?.length) fail(404, 'Order not found');
  rows.push(...(data ?? []));
  const paths = rows.flatMap((r) => [...(r.drawings ?? []), ...(r.documents ?? [])].map((f: OrderFile) => f.path)).filter(Boolean);
  if (paths.length) {
    const { error: rmError } = await db.storage.from(RFQ_BUCKET).remove(paths);
    if (rmError) console.warn('Deleted order but failed to remove files:', rmError);
  }
}

export async function uploadUrl(db: SupabaseClient, filename: unknown) {
  const name = str(filename, 200) ?? fail(400, 'Missing file name');
  const ext = (name.split('.').pop() ?? '').toLowerCase();
  if (!ORDER_FILE_TYPES.includes(ext)) fail(400, `File type .${ext} is not allowed`);
  const path = `orders/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { data, error } = await db.storage.from(RFQ_BUCKET).createSignedUploadUrl(path);
  if (error || !data) fail(500, `Could not prepare upload: ${error?.message}`);
  return { path, url: data!.signedUrl };
}

export async function fileUrl(db: SupabaseClient, path: unknown) {
  if (typeof path !== 'string' || !path.startsWith('orders/') || path.includes('..')) fail(400, 'Invalid file');
  const { data, error } = await db.storage.from(RFQ_BUCKET).createSignedUrl(path as string, 600);
  if (error || !data) fail(500, `Could not open file: ${error?.message}`);
  return { url: data!.signedUrl };
}
