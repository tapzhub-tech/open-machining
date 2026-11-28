'use client';

import { useState } from 'react';
import { Plus, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import type { Tender, TenderDocument, TenderItem } from '../_lib/types';
import {
  BID_SYSTEMS, BIDDER_TYPES, CATEGORIES, CERTIFICATIONS, DRAWINGS, INDUSTRIES, MATERIALS, MII_OPTIONS, PORTALS, PROCESSES,
  PROCUREMENT_TYPES, REGISTRATIONS, SECTORS, STATES, autoMaterials, autoProcesses, processLabel, labelOf,
} from '../_lib/taxonomy';
import { formatDateTime, formatINR } from '../_lib/format';
import { Card, Field, OfficialPortalBanner, btn, cx, inputCls } from './bits';
import { useTm } from './tm-provider';

type Mode = 'official' | 'private';
const STEPS = ['Basics', 'Scope', 'Eligibility & money', 'Documents & dates', 'Review'];

const toLocal = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  const ist = new Date(d.getTime() + 5.5 * 3600_000);
  return ist.toISOString().slice(0, 16);
};
const fromLocal = (v: string) => (v ? new Date(`${v}:00+05:30`).toISOString() : null);

function Multi({ opts, value, onChange }: { opts: { value: string; label: string }[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {opts.map((o) => {
        const on = value.includes(o.value);
        return (
          <button key={o.value} type="button" onClick={() => onChange(on ? value.filter((x) => x !== o.value) : [...value, o.value])} className={cx('rounded-full border px-2.5 py-1 text-xs font-medium', on ? 'border-blue-700 bg-blue-700 text-white' : 'border-slate-300 bg-white text-slate-700')}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function Tri({ value, onChange }: { value: boolean | null | undefined; onChange: (v: boolean | null) => void }) {
  return (
    <select value={value === true ? 'yes' : value === false ? 'no' : ''} onChange={(e) => onChange(e.target.value === 'yes' ? true : e.target.value === 'no' ? false : null)} className={inputCls}>
      <option value="">Not stated</option>
      <option value="yes">Yes</option>
      <option value="no">No</option>
    </select>
  );
}

export interface TenderFormResult {
  tender: Partial<Tender>;
  mask?: string;
  internal_ref?: string;
  target_price?: number | null;
  declaration: boolean;
  draft?: boolean;
}

export function TenderForm({ mode, initial, submitLabel, onSubmit, editing = false }: { mode: Mode; initial?: Partial<Tender>; submitLabel: string; onSubmit: (r: TenderFormResult) => Promise<void>; editing?: boolean }) {
  const tm = useTm();
  const [step, setStep] = useState(0);
  const [t, setT] = useState<Partial<Tender>>(() => ({
    source_portal: mode === 'private' ? 'private' : 'cppp',
    sector: mode === 'private' ? 'Private' : tm.role === 'govt_buyer' ? 'Government' : 'Government',
    organisation: mode === 'official' ? tm.profile?.org_name ?? '' : undefined,
    procurement_category: 'goods',
    procurement_type: mode === 'private' ? 'rfq' : 'open',
    items: [],
    documents: [],
    process_tags: [],
    materials: [],
    required_certifications: [],
    required_registrations: [],
    visibility: 'public',
    ...initial,
  }));
  const [mask, setMask] = useState('');
  const [internalRef, setInternalRef] = useState('');
  const [target, setTarget] = useState('');
  const [declaration, setDeclaration] = useState(editing);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof Tender, v: any) => setT((x) => ({ ...x, [k]: v }));
  const items = (t.items ?? []) as TenderItem[];
  const docs = (t.documents ?? []) as TenderDocument[];
  const suggestedProc = autoProcesses([t.title, t.description, ...items.map((i) => i.description)].join(' '));
  const suggestedMat = autoMaterials([t.title, t.description, ...items.map((i) => `${i.description} ${i.material ?? ''}`)].join(' '));

  async function upload(file: File) {
    try {
      const { path, url } = await tm.call<{ path: string; url: string; token: string }>('uploadUrl', { filename: file.name });
      const res = await fetch(url, { method: 'PUT', body: file, headers: { 'Content-Type': file.type || 'application/octet-stream' } });
      if (!res.ok) throw new Error(`Upload failed (${res.status})`);
      set('documents', [...docs, { kind: 'drawing', title: file.name, storage_path: path, access: t.visibility === 'invite_only' ? 'invited' : 'bidders' }]);
      toast.success('File uploaded (private — vendors download via a logged, time-limited link)');
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  async function submit(draft = false) {
    setBusy(true);
    try {
      await onSubmit({ tender: t, mask: mask || undefined, internal_ref: internalRef || undefined, target_price: target ? Number(target) : null, declaration, draft });
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }

  const numIn = (k: keyof Tender, label: string, hint?: string, lakh = false) => (
    <Field label={label} hint={hint}>
      <input
        type="number"
        min={0}
        value={t[k] === null || t[k] === undefined ? '' : lakh ? Number(t[k]) / 1e5 : (t[k] as any)}
        onChange={(e) => set(k, e.target.value === '' ? null : lakh ? Number(e.target.value) * 1e5 : Number(e.target.value))}
        className={inputCls}
      />
    </Field>
  );

  return (
    <div className="space-y-5">
      <ol className="flex flex-wrap gap-1">
        {STEPS.map((s, i) => (
          <li key={s}>
            <button type="button" onClick={() => setStep(i)} className={cx('rounded-full px-3 py-1 text-sm font-medium', i === step ? 'bg-blue-700 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:ring-slate-300')}>
              {i + 1}. {s}
            </button>
          </li>
        ))}
      </ol>

      {step === 0 && (
        <Card title="Basics">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {mode === 'official' && (
              <>
                <Field label="Official portal" required>
                  <select value={t.source_portal ?? ''} onChange={(e) => set('source_portal', e.target.value)} disabled={editing} className={inputCls}>
                    {PORTALS.filter((p) => p.value !== 'private').map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                  </select>
                </Field>
                <Field label="Portal name" hint="e.g. Defence eProcurement, Maharashtra eTenders"><input value={t.source_portal_name ?? ''} onChange={(e) => set('source_portal_name', e.target.value)} className={inputCls} /></Field>
                <Field label="Official tender ID" required hint="As shown on the portal, e.g. 2026_DoD_412378_1"><input value={t.portal_tender_id ?? ''} onChange={(e) => set('portal_tender_id', e.target.value)} disabled={editing} className={inputCls} /></Field>
                <Field label="Tender reference no."><input value={t.reference_no ?? ''} onChange={(e) => set('reference_no', e.target.value)} className={inputCls} /></Field>
                <div className="sm:col-span-2">
                  <Field label="Link to the official tender" required><input type="url" value={t.source_url ?? ''} onChange={(e) => set('source_url', e.target.value)} placeholder="https://" className={inputCls} /></Field>
                </div>
              </>
            )}
            <div className="sm:col-span-2">
              <Field label="Title" required><input value={t.title ?? ''} onChange={(e) => set('title', e.target.value)} placeholder={mode === 'private' ? 'e.g. CNC machined SS316 manifold blocks — 200 nos' : 'Title as on the tender notice'} className={inputCls} /></Field>
            </div>
            {mode === 'official' ? (
              <>
                <Field label="Organisation" required><input value={t.organisation ?? ''} onChange={(e) => set('organisation', e.target.value)} className={inputCls} /></Field>
                <Field label="Department / unit"><input value={t.department ?? ''} onChange={(e) => set('department', e.target.value)} className={inputCls} /></Field>
                <Field label="Ministry"><input value={t.ministry ?? ''} onChange={(e) => set('ministry', e.target.value)} className={inputCls} /></Field>
                <Field label="Sector">
                  <select value={t.sector ?? 'Government'} onChange={(e) => set('sector', e.target.value)} className={inputCls}>
                    {SECTORS.filter((s) => s.value !== 'Private').map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                  </select>
                </Field>
              </>
            ) : (
              !editing && (
                <>
                  <Field label="Show buyer as" hint={`Leave empty to show “${tm.profile?.org_name ?? 'your company'}”`}>
                    <input value={mask} onChange={(e) => setMask(e.target.value)} placeholder="e.g. Tier-1 auto supplier, Pune" className={inputCls} />
                  </Field>
                  <Field label="Internal reference (private)"><input value={internalRef} onChange={(e) => setInternalRef(e.target.value)} placeholder="PR / indent no." className={inputCls} /></Field>
                </>
              )
            )}
            <Field label="Category" required>
              <select value={t.procurement_category ?? ''} onChange={(e) => set('procurement_category', e.target.value)} className={inputCls}>
                {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </Field>
            <Field label="Procurement type">
              <select value={t.procurement_type ?? ''} onChange={(e) => set('procurement_type', e.target.value)} className={inputCls}>
                {PROCUREMENT_TYPES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </Field>
            <Field label={mode === 'private' ? 'Delivery state' : 'State'} required={mode === 'private'}>
              <select value={t.state ?? ''} onChange={(e) => set('state', e.target.value || null)} className={inputCls}>
                <option value="">Choose…</option>
                {STATES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </Field>
            <Field label="City"><input value={t.city ?? ''} onChange={(e) => set('city', e.target.value)} className={inputCls} /></Field>
            {['works', 'services', 'amc'].includes(t.procurement_category ?? '') && (
              <>
                <Field label="Work site state">
                  <select value={t.site_state ?? ''} onChange={(e) => set('site_state', e.target.value || null)} className={inputCls}>
                    <option value="">Same as above</option>
                    {STATES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                  </select>
                </Field>
                <Field label="Site location"><input value={t.site_location ?? ''} onChange={(e) => set('site_location', e.target.value)} className={inputCls} /></Field>
              </>
            )}
            <Field label="Industry">
              <select value={t.industry ?? ''} onChange={(e) => set('industry', e.target.value || null)} className={inputCls}>
                <option value="">—</option>
                {INDUSTRIES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </Field>
            {mode === 'private' && !editing && (
              <Field label="Who can see this RFQ">
                <select value={t.visibility} onChange={(e) => set('visibility', e.target.value)} className={inputCls}>
                  <option value="public">Public — listed in search, matched vendors notified</option>
                  <option value="invite_only">Invite only — never listed; only vendors you invite</option>
                </select>
              </Field>
            )}
          </div>
        </Card>
      )}

      {step === 1 && (
        <Card title="Scope">
          <div className="space-y-4">
            <Field label="Description"><textarea rows={4} value={t.description ?? ''} onChange={(e) => set('description', e.target.value)} className={inputCls} /></Field>
            <Field label="Line items" required={mode === 'private'}>
              <div className="space-y-2">
                {items.map((it, i) => (
                  <div key={i} className="grid grid-cols-12 gap-2">
                    <input placeholder="Description" value={it.description} onChange={(e) => set('items', items.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} className={cx(inputCls, 'col-span-12 sm:col-span-4')} />
                    <input placeholder="Part / drawing no." value={it.drawing_no ?? ''} onChange={(e) => set('items', items.map((x, j) => (j === i ? { ...x, drawing_no: e.target.value } : x)))} className={cx(inputCls, 'col-span-6 sm:col-span-3')} />
                    <input placeholder="Material" value={it.material ?? ''} onChange={(e) => set('items', items.map((x, j) => (j === i ? { ...x, material: e.target.value } : x)))} className={cx(inputCls, 'col-span-6 sm:col-span-2')} />
                    <input type="number" placeholder="Qty" value={it.qty ?? ''} onChange={(e) => set('items', items.map((x, j) => (j === i ? { ...x, qty: e.target.value ? Number(e.target.value) : null } : x)))} className={cx(inputCls, 'col-span-4 sm:col-span-1')} />
                    <input placeholder="Unit" value={it.unit ?? ''} onChange={(e) => set('items', items.map((x, j) => (j === i ? { ...x, unit: e.target.value } : x)))} className={cx(inputCls, 'col-span-4 sm:col-span-1')} />
                    <button type="button" onClick={() => set('items', items.filter((_, j) => j !== i))} className={cx(btn.ghost, 'col-span-4 sm:col-span-1')} aria-label="Remove line"><Trash2 className="h-4 w-4" /></button>
                  </div>
                ))}
                <button type="button" onClick={() => set('items', [...items, { description: '', unit: 'nos' }])} className={btn.ghost}><Plus className="h-4 w-4" /> Add line</button>
              </div>
            </Field>
            <Field label="Quantity summary"><input value={t.quantity_summary ?? ''} onChange={(e) => set('quantity_summary', e.target.value)} placeholder="e.g. 1,200 nos in 3 lots" className={inputCls} /></Field>
            <Field label="Processes" hint={suggestedProc.length && !t.process_tags?.length ? `Suggested from your text: ${suggestedProc.map(processLabel).join(', ')}` : 'Used to match capable vendors. Leave empty to auto-detect.'}>
              <Multi opts={PROCESSES} value={t.process_tags ?? []} onChange={(v) => set('process_tags', v)} />
            </Field>
            <Field label="Materials" hint={suggestedMat.length && !t.materials?.length ? `Suggested: ${suggestedMat.join(', ').replace(/_/g, ' ')}` : undefined}>
              <Multi opts={MATERIALS} value={t.materials ?? []} onChange={(v) => set('materials', v)} />
            </Field>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {numIn('delivery_period_days', 'Delivery / completion (days)')}
              <Field label="Drawings">
                <select value={t.drawings_availability ?? ''} onChange={(e) => set('drawings_availability', e.target.value || null)} className={inputCls}>
                  <option value="">Not stated</option>
                  {DRAWINGS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
                </select>
              </Field>
              <Field label="Who may bid">
                <select value={t.bidder_type ?? ''} onChange={(e) => set('bidder_type', e.target.value || null)} className={inputCls}>
                  <option value="">Not stated</option>
                  {BIDDER_TYPES.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
                </select>
              </Field>
            </div>
          </div>
        </Card>
      )}

      {step === 2 && (
        <Card title="Eligibility & money">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {numIn('value', 'Estimated value (₹ lakh)', mode === 'private' ? 'Shown publicly; leave empty to hide' : undefined, true)}
            {mode === 'private' && !editing && (
              <Field label="Target price (₹, private)" hint="Never shown to vendors"><input type="number" value={target} onChange={(e) => setTarget(e.target.value)} className={inputCls} /></Field>
            )}
            {mode === 'official' && (
              <>
                {numIn('emd_amount', 'EMD (₹)')}
                <Field label="EMD exempt for MSEs"><Tri value={t.emd_exempt_mse} onChange={(v) => set('emd_exempt_mse', v)} /></Field>
                {numIn('tender_fee', 'Tender fee (₹)')}
                <Field label="Tender fee waived for MSEs"><Tri value={t.tender_fee_exempt_mse} onChange={(v) => set('tender_fee_exempt_mse', v)} /></Field>
                {numIn('pbg_pct', 'Performance security (%)')}
                <Field label="Bid system">
                  <select value={t.bid_system ?? ''} onChange={(e) => set('bid_system', e.target.value || null)} className={inputCls}>
                    <option value="">Not stated</option>
                    {BID_SYSTEMS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
                  </select>
                </Field>
                <Field label="Reverse auction"><Tri value={t.reverse_auction} onChange={(v) => set('reverse_auction', v)} /></Field>
                <Field label="Make in India (PPP-MII)">
                  <select value={t.ppp_mii ?? ''} onChange={(e) => set('ppp_mii', e.target.value || null)} className={inputCls}>
                    <option value="">Not stated</option>
                    {MII_OPTIONS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
                  </select>
                </Field>
                <Field label="MSE turnover/experience relaxation"><Tri value={t.mse_relaxation} onChange={(v) => set('mse_relaxation', v)} /></Field>
                <Field label="Startup relaxation"><Tri value={t.startup_relaxation} onChange={(v) => set('startup_relaxation', v)} /></Field>
                <Field label="MSE purchase preference"><Tri value={t.mse_purchase_preference} onChange={(v) => set('mse_purchase_preference', v)} /></Field>
              </>
            )}
            <Field label="JV / consortium allowed"><Tri value={t.jv_allowed} onChange={(v) => set('jv_allowed', v)} /></Field>
            {numIn('elig_min_avg_turnover', 'Min. average turnover (₹ lakh)', undefined, true)}
            {numIn('elig_min_experience_years', 'Min. experience (years)')}
            {['works', 'services', 'amc'].includes(t.procurement_category ?? '') && (
              <>
                {numIn('elig_similar_work_min_value', 'Largest similar work (₹ lakh)', undefined, true)}
                <Field label="Contractor class required"><input value={t.contractor_class_required ?? ''} onChange={(e) => set('contractor_class_required', e.target.value)} className={inputCls} /></Field>
              </>
            )}
            <div className="sm:col-span-3">
              <Field label="Similar work criterion (as written)"><textarea rows={2} value={t.elig_similar_work ?? ''} onChange={(e) => set('elig_similar_work', e.target.value)} className={inputCls} /></Field>
            </div>
            <div className="sm:col-span-3">
              <Field label="Required certifications"><Multi opts={CERTIFICATIONS} value={t.required_certifications ?? []} onChange={(v) => set('required_certifications', v)} /></Field>
            </div>
            <div className="sm:col-span-3">
              <Field label="Required vendor registrations"><Multi opts={REGISTRATIONS} value={t.required_registrations ?? []} onChange={(v) => set('required_registrations', v)} /></Field>
            </div>
          </div>
        </Card>
      )}

      {step === 3 && (
        <Card title="Documents & dates (IST)">
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {mode === 'official' && (
                <Field label="Published on"><input type="datetime-local" value={toLocal(t.published_at)} onChange={(e) => set('published_at', fromLocal(e.target.value))} className={inputCls} /></Field>
              )}
              <Field label="Pre-bid meeting"><input type="datetime-local" value={toLocal(t.prebid_at)} onChange={(e) => set('prebid_at', fromLocal(e.target.value))} className={inputCls} /></Field>
              <Field label={mode === 'private' ? 'Quotes due by' : 'Bid submission closes'} required><input type="datetime-local" value={toLocal(t.bid_end_at)} onChange={(e) => set('bid_end_at', fromLocal(e.target.value))} className={inputCls} /></Field>
              {mode === 'official' && (
                <Field label="Bid opening"><input type="datetime-local" value={toLocal(t.bid_opening_at)} onChange={(e) => set('bid_opening_at', fromLocal(e.target.value))} className={inputCls} /></Field>
              )}
            </div>
            <Field label="Documents" hint={mode === 'official' ? 'Links to the NIT / tender document on the official portal.' : 'Add links, or upload drawings (stored privately; downloads are logged).'}>
              <div className="space-y-2">
                {docs.map((d, i) => (
                  <div key={i} className="flex gap-2">
                    <input value={d.title} onChange={(e) => set('documents', docs.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} className={cx(inputCls, 'w-1/3')} />
                    {d.storage_path ? (
                      <span className="flex-1 truncate rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-500">Uploaded file (private)</span>
                    ) : (
                      <input type="url" placeholder="https://" value={d.url ?? ''} onChange={(e) => set('documents', docs.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} className={inputCls} />
                    )}
                    <button type="button" onClick={() => set('documents', docs.filter((_, j) => j !== i))} className={btn.ghost} aria-label="Remove"><Trash2 className="h-4 w-4" /></button>
                  </div>
                ))}
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => set('documents', [...docs, { kind: 'tender_document', title: 'Tender document', url: '', access: 'public' }])} className={btn.ghost}><Plus className="h-4 w-4" /> Add link</button>
                  {mode === 'private' && (
                    <label className={cx(btn.ghost, 'cursor-pointer')}>
                      <Upload className="h-4 w-4" /> Upload drawing
                      <input type="file" className="hidden" accept=".pdf,.dxf,.dwg,.step,.stp,.igs,.iges,.xlsx,.xls,.csv,.png,.jpg,.jpeg,.zip" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
                    </label>
                  )}
                </div>
              </div>
            </Field>
          </div>
        </Card>
      )}

      {step === 4 && (
        <Card title="Review — as vendors will see it">
          <div className="space-y-3 text-sm">
            {mode === 'official' && <OfficialPortalBanner t={{ ...(t as Tender), documents: docs }} />}
            <p className="text-lg font-semibold text-slate-900">{t.title || 'Untitled'}</p>
            <p className="text-slate-600">{mode === 'private' ? mask || tm.profile?.org_name : t.organisation} · {labelOf(CATEGORIES, t.procurement_category)} · {labelOf(STATES, t.state)}</p>
            <p>Value: {formatINR(t.value ?? null, 'Not disclosed')} · Closes: {formatDateTime(t.bid_end_at)}</p>
            <p>Processes: {(t.process_tags?.length ? t.process_tags : suggestedProc).map(processLabel).join(', ') || 'auto-detect'}</p>
            <p>{items.length} line item(s) · {docs.length} document(s){mode === 'private' ? ` · ${t.visibility === 'invite_only' ? 'Invite only' : 'Public'}` : ''}</p>
            {!editing && (
              <label className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-amber-900">
                <input type="checkbox" checked={declaration} onChange={(e) => setDeclaration(e.target.checked)} className="mt-0.5 h-4 w-4" />
                <span>I confirm this listing contains no classified, RESTRICTED or export-controlled information or drawings{mode === 'official' ? ', and matches the tender published on the official portal' : ''}.</span>
              </label>
            )}
            {editing && <p className="text-xs text-slate-500">Changes to dates, value, EMD, eligibility, items or documents of a live tender are published as a corrigendum, and vendors who saved it are alerted.</p>}
          </div>
        </Card>
      )}

      <div className="flex flex-wrap gap-2">
        {step > 0 && <button type="button" onClick={() => setStep(step - 1)} className={btn.secondary}>Back</button>}
        {step < STEPS.length - 1 ? (
          <button type="button" onClick={() => setStep(step + 1)} className={btn.primary}>Next</button>
        ) : (
          <>
            <button type="button" onClick={() => submit(false)} disabled={busy || !declaration} className={btn.primary}>{busy ? 'Saving…' : submitLabel}</button>
            {!editing && <button type="button" onClick={() => submit(true)} disabled={busy || !declaration} className={btn.secondary}>Save as draft</button>}
          </>
        )}
      </div>
    </div>
  );
}
