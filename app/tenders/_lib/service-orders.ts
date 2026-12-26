// Admin order book: orders received from customers, and the orders placed with
// vendors to fulfil them (one received order -> many placed orders).
// Registered into `ops` by ./ops.ts. Admin only.

import type { OrderFile, OrderPlaced, OrderReceived } from './types';
import { type Ctx, audit, deny, num, oneOf, requireAdmin, str } from './service';

export const RECEIVED_STATUSES = ['received', 'in_progress', 'delivered', 'closed', 'cancelled'] as const;
export const PLACED_STATUSES = ['placed', 'in_progress', 'delivered', 'accepted', 'rejected', 'cancelled'] as const;

export interface OrderSummary extends OrderReceived {
  placed: OrderPlaced[];
  placedValue: number;
  placedQty: number;
  margin: number | null;
}

const day = (v: unknown) => {
  const s = str(v, 40);
  return s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
};

function files(v: unknown): OrderFile[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((f: any) => ({ name: str(f?.name, 200) ?? 'file', storage_path: str(f?.storage_path, 300) ?? '' }))
    .filter((f) => {
      if (!f.storage_path) return false;
      if (!f.storage_path.startsWith('order/')) deny(400, 'Invalid file');
      return true;
    })
    .slice(0, 30);
}

/** Next number like OR-2026-0007 for the given prefix. */
async function nextNo(ctx: Ctx, table: 'orders_received' | 'orders_placed', prefix: 'OR' | 'OP') {
  const year = new Date(ctx.now).getFullYear();
  const head = `${prefix}-${year}-`;
  const rows = await ctx.repo.list<{ order_no: string }>(table);
  const max = rows.reduce((m, r) => (r.order_no?.startsWith(head) ? Math.max(m, Number(r.order_no.slice(head.length)) || 0) : m), 0);
  return `${head}${String(max + 1).padStart(4, '0')}`;
}

async function uniqueNo(ctx: Ctx, table: 'orders_received' | 'orders_placed', no: string, id?: string) {
  const dup = await ctx.repo.list<{ id: string }>(table, { eq: { order_no: no }, limit: 2 });
  if (dup.some((d) => d.id !== id)) deny(400, `Order number ${no} is already used`);
}

function commonFields(input: Record<string, any>) {
  return {
    description: str(input.description, 4000),
    scope_of_work: str(input.scope_of_work, 8000),
    quantity: num(input.quantity),
    unit: str(input.unit, 30),
    quality_notes: str(input.quality_notes, 4000),
    order_value: num(input.order_value),
    order_date: day(input.order_date),
    due_date: day(input.due_date),
    drawings: files(input.drawings),
    documents: files(input.documents),
    notes: str(input.notes, 4000),
  };
}

