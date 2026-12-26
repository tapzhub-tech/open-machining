'use client';

// Admin order book: orders received from customers and the orders placed with
// vendors to fulfil them (one received order -> many placed orders).

import { useState } from 'react';
import { ChevronDown, ChevronRight, Download, Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import type { OrderFile, OrderPlaced } from '../_lib/types';
import type { OrderSummary } from '../_lib/service-orders';
import { formatDate, formatINR } from '../_lib/format';
import { Card, Empty, Field, Pill, Stat, btn, cx, inputCls } from './bits';
import { useOp, useTm } from './tm-provider';

type Vendor = { id: string; company_name: string; place: string };
type Data = { items: OrderSummary[]; vendors: Vendor[] };
type Draft = Record<string, any>;

const RECEIVED_STATUS: Record<string, string> = { received: 'Received', in_progress: 'In progress', delivered: 'Delivered', closed: 'Closed', cancelled: 'Cancelled' };
const PLACED_STATUS: Record<string, string> = { placed: 'Placed', in_progress: 'In progress', delivered: 'Delivered', accepted: 'Accepted', rejected: 'Rejected', cancelled: 'Cancelled' };
const TONE: Record<string, 'slate' | 'blue' | 'green' | 'amber' | 'red'> = {
  received: 'blue', placed: 'blue', in_progress: 'amber', delivered: 'green', accepted: 'green', closed: 'slate', rejected: 'red', cancelled: 'red',
};
const FILE_TYPES = '.pdf,.dxf,.dwg,.step,.stp,.igs,.iges,.xlsx,.xls,.csv,.doc,.docx,.png,.jpg,.jpeg,.zip';

const qty = (q?: number | null, unit?: string | null) => (q == null ? '—' : `${q.toLocaleString('en-IN')}${unit ? ` ${unit}` : ''}`);

export function OrdersTab() {
  const tm = useTm();
  const { data, error, loading, reload } = useOp<Data>('orders', {});
  const [open, setOpen] = useState<string | null>(null);
  const [edit, setEdit] = useState<{ kind: 'received' | 'placed'; draft: Draft } | null>(null);

  if (error) {
    const missing = /tm_orders|orders_|schema cache|does not exist|migration/i.test(error);
    return <p className="rounded-md bg-amber-50 p-4 text-sm text-amber-900">{missing ? 'The order tables are not set up yet. Run Supabase migration 010_tender_orders.sql, then reload this page.' : error}</p>;
  }

  const items = data?.items ?? [];
  const active = items.filter((o) => o.status !== 'cancelled');
  const totals = active.reduce((t, o) => ({ rec: t.rec + (o.order_value ?? 0), placed: t.placed + o.placedValue }), { rec: 0, placed: 0 });

  async function remove(kind: 'received' | 'placed', id: string, no: string) {
    const msg = kind === 'received' ? `Delete order ${no} and all orders placed under it?` : `Delete placed order ${no}?`;
    if (!window.confirm(msg)) return;
    try {
      await tm.call(kind === 'received' ? 'orderDelete' : 'orderPlacedDelete', { id });
      toast.success('Deleted');
      reload();
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Orders received" value={active.length} hint={`${items.filter((o) => ['received', 'in_progress'].includes(o.status)).length} open`} />
        <Stat label="Received value" value={formatINR(totals.rec)} />
        <Stat label="Placed with vendors" value={formatINR(totals.placed)} hint={`${active.reduce((n, o) => n + o.placed.length, 0)} orders placed`} />
        <Stat label="Margin" value={formatINR(totals.rec - totals.placed)} />
      </div>

      {edit && (
        <OrderForm
          kind={edit.kind}
          initial={edit.draft}
          vendors={data?.vendors ?? []}
          parent={edit.kind === 'placed' ? items.find((o) => o.id === edit.draft.received_id) : undefined}
          onCancel={() => setEdit(null)}
          onSaved={(receivedId) => {
            setEdit(null);
            if (receivedId) setOpen(receivedId);
            reload();
          }}
        />
      )}

      <Card
        title="Orders received"
        action={!edit && <button type="button" onClick={() => setEdit({ kind: 'received', draft: { status: 'received', unit: 'pcs', drawings: [], documents: [] } })} className={btn.primary}><Plus className="h-4 w-4" /> New order received</button>}
      >
        {loading && !data ? (
          <p className="text-sm text-slate-500">Loading…</p>
        ) : !items.length ? (
          <Empty>No orders yet. Add the first order you have received from a customer.</Empty>
        ) : (
          <ul className="-mx-5 divide-y divide-slate-100">
            {items.map((o) => {
              const isOpen = open === o.id;
              return (
                <li key={o.id}>
                  <button type="button" onClick={() => setOpen(isOpen ? null : o.id)} className="flex w-full items-start gap-3 px-5 py-3 text-left hover:bg-slate-50">
                    {isOpen ? <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" /> : <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />}
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-slate-500">{o.order_no}</span>
                        <span className="font-medium text-slate-900">{o.company_name}</span>
                        <Pill tone={TONE[o.status]}>{RECEIVED_STATUS[o.status]}</Pill>
                      </span>
                      {o.description && <span className="mt-0.5 block truncate text-sm text-slate-600">{o.description}</span>}
                    </span>
                    <span className="hidden shrink-0 text-right text-sm sm:block">
                      <span className="block font-semibold text-slate-900">{formatINR(o.order_value)}</span>
                      <span className="block text-xs text-slate-500">{o.placed.length} placed · {formatINR(o.placedValue, '₹0')}</span>
                    </span>
                  </button>
                  {isOpen && (
                    <div className="space-y-4 bg-slate-50/60 px-5 pb-5 pt-1">
                      <Details o={o} />
                      <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => setEdit({ kind: 'received', draft: { ...o } })} className={btn.secondary}><Pencil className="h-4 w-4" /> Edit order</button>
                        <button type="button" onClick={() => remove('received', o.id, o.order_no)} className={cx(btn.ghost, 'text-red-700')}><Trash2 className="h-4 w-4" /> Delete</button>
                      </div>

                      <div className="rounded-lg border border-slate-200 bg-white">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5">
                          <h4 className="text-sm font-semibold text-slate-900">Orders placed with vendors</h4>
                          <button
                            type="button"
                            onClick={() => setEdit({ kind: 'placed', draft: { received_id: o.id, status: 'placed', unit: o.unit ?? 'pcs', drawings: [], documents: [] } })}
                            className={btn.secondary}
                          >
                            <Plus className="h-4 w-4" /> Place order with vendor
                          </button>
                        </div>
                        {o.quantity != null && (
                          <p className={cx('px-4 pt-2 text-xs', o.placedQty > o.quantity ? 'text-red-700' : 'text-slate-500')}>
                            Quantity placed {qty(o.placedQty, o.unit)} of {qty(o.quantity, o.unit)}{o.placedQty > o.quantity ? ' — more than the order quantity' : ''}
                            {o.margin != null && ` · Margin ${formatINR(o.margin)}`}
                          </p>
                        )}
                        {!o.placed.length ? (
                          <p className="px-4 py-4 text-sm text-slate-500">Nothing placed yet.</p>
                        ) : (
                          <ul className="divide-y divide-slate-100">
                            {o.placed.map((p) => (
                              <PlacedRow key={p.id} p={p} onEdit={() => setEdit({ kind: 'placed', draft: { ...p } })} onDelete={() => remove('placed', p.id, p.order_no)} />
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}

function Details({ o }: { o: OrderSummary | OrderPlaced }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
      <Item label="Description">{o.description}</Item>
      <Item label="Order value">{formatINR(o.order_value)}</Item>
      <Item label="Scope of work" wide>{o.scope_of_work}</Item>
      <Item label="Quantity">{qty(o.quantity, o.unit)}</Item>
      <Item label="Order date / due date">{formatDate(o.order_date, '—')} → {formatDate(o.due_date, '—')}</Item>
      <Item label="Quality / inspection" wide>{o.quality_notes}</Item>
      <Item label="Drawings"><FileLinks files={o.drawings} /></Item>
      <Item label="Other documents"><FileLinks files={o.documents} /></Item>
      {o.notes && <Item label="Notes" wide>{o.notes}</Item>}
    </dl>
  );
}

function Item({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? 'sm:col-span-2' : undefined}>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-0.5 whitespace-pre-line text-slate-800">{children || '—'}</dd>
    </div>
  );
}

function PlacedRow({ p, onEdit, onDelete }: { p: OrderPlaced; onEdit: () => void; onDelete: () => void }) {
  const [show, setShow] = useState(false);
  return (
    <li className="px-4 py-2.5 text-sm">
      <div className="flex items-start gap-3">
        <button type="button" onClick={() => setShow(!show)} className="min-w-0 flex-1 text-left">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-slate-500">{p.order_no}</span>
            <span className="font-medium text-slate-900">{p.vendor_name}</span>
            <Pill tone={TONE[p.status]}>{PLACED_STATUS[p.status]}</Pill>
          </span>
          <span className="block text-xs text-slate-500">
            {[p.description, qty(p.quantity, p.unit), p.due_date ? `due ${formatDate(p.due_date)}` : null].filter(Boolean).join(' · ')}
          </span>
        </button>
        <span className="shrink-0 font-semibold text-slate-900">{formatINR(p.order_value)}</span>
        <button type="button" onClick={onEdit} className={btn.ghost} aria-label="Edit placed order"><Pencil className="h-4 w-4" /></button>
        <button type="button" onClick={onDelete} className={cx(btn.ghost, 'text-red-700')} aria-label="Delete placed order"><Trash2 className="h-4 w-4" /></button>
      </div>
      {show && <div className="mt-3 rounded-md bg-slate-50 p-3"><Details o={p} /></div>}
    </li>
  );
}

function FileLinks({ files }: { files?: OrderFile[] }) {
  const tm = useTm();
  if (!files?.length) return null;
  async function open(f: OrderFile) {
    try {
      const { url } = await tm.call<{ url: string }>('orderFileUrl', { path: f.storage_path });
      window.open(url, '_blank', 'noopener');
    } catch (e: any) {
      toast.error(e.message);
    }
  }
  return (
    <span className="flex flex-col gap-1">
      {files.map((f) => (
        <button key={f.storage_path} type="button" onClick={() => open(f)} className="inline-flex items-center gap-1.5 text-left text-blue-700 hover:underline">
          <Download className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">{f.name}</span>
        </button>
      ))}
    </span>
  );
}

function FileField({ label, files, onChange }: { label: string; files: OrderFile[]; onChange: (f: OrderFile[]) => void }) {
  const tm = useTm();
  const [busy, setBusy] = useState(false);
  async function upload(list: FileList) {
    setBusy(true);
    const added: OrderFile[] = [];
    try {
      for (const file of Array.from(list)) {
        const { path, url } = await tm.call<{ path: string; url: string }>('uploadUrl', { filename: file.name, purpose: 'order' });
        const res = await fetch(url, { method: 'PUT', body: file, headers: { 'Content-Type': file.type || 'application/octet-stream' } });
        if (!res.ok) throw new Error(`Upload of ${file.name} failed (${res.status})`);
        added.push({ name: file.name, storage_path: path });
      }
      if (added.length) toast.success(`${added.length} file${added.length > 1 ? 's' : ''} uploaded (private)`);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      if (added.length) onChange([...files, ...added]);
      setBusy(false);
    }
  }
  return (
    <div>
      <span className="mb-1 block text-sm font-medium text-slate-800">{label}</span>
      <div className="space-y-1.5">
        {files.map((f) => (
          <div key={f.storage_path} className="flex items-center gap-2 rounded-md bg-slate-50 px-3 py-1.5 text-sm">
            <span className="flex-1 truncate">{f.name}</span>
            <button type="button" onClick={() => onChange(files.filter((x) => x.storage_path !== f.storage_path))} className="text-slate-400 hover:text-red-700" aria-label={`Remove ${f.name}`}><X className="h-4 w-4" /></button>
          </div>
        ))}
        <label className={cx(btn.secondary, 'cursor-pointer', busy && 'pointer-events-none opacity-50')}>
          <Upload className="h-4 w-4" /> {busy ? 'Uploading…' : 'Upload files'}
          <input type="file" multiple className="hidden" accept={FILE_TYPES} onChange={(e) => { if (e.target.files?.length) upload(e.target.files); e.target.value = ''; }} />
        </label>
        <p className="text-xs text-slate-500">Stored privately. Save the order to keep the files.</p>
      </div>
    </div>
  );
}

function OrderForm({ kind, initial, vendors, parent, onCancel, onSaved }: {
  kind: 'received' | 'placed';
  initial: Draft;
  vendors: Vendor[];
  parent?: OrderSummary;
  onCancel: () => void;
  onSaved: (receivedId?: string) => void;
}) {
  const tm = useTm();
  const [d, setD] = useState<Draft>(initial);
  const [busy, setBusy] = useState(false);
  const [otherVendor, setOtherVendor] = useState(kind === 'placed' && !!initial.vendor_name && !initial.vendor_id);
  const set = (k: string, v: any) => setD((x) => ({ ...x, [k]: v }));
  const text = (k: string) => ({ value: d[k] ?? '', onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => set(k, e.target.value) });

  async function save() {
    setBusy(true);
    try {
      const input = kind === 'placed' && otherVendor ? { ...d, vendor_id: null } : d;
      await tm.call(kind === 'received' ? 'orderSave' : 'orderPlacedSave', input);
      toast.success(d.id ? 'Order updated' : 'Order saved');
      onSaved(kind === 'placed' ? d.received_id : undefined);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }

  const title = kind === 'received'
    ? d.id ? `Edit order received ${d.order_no}` : 'New order received'
    : d.id ? `Edit order placed ${d.order_no}` : `Place order with a vendor${parent ? ` — for ${parent.order_no} (${parent.company_name})` : ''}`;

  return (
    <Card title={title}>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Field label={kind === 'received' ? 'Order received #' : 'Order placed #'} hint={d.id ? undefined : 'Leave blank to number it automatically'}>
          <input className={inputCls} {...text('order_no')} placeholder={kind === 'received' ? 'e.g. customer PO number' : 'auto: OP-YYYY-0001'} />
        </Field>
        {kind === 'received' ? (
          <Field label="Company name" required>
            <input className={inputCls} {...text('company_name')} placeholder="Customer company" />
          </Field>
        ) : (
          <Field label="Vendor" required hint={vendors.length ? undefined : 'No registered vendors yet. Type the name instead.'}>
            {!otherVendor && vendors.length ? (
              <select className={inputCls} value={d.vendor_id ?? ''} onChange={(e) => (e.target.value === '__other' ? setOtherVendor(true) : set('vendor_id', e.target.value || null))}>
                <option value="">Choose a vendor…</option>
                {vendors.map((v) => <option key={v.id} value={v.id}>{v.company_name}{v.place ? ` — ${v.place}` : ''}</option>)}
                <option value="__other">Other (type the name)…</option>
              </select>
            ) : (
              <div className="flex gap-2">
                <input className={inputCls} {...text('vendor_name')} placeholder="Vendor company name" />
                {vendors.length > 0 && <button type="button" onClick={() => setOtherVendor(false)} className={btn.ghost}>List</button>}
              </div>
            )}
          </Field>
        )}
        <div className="md:col-span-2">
          <Field label="Description of order">
            <input className={inputCls} {...text('description')} placeholder="e.g. Machined pump housings" />
          </Field>
        </div>
        <div className="md:col-span-2">
          <Field label="Scope of work">
            <textarea rows={4} className={inputCls} {...text('scope_of_work')} placeholder="Parts, processes, materials, finishing, testing, packing, delivery" />
          </Field>
        </div>
        <Field label={kind === 'received' ? 'Order value (₹)' : 'Order value paid to vendor (₹)'}>
          <input type="number" min={0} step="any" className={inputCls} {...text('order_value')} />
        </Field>
        <Field label="Order quantity">
          <div className="flex gap-2">
            <input type="number" min={0} step="any" className={inputCls} {...text('quantity')} />
            <input className={cx(inputCls, 'w-28')} {...text('unit')} placeholder="pcs" aria-label="Unit" />
          </div>
        </Field>
        <Field label="Order date"><input type="date" className={inputCls} {...text('order_date')} /></Field>
        <Field label="Due date"><input type="date" className={inputCls} {...text('due_date')} /></Field>
        <div className="md:col-span-2">
          <Field label="Quality / inspection requirements">
            <textarea rows={2} className={inputCls} {...text('quality_notes')} placeholder="Tolerances, inspection reports, certificates" />
          </Field>
        </div>
        <FileField label="Drawings" files={d.drawings ?? []} onChange={(f) => set('drawings', f)} />
        <FileField label="Other documents" files={d.documents ?? []} onChange={(f) => set('documents', f)} />
        <Field label="Status">
          <select className={inputCls} {...text('status')}>
            {Object.entries(kind === 'received' ? RECEIVED_STATUS : PLACED_STATUS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <Field label="Notes"><input className={inputCls} {...text('notes')} /></Field>
      </div>
      <div className="mt-5 flex gap-2">
        <button type="button" onClick={save} disabled={busy} className={btn.primary}>{busy ? 'Saving…' : 'Save order'}</button>
        <button type="button" onClick={onCancel} className={btn.secondary}>Cancel</button>
      </div>
    </Card>
  );
}
