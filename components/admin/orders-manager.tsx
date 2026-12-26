'use client';

// Order book for /admin: orders received from customers and the orders placed
// with vendors to fulfil them (one received order -> many placed orders).

import { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, Download, Loader2, Pencil, Plus, RefreshCw, Trash2, Upload, X } from 'lucide-react';
import type { OrderFile, OrderPlaced, OrderSummary, OrderVendor } from '@/lib/orders';

const RECEIVED_STATUSES = ['Received', 'In progress', 'Delivered', 'Closed', 'Cancelled'];
const PLACED_STATUSES = ['Placed', 'In progress', 'Delivered', 'Accepted', 'Rejected', 'Cancelled'];
const TONE: Record<string, string> = {
  Received: 'bg-blue-50 text-blue-700 ring-blue-200',
  Placed: 'bg-blue-50 text-blue-700 ring-blue-200',
  'In progress': 'bg-amber-50 text-amber-800 ring-amber-200',
  Delivered: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  Accepted: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  Closed: 'bg-slate-100 text-slate-700 ring-slate-200',
  Rejected: 'bg-red-50 text-red-700 ring-red-200',
  Cancelled: 'bg-red-50 text-red-700 ring-red-200',
};
const FILE_TYPES = '.pdf,.dxf,.dwg,.step,.stp,.igs,.iges,.xlsx,.xls,.csv,.doc,.docx,.png,.jpg,.jpeg,.zip';

const input = 'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20';
const btnPrimary = 'inline-flex items-center justify-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60';
const btnSecondary = 'inline-flex items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60';
const btnGhost = 'inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100';

type Draft = Record<string, any>;
type Edit = { kind: 'received' | 'placed'; draft: Draft };