export const opsOrders: Record<string, (ctx: Ctx, input: any) => Promise<unknown>> = {
  async orders(ctx) {
    requireAdmin(ctx);
    const received = await ctx.repo.list<OrderReceived>('orders_received', { order: { col: 'created_at', asc: false } });
    const placed = await ctx.repo.list<OrderPlaced>('orders_placed', { order: { col: 'created_at', asc: true } });
    const vendors = await ctx.repo.list<{ id: string; company_name: string; state?: string | null; city?: string | null }>('vendors', { order: { col: 'company_name', asc: true }, limit: 2000 });
    const items: OrderSummary[] = received.map((r) => {
      const mine = placed.filter((p) => p.received_id === r.id);
      const live = mine.filter((p) => p.status !== 'cancelled' && p.status !== 'rejected');
      const placedValue = live.reduce((s, p) => s + (p.order_value ?? 0), 0);
      const placedQty = live.reduce((s, p) => s + (p.quantity ?? 0), 0);
      return { ...r, drawings: r.drawings ?? [], documents: r.documents ?? [], placed: mine, placedValue, placedQty, margin: r.order_value == null ? null : r.order_value - placedValue };
    });
    return { items, vendors: vendors.map((v) => ({ id: v.id, company_name: v.company_name, place: [v.city, v.state].filter(Boolean).join(', ') })) };
  },

  async orderSave(ctx, input: Record<string, any>) {
    requireAdmin(ctx);
    const company_name = str(input.company_name, 200);
    if (!company_name) deny(400, 'Enter the customer company name');
    const order_no = str(input.order_no, 40) ?? (input.id ? (await ctx.repo.get<{ order_no: string }>('orders_received', input.id))?.order_no ?? null : await nextNo(ctx, 'orders_received', 'OR'));
    if (!order_no) deny(400, 'Enter the order number');
    await uniqueNo(ctx, 'orders_received', order_no, input.id);
    const row = { order_no, company_name, ...commonFields(input), status: oneOf(input.status, [...RECEIVED_STATUSES]) ?? 'received' };
    if (input.id) {
      if (!(await ctx.repo.get('orders_received', input.id))) deny(404, 'Order not found');
      const item = await ctx.repo.update<OrderReceived>('orders_received', input.id, row);
      await audit(ctx, 'order_received.update', 'order_received', input.id, { order_no });
      return { item };
    }
    const item = await ctx.repo.insert<OrderReceived>('orders_received', row);
    await audit(ctx, 'order_received.create', 'order_received', item.id, { order_no });
    return { item };
  },

  async orderDelete(ctx, { id }: { id: string }) {
    requireAdmin(ctx);
    const r = await ctx.repo.get<OrderReceived>('orders_received', id);
    if (!r) deny(404, 'Order not found');
    for (const p of await ctx.repo.list<OrderPlaced>('orders_placed', { eq: { received_id: id } })) await ctx.repo.remove('orders_placed', p.id);
    await ctx.repo.remove('orders_received', id);
    await audit(ctx, 'order_received.delete', 'order_received', id, { order_no: r.order_no });
    return { ok: true };
  },

  async orderPlacedSave(ctx, input: Record<string, any>) {
    requireAdmin(ctx);
    const received_id = str(input.received_id, 60);
    if (!received_id || !(await ctx.repo.get('orders_received', received_id))) deny(400, 'Choose the received order this fulfils');
    const vendor_id = str(input.vendor_id, 60);
    let vendor_name = str(input.vendor_name, 200);
    if (vendor_id) {
      const v = await ctx.repo.get<{ company_name: string }>('vendors', vendor_id);
      if (!v) deny(400, 'Vendor not found');
      vendor_name = v.company_name;
    }
    if (!vendor_name) deny(400, 'Choose a vendor or type the vendor name');
    const order_no = str(input.order_no, 40) ?? (input.id ? (await ctx.repo.get<{ order_no: string }>('orders_placed', input.id))?.order_no ?? null : await nextNo(ctx, 'orders_placed', 'OP'));
    if (!order_no) deny(400, 'Enter the order number');
    await uniqueNo(ctx, 'orders_placed', order_no, input.id);
    const row = { order_no, received_id, vendor_id: vendor_id ?? null, vendor_name, ...commonFields(input), status: oneOf(input.status, [...PLACED_STATUSES]) ?? 'placed' };
    if (input.id) {
      if (!(await ctx.repo.get('orders_placed', input.id))) deny(404, 'Order not found');
      const item = await ctx.repo.update<OrderPlaced>('orders_placed', input.id, row);
      await audit(ctx, 'order_placed.update', 'order_placed', input.id, { order_no, received_id });
      return { item };
    }
    const item = await ctx.repo.insert<OrderPlaced>('orders_placed', row);
    await audit(ctx, 'order_placed.create', 'order_placed', item.id, { order_no, received_id });
    return { item };
  },

  async orderPlacedDelete(ctx, { id }: { id: string }) {
    requireAdmin(ctx);
    const p = await ctx.repo.get<OrderPlaced>('orders_placed', id);
    if (!p) deny(404, 'Order not found');
    await ctx.repo.remove('orders_placed', id);
    await audit(ctx, 'order_placed.delete', 'order_placed', id, { order_no: p.order_no });
    return { ok: true };
  },

  async orderFileUrl(ctx, { path }: { path: string }) {
    requireAdmin(ctx);
    if (typeof path !== 'string' || !path.startsWith('order/')) deny(400, 'Invalid file');
    if (!ctx.storage) deny(400, 'File downloads are not available in demo mode');
    await audit(ctx, 'order.file_download', 'order', null, { path });
    return { url: await ctx.storage.downloadUrl(path) };
  },
};