const inr = (v?: number | null) => (v === null || v === undefined ? '—' : `₹${Number(v).toLocaleString('en-IN')}`);
const qty = (q?: number | null, unit?: string | null) => (q === null || q === undefined ? '—' : `${Number(q).toLocaleString('en-IN')}${unit ? ` ${unit}` : ''}`);
const date = (v?: string | null) => (v ? new Date(v + 'T00:00:00').toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');

function Status({ s }: { s: string }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${TONE[s] ?? TONE.Closed}`}>{s}</span>;
}

export function OrdersManager({ password }: { password: string }) {
  const [data, setData] = useState<{ items: OrderSummary[]; vendors: OrderVendor[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [edit, setEdit] = useState<Edit | null>(null);

  const api = useCallback(
    async (body?: Record<string, unknown>) => {
      const res = await fetch('/api/admin/orders', {
        method: body ? 'POST' : 'GET',
        headers: { Authorization: `Bearer ${password}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
      return json;
    },
    [password]
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await api());
      setError(null);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    load();
  }, [load]);

  async function remove(kind: 'received' | 'placed', id: string, no: string) {
    const msg = kind === 'received' ? `Delete order ${no}, all orders placed under it, and their files?` : `Delete placed order ${no} and its files?`;
    if (!window.confirm(msg)) return;
    try {
      await api({ action: kind === 'received' ? 'deleteReceived' : 'deletePlaced', id });
      setNotice(`Deleted ${no}`);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  const items = data?.items ?? [];
  const active = items.filter((o) => o.status !== 'Cancelled');
  const recValue = active.reduce((s, o) => s + Number(o.order_value ?? 0), 0);
  const placedValue = active.reduce((s, o) => s + o.placedValue, 0);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Orders received" value={String(active.length)} hint={`${items.filter((o) => o.status === 'Received' || o.status === 'In progress').length} open`} />
        <Stat label="Received value" value={inr(recValue)} />
        <Stat label="Placed with vendors" value={inr(placedValue)} hint={`${active.reduce((n, o) => n + o.placed.length, 0)} orders placed`} />
        <Stat label="Margin" value={inr(recValue - placedValue)} />
      </div>

      {error && <p className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {notice && !error && <p className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</p>}

      {edit && (
        <OrderForm
          edit={edit}
          vendors={data?.vendors ?? []}
          parent={edit.kind === 'placed' ? items.find((o) => o.id === edit.draft.received_id) : undefined}
          api={api}
          onCancel={() => setEdit(null)}
          onSaved={async (msg, receivedId) => {
            setEdit(null);
            setNotice(msg);
            setError(null);
            if (receivedId) setOpen(receivedId);
            await load();
          }}
        />
      )}

      <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3">
          <h2 className="text-base font-semibold text-slate-900">Orders received</h2>
          <div className="flex gap-2">
            <button type="button" onClick={load} className={btnSecondary} aria-label="Reload"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /></button>
            {!edit && (
              <button type="button" onClick={() => { setNotice(null); setEdit({ kind: 'received', draft: { status: 'Received', unit: 'pcs', drawings: [], documents: [] } }); }} className={btnPrimary}>
                <Plus className="h-4 w-4" /> New order received
              </button>
            )}
          </div>
        </div>
        {loading && !data ? (
          <p className="flex items-center gap-2 px-5 py-6 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading orders…</p>
        ) : !items.length ? (
          <p className="px-5 py-10 text-center text-sm text-slate-500">{error ? 'Orders could not be loaded.' : 'No orders yet. Add the first order you have received from a customer.'}</p>
        ) : (
          <ul className="divide-y divide-slate-100">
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
                        <Status s={o.status} />
                      </span>
                      {o.description && <span className="mt-0.5 block truncate text-sm text-slate-600">{o.description}</span>}
                    </span>
                    <span className="hidden shrink-0 text-right text-sm sm:block">
                      <span className="block font-semibold text-slate-900">{inr(o.order_value)}</span>
                      <span className="block text-xs text-slate-500">{o.placed.length} placed · {inr(o.placedValue)}</span>
                    </span>
                  </button>
                  {isOpen && (
                    <div className="space-y-4 bg-slate-50 px-5 pb-5 pt-2">
                      <Details o={o} api={api} />
                      <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => { setNotice(null); setEdit({ kind: 'received', draft: { ...o } }); }} className={btnSecondary}><Pencil className="h-4 w-4" /> Edit order</button>
                        <button type="button" onClick={() => remove('received', o.id, o.order_no)} className={`${btnGhost} text-red-700`}><Trash2 className="h-4 w-4" /> Delete</button>
                      </div>
                      <div className="rounded-lg border border-slate-200 bg-white">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5">
                          <h3 className="text-sm font-semibold text-slate-900">Orders placed with vendors</h3>
                          <button
                            type="button"
                            onClick={() => { setNotice(null); setEdit({ kind: 'placed', draft: { received_id: o.id, status: 'Placed', unit: o.unit ?? 'pcs', drawings: [], documents: [] } }); }}
                            className={btnSecondary}
                          >
                            <Plus className="h-4 w-4" /> Place order with vendor
                          </button>
                        </div>
                        {o.quantity !== null && o.quantity !== undefined && (
                          <p className={`px-4 pt-2 text-xs ${o.placedQty > Number(o.quantity) ? 'text-red-700' : 'text-slate-500'}`}>
                            Quantity placed {qty(o.placedQty, o.unit)} of {qty(o.quantity, o.unit)}
                            {o.placedQty > Number(o.quantity) ? ' — more than the order quantity' : ''}
                            {o.margin !== null && ` · Margin ${inr(o.margin)}`}
                          </p>
                        )}
                        {!o.placed.length ? (
                          <p className="px-4 py-4 text-sm text-slate-500">Nothing placed yet.</p>
                        ) : (
                          <ul className="divide-y divide-slate-100">
                            {o.placed.map((p) => (
                              <PlacedRow key={p.id} p={p} api={api} onEdit={() => { setNotice(null); setEdit({ kind: 'placed', draft: { ...p } }); }} onDelete={() => remove('placed', p.id, p.order_no)} />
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
      </section>
    </div>
  );
}

type Api = (body?: Record<string, unknown>) => Promise<any>;

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-xl font-semibold text-slate-900">{value}</p>
      {hint && <p className="text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

function Details({ o, api }: { o: OrderSummary | OrderPlaced; api: Api }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
      <Item label="Description">{o.description}</Item>
      <Item label="Order value">{inr(o.order_value)}</Item>
      <Item label="Scope of work" wide>{o.scope_of_work}</Item>
      <Item label="Order quantity">{qty(o.quantity, o.unit)}</Item>
      <Item label="Order date → due date">{date(o.order_date)} → {date(o.due_date)}</Item>
      <Item label="Quality / inspection" wide>{o.quality_notes}</Item>
      <Item label="Drawings"><FileLinks files={o.drawings} api={api} /></Item>
      <Item label="Other documents"><FileLinks files={o.documents} api={api} /></Item>
      {o.notes && <Item label="Notes" wide>{o.notes}</Item>}
    </dl>
  );
}

function Item({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  const empty = children === null || children === undefined || children === '';
  return (
    <div className={wide ? 'sm:col-span-2' : undefined}>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-0.5 whitespace-pre-line text-slate-800">{empty ? '—' : children}</dd>
    </div>
  );
}

function PlacedRow({ p, api, onEdit, onDelete }: { p: OrderPlaced; api: Api; onEdit: () => void; onDelete: () => void }) {
  const [show, setShow] = useState(false);
  return (
    <li className="px-4 py-2.5 text-sm">
      <div className="flex items-start gap-3">
        <button type="button" onClick={() => setShow(!show)} className="min-w-0 flex-1 text-left">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-slate-500">{p.order_no}</span>
            <span className="font-medium text-slate-900">{p.vendor_name}</span>
            <Status s={p.status} />
          </span>
          <span className="block text-xs text-slate-500">
            {[p.description, qty(p.quantity, p.unit), p.due_date ? `due ${date(p.due_date)}` : null].filter(Boolean).join(' · ')}
          </span>
        </button>
        <span className="shrink-0 font-semibold text-slate-900">{inr(p.order_value)}</span>
        <button type="button" onClick={onEdit} className={btnGhost} aria-label={`Edit ${p.order_no}`}><Pencil className="h-4 w-4" /></button>
        <button type="button" onClick={onDelete} className={`${btnGhost} text-red-700`} aria-label={`Delete ${p.order_no}`}><Trash2 className="h-4 w-4" /></button>
      </div>
      {show && <div className="mt-3 rounded-md bg-slate-50 p-3"><Details o={p} api={api} /></div>}
    </li>
  );
}

function FileLinks({ files, api }: { files?: OrderFile[]; api: Api }) {
  const [err, setErr] = useState<string | null>(null);
  if (!files?.length) return null;
  async function open(f: OrderFile) {
    const w = window.open('', '_blank');
    try {
      const { url } = await api({ action: 'fileUrl', path: f.path });
      if (w) w.location.href = url;
      else window.location.href = url;
    } catch (e: any) {
      w?.close();
      setErr(e.message);
    }
  }
  return (
    <span className="flex flex-col gap-1">
      {files.map((f) => (
        <button key={f.path} type="button" onClick={() => open(f)} className="inline-flex items-center gap-1.5 text-left text-blue-700 hover:underline">
          <Download className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">{f.name}</span>
        </button>
      ))}
      {err && <span className="text-xs text-red-700">{err}</span>}
    </span>
  );
}

function FileField({ label, files, onChange, api }: { label: string; files: OrderFile[]; onChange: (f: OrderFile[]) => void; api: Api }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function upload(list: FileList) {
    setBusy(true);
    setErr(null);
    const added: OrderFile[] = [];
    try {
      for (const file of Array.from(list)) {
        if (file.size > 50 * 1024 * 1024) throw new Error(`${file.name} is over 50 MB`);
        const { path, url } = await api({ action: 'uploadUrl', filename: file.name });
        const res = await fetch(url, { method: 'PUT', body: file, headers: { 'Content-Type': file.type || 'application/octet-stream' } });
        if (!res.ok) throw new Error(`Upload of ${file.name} failed (${res.status})`);
        added.push({ name: file.name, path });
      }
    } catch (e: any) {
      setErr(e.message);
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
          <div key={f.path} className="flex items-center gap-2 rounded-md bg-slate-50 px-3 py-1.5 text-sm">
            <span className="flex-1 truncate">{f.name}</span>
            <button type="button" onClick={() => onChange(files.filter((x) => x.path !== f.path))} className="text-slate-400 hover:text-red-700" aria-label={`Remove ${f.name}`}><X className="h-4 w-4" /></button>
          </div>
        ))}
        <label className={`${btnSecondary} cursor-pointer ${busy ? 'pointer-events-none opacity-60' : ''}`}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} {busy ? 'Uploading…' : 'Upload files'}
          <input type="file" multiple className="hidden" accept={FILE_TYPES} onChange={(e) => { if (e.target.files?.length) upload(e.target.files); e.target.value = ''; }} />
        </label>
        {err && <p className="text-xs text-red-700">{err}</p>}
        <p className="text-xs text-slate-500">Stored privately, up to 50 MB each. Save the order to keep the files.</p>
      </div>
    </div>
  );
}

function Field({ label, hint, required, children, wide }: { label: string; hint?: string; required?: boolean; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? 'md:col-span-2' : undefined}>
      <span className="mb-1 block text-sm font-medium text-slate-800">{label}{required && <span className="text-red-600"> *</span>}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </div>
  );
}

function OrderForm({ edit, vendors, parent, api, onCancel, onSaved }: {
  edit: Edit;
  vendors: OrderVendor[];
  parent?: OrderSummary;
  api: Api;
  onCancel: () => void;
  onSaved: (msg: string, receivedId?: string) => void;
}) {
  const { kind } = edit;
  const [d, setD] = useState<Draft>(edit.draft);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [otherVendor, setOtherVendor] = useState(kind === 'placed' && !!edit.draft.vendor_name && !edit.draft.vendor_id);
  const set = (k: string, v: any) => setD((x) => ({ ...x, [k]: v }));
  const bind = (k: string) => ({ value: d[k] ?? '', onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => set(k, e.target.value) });

  async function save() {
    setBusy(true);
    setErr(null);
    try {
      const order = kind === 'placed' && otherVendor ? { ...d, vendor_id: null } : d;
      const { item } = await api({ action: kind === 'received' ? 'saveReceived' : 'savePlaced', order });
      onSaved(`${d.id ? 'Updated' : 'Saved'} order ${item.order_no}`, kind === 'placed' ? d.received_id : item.id);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  const title = kind === 'received'
    ? d.id ? `Edit order received ${d.order_no}` : 'New order received'
    : d.id ? `Edit order placed ${d.order_no}` : `Place order with a vendor${parent ? ` — for ${parent.order_no} (${parent.company_name})` : ''}`;

  return (
    <section className="rounded-xl border border-blue-200 bg-white shadow-sm">
      <h2 className="border-b border-slate-200 px-5 py-3 text-base font-semibold text-slate-900">{title}</h2>
      <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2">
        <Field label={kind === 'received' ? 'Order received #' : 'Order placed #'} hint={d.id ? undefined : `Leave blank to number it automatically (${kind === 'received' ? 'OR' : 'OP'}-${new Date().getFullYear()}-0001)`}>
          <input className={input} {...bind('order_no')} placeholder={kind === 'received' ? 'e.g. customer PO number' : ''} />
        </Field>
        {kind === 'received' ? (
          <Field label="Company name" required>
            <input className={input} {...bind('company_name')} placeholder="Customer company" />
          </Field>
        ) : (
          <Field label="Vendor" required hint={vendors.length ? undefined : 'No vendors registered yet. Type the name instead.'}>
            {!otherVendor && vendors.length ? (
              <select className={input} value={d.vendor_id ?? ''} onChange={(e) => (e.target.value === '__other' ? setOtherVendor(true) : set('vendor_id', e.target.value || null))}>
                <option value="">Choose a vendor…</option>
                {vendors.map((v) => <option key={v.id} value={v.id}>{v.company_name}{v.place ? ` — ${v.place}` : ''}</option>)}
                <option value="__other">Other (type the name)…</option>
              </select>
            ) : (
              <div className="flex gap-2">
                <input className={input} {...bind('vendor_name')} placeholder="Vendor company name" />
                {vendors.length > 0 && <button type="button" onClick={() => setOtherVendor(false)} className={btnGhost}>List</button>}
              </div>
            )}
          </Field>
        )}
        <Field label="Description of order" wide>
          <input className={input} {...bind('description')} placeholder="e.g. Machined pump housings" />
        </Field>
        <Field label="Scope of work" wide>
          <textarea rows={4} className={input} {...bind('scope_of_work')} placeholder="Parts, processes, materials, finishing, testing, packing, delivery" />
        </Field>
        <Field label={kind === 'received' ? 'Order value (₹)' : 'Order value paid to vendor (₹)'}>
          <input type="number" min={0} step="any" className={input} {...bind('order_value')} />
        </Field>
        <Field label="Order quantity">
          <div className="flex gap-2">
            <input type="number" min={0} step="any" className={input} {...bind('quantity')} aria-label="Quantity" />
            <input className={`${input} w-28`} {...bind('unit')} placeholder="pcs" aria-label="Unit" />
          </div>
        </Field>
        <Field label="Order date"><input type="date" className={input} {...bind('order_date')} /></Field>
        <Field label="Due date"><input type="date" className={input} {...bind('due_date')} /></Field>
        <Field label="Quality / inspection requirements" wide>
          <textarea rows={2} className={input} {...bind('quality_notes')} placeholder="Tolerances, inspection reports, certificates" />
        </Field>
        <FileField label="Drawings" files={d.drawings ?? []} onChange={(f) => set('drawings', f)} api={api} />
        <FileField label="Other documents" files={d.documents ?? []} onChange={(f) => set('documents', f)} api={api} />
        <Field label="Status">
          <select className={input} {...bind('status')}>
            {(kind === 'received' ? RECEIVED_STATUSES : PLACED_STATUSES).map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Notes"><input className={input} {...bind('notes')} /></Field>
      </div>
      {err && <p className="mx-5 mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
      <div className="flex gap-2 border-t border-slate-200 px-5 py-3">
        <button type="button" onClick={save} disabled={busy} className={btnPrimary}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}{busy ? 'Saving…' : 'Save order'}</button>
        <button type="button" onClick={onCancel} className={btnSecondary}>Cancel</button>
      </div>
    </section>
  );
}
