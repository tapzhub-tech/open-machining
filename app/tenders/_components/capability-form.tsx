'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { Capability, Certification } from '../_lib/types';
import { completeness } from '../_lib/match';
import {
  CATEGORIES, CERTIFICATIONS, MATERIALS, MSME_CATEGORIES, PROCESSES, PROCESS_FAMILIES, REGISTRATIONS, STATES, TEAMING_ROLES,
} from '../_lib/taxonomy';
import { Card, Field, btn, cx, inputCls } from './bits';
import { useTm } from './tm-provider';

type Form = Record<string, any>;

function ChipSelect({ opts, value, onChange }: { opts: { value: string; label: string }[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {opts.map((o) => {
        const on = value.includes(o.value);
        return (
          <button key={o.value} type="button" onClick={() => onChange(on ? value.filter((x) => x !== o.value) : [...value, o.value])} className={cx('rounded-full border px-2.5 py-1 text-xs font-medium', on ? 'border-blue-700 bg-blue-700 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400')}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

const lakh = (v: any) => (v === null || v === undefined || v === '' ? '' : String(Number(v) / 1e5));
const fromLakh = (v: string) => (v === '' ? null : Number(v) * 1e5);

export function CapabilityForm() {
  const tm = useTm();
  const kind = tm.role === 'contractor' ? 'contractor' : 'manufacturer';
  const [f, setF] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const c = tm.capability;
    setF(
      c
        ? { ...c }
        : {
            kind, processes: [], materials: [], state: '', city: '', msme_category: 'unknown', min_order_value: null, max_order_value: null,
            states_served: [], pan_india: false, certifications: [], registrations: [], teaming_roles: [], tender_categories: [], exclude_keywords: [],
            owner_category: [], machines: [], contractor_classes: [], whatsapp_number: tm.profile?.whatsapp_number ?? '', whatsapp_opt_in: !!tm.profile?.whatsapp_opt_in,
            allow_buyer_contact: false, public_listing: true, display_name: tm.profile?.org_name ?? '',
          }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tm.capability?.id, tm.capability?.updated_at]);

  if (!f) return <p className="text-slate-500">Loading…</p>;
  const set = (k: string, v: any) => setF((x) => ({ ...x!, [k]: v }));
  const comp = completeness(f as Capability);

  async function save() {
    setBusy(true);
    try {
      await tm.call('saveCapability', { ...f, exclude_keywords: typeof f!.exclude_keywords === 'string' ? f!.exclude_keywords.split(',') : f!.exclude_keywords });
      await tm.refresh();
      toast.success('Capability profile saved', { description: 'Your matched feed is updated.' });
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }

  const procFamilies = kind === 'contractor' ? ['Works & services', 'Sheet & structure', 'Treatments', 'Turning', 'Milling', 'Grinding & finishing'] : PROCESS_FAMILIES.filter((x) => x !== 'Works & services');

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_280px]">
      <div className="space-y-6">
        <Card title="1 · The essentials (enough to start matching)">
          <div className="space-y-4">
            <Field label={kind === 'contractor' ? 'Work categories & processes' : 'Processes your shop runs'} required>
              <div className="space-y-2">
                {procFamilies.map((fam) => (
                  <div key={fam}>
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">{fam}</p>
                    <ChipSelect opts={PROCESSES.filter((p) => p.family === fam)} value={f.processes} onChange={(v) => set('processes', v)} />
                  </div>
                ))}
              </div>
            </Field>
            <Field label="Materials">
              <ChipSelect opts={MATERIALS} value={f.materials} onChange={(v) => set('materials', v)} />
            </Field>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field label="Base state" required>
                <select value={f.state ?? ''} onChange={(e) => set('state', e.target.value)} className={inputCls}>
                  <option value="">Choose…</option>
                  {STATES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </Field>
              <Field label="City"><input value={f.city ?? ''} onChange={(e) => set('city', e.target.value)} className={inputCls} /></Field>
              <Field label="MSME category">
                <select value={f.msme_category} onChange={(e) => set('msme_category', e.target.value)} className={inputCls}>
                  {MSME_CATEGORIES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                </select>
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Smallest order you take (₹ lakh)"><input type="number" min={0} value={lakh(f.min_order_value)} onChange={(e) => set('min_order_value', fromLakh(e.target.value))} className={inputCls} /></Field>
              <Field label="Largest order you can handle (₹ lakh)"><input type="number" min={0} value={lakh(f.max_order_value)} onChange={(e) => set('max_order_value', fromLakh(e.target.value))} className={inputCls} /></Field>
            </div>
          </div>
        </Card>

        <Card title="2 · Eligibility (turnover, experience, certifications)">
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field label="Avg. turnover, last 3 FY (₹ lakh)" hint="Private — used only for eligibility checks"><input type="number" min={0} value={lakh(f.avg_turnover_3y)} onChange={(e) => set('avg_turnover_3y', fromLakh(e.target.value))} className={inputCls} /></Field>
              <Field label="Year established"><input type="number" min={1900} max={2100} value={f.year_established ?? ''} onChange={(e) => set('year_established', e.target.value ? Number(e.target.value) : null)} className={inputCls} /></Field>
              {kind === 'contractor' ? (
                <Field label="Largest similar work completed (₹ lakh)"><input type="number" min={0} value={lakh(f.largest_similar_work_value)} onChange={(e) => set('largest_similar_work_value', fromLakh(e.target.value))} className={inputCls} /></Field>
              ) : (
                <Field label="Best tolerance (mm)"><input type="number" step="0.001" min={0} value={f.best_tolerance_mm ?? ''} onChange={(e) => set('best_tolerance_mm', e.target.value ? Number(e.target.value) : null)} className={inputCls} /></Field>
              )}
            </div>
            <Field label="Certifications" hint="Add validity so we can warn when a certificate expires before bid end. Verified by Open Machining on request.">
              <div className="space-y-2">
                {(f.certifications as Certification[]).map((c, i) => (
                  <div key={i} className="flex gap-2">
                    <select value={c.code} onChange={(e) => set('certifications', f.certifications.map((x: Certification, j: number) => (j === i ? { ...x, code: e.target.value } : x)))} className={inputCls}>
                      {CERTIFICATIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                    <input type="date" value={c.valid_till?.slice(0, 10) ?? ''} onChange={(e) => set('certifications', f.certifications.map((x: Certification, j: number) => (j === i ? { ...x, valid_till: e.target.value } : x)))} className={cx(inputCls, 'w-44')} aria-label="Valid till" />
                    <button type="button" onClick={() => set('certifications', f.certifications.filter((_: any, j: number) => j !== i))} className={btn.ghost} aria-label="Remove"><Trash2 className="h-4 w-4" /></button>
                  </div>
                ))}
                <button type="button" onClick={() => set('certifications', [...f.certifications, { code: 'iso_9001', valid_till: '' }])} className={btn.ghost}><Plus className="h-4 w-4" /> Add certification</button>
              </div>
            </Field>
            <Field label="Vendor registrations you hold">
              <ChipSelect opts={REGISTRATIONS} value={f.registrations} onChange={(v) => set('registrations', v)} />
            </Field>
            {kind === 'contractor' && (
              <Field label="Contractor registrations / classes">
                <div className="space-y-2">
                  {(f.contractor_classes as any[]).map((c, i) => (
                    <div key={i} className="flex gap-2">
                      <input placeholder="Authority (e.g. Maharashtra PWD, MES)" value={c.authority} onChange={(e) => set('contractor_classes', f.contractor_classes.map((x: any, j: number) => (j === i ? { ...x, authority: e.target.value } : x)))} className={inputCls} />
                      <input placeholder="Class (e.g. Class II)" value={c.class} onChange={(e) => set('contractor_classes', f.contractor_classes.map((x: any, j: number) => (j === i ? { ...x, class: e.target.value } : x)))} className={cx(inputCls, 'w-40')} />
                      <button type="button" onClick={() => set('contractor_classes', f.contractor_classes.filter((_: any, j: number) => j !== i))} className={btn.ghost} aria-label="Remove"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  ))}
                  <button type="button" onClick={() => set('contractor_classes', [...f.contractor_classes, { authority: '', class: '' }])} className={btn.ghost}><Plus className="h-4 w-4" /> Add registration</button>
                </div>
              </Field>
            )}
            <div className="flex flex-wrap gap-4 text-sm text-slate-700">
              <label className="flex items-center gap-2"><input type="checkbox" checked={f.owner_category.includes('women')} onChange={(e) => set('owner_category', e.target.checked ? [...f.owner_category, 'women'] : f.owner_category.filter((x: string) => x !== 'women'))} /> Women-owned</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={f.owner_category.includes('sc_st')} onChange={(e) => set('owner_category', e.target.checked ? [...f.owner_category, 'sc_st'] : f.owner_category.filter((x: string) => x !== 'sc_st'))} /> SC/ST-owned</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={!!f.dpiit_startup} onChange={(e) => set('dpiit_startup', e.target.checked)} /> DPIIT-recognised startup</label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="GSTIN"><input value={f.gstin ?? ''} onChange={(e) => set('gstin', e.target.value)} className={inputCls} /></Field>
              <Field label="Udyam number"><input value={f.udyam_no ?? ''} onChange={(e) => set('udyam_no', e.target.value)} className={inputCls} /></Field>
            </div>
          </div>
        </Card>

        <Card title="3 · Where you work and what you want">
          <div className="space-y-4">
            <Field label={kind === 'contractor' ? 'States where you can mobilise to site' : 'States you supply to'}>
              <ChipSelect opts={STATES} value={f.states_served} onChange={(v) => set('states_served', v)} />
              <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={!!f.pan_india} onChange={(e) => set('pan_india', e.target.checked)} /> Pan-India</label>
            </Field>
            <Field label="Tender categories you want" hint={`Leave empty for the default (${kind === 'manufacturer' ? 'goods and job work' : 'works, services, AMC and job work'}).`}>
              <ChipSelect opts={CATEGORIES} value={f.tender_categories} onChange={(v) => set('tender_categories', v)} />
            </Field>
            <Field label="Never show tenders containing" hint="Comma separated, e.g. housekeeping, catering">
              <input value={Array.isArray(f.exclude_keywords) ? f.exclude_keywords.join(', ') : f.exclude_keywords} onChange={(e) => set('exclude_keywords', e.target.value)} className={inputCls} />
            </Field>
            <Field label="Open to">
              <ChipSelect opts={TEAMING_ROLES} value={f.teaming_roles} onChange={(v) => set('teaming_roles', v)} />
            </Field>
            <Field label="Spare capacity note" hint="e.g. 5-axis 40% free next quarter">
              <input value={f.spare_capacity_note ?? ''} onChange={(e) => set('spare_capacity_note', e.target.value)} className={inputCls} />
            </Field>
          </div>
        </Card>

        <Card title="4 · Contact & privacy">
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Company name (shown to verified buyers)"><input value={f.display_name ?? ''} onChange={(e) => set('display_name', e.target.value)} className={inputCls} /></Field>
              <Field label="Public alias (shown to everyone else)" hint="e.g. Precision machining unit, Peenya (KA)"><input value={f.public_alias ?? ''} onChange={(e) => set('public_alias', e.target.value)} className={inputCls} /></Field>
              <Field label="WhatsApp number"><input value={f.whatsapp_number ?? ''} onChange={(e) => set('whatsapp_number', e.target.value)} className={inputCls} /></Field>
              <Field label="Contact email"><input value={f.contact_email ?? ''} onChange={(e) => set('contact_email', e.target.value)} className={inputCls} /></Field>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!f.whatsapp_opt_in} onChange={(e) => set('whatsapp_opt_in', e.target.checked)} /> Open Machining may send me matching tenders on WhatsApp</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!f.allow_buyer_contact} onChange={(e) => set('allow_buyer_contact', e.target.checked)} /> Verified buyers may see my contact details</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.public_listing !== false} onChange={(e) => set('public_listing', e.target.checked)} /> List my profile in network capability search</label>
            <p className="text-xs text-slate-500">Turnover, order values, machine counts and your pipeline are never shown to anyone outside Open Machining.</p>
          </div>
        </Card>
        <div className="flex gap-2">
          <button type="button" onClick={save} disabled={busy || !f.processes.length || !f.state} className={btn.primary}>{busy ? 'Saving…' : 'Save profile'}</button>
          {tm.capability && <Link href={`/tenders/vendors/${tm.capability.id}`} className={btn.secondary}>How others see you</Link>}
        </div>
      </div>
      <aside className="lg:sticky lg:top-40 lg:self-start">
        <Card title="Match accuracy">
          <div className="mb-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-blue-600" style={{ width: `${comp.pct}%` }} /></div>
          <p className="text-sm font-semibold text-slate-900">{comp.pct}% complete</p>
          {comp.missing.length > 0 && <p className="mt-1 text-sm text-slate-600">Add: {comp.missing.join(', ')}.</p>}
          <p className="mt-3 text-xs text-slate-500">Tenders are scored on process (40), material, location, order size, certifications, turnover (10 each), registrations and experience (5 each).</p>
        </Card>
      </aside>
    </div>
  );
}

export function BuyerProfileForm() {
  const tm = useTm();
  const p = tm.profile;
  const [f, setF] = useState({ full_name: p?.full_name ?? '', org_name: p?.org_name ?? '', designation: p?.designation ?? '', phone: p?.phone ?? '', whatsapp_number: p?.whatsapp_number ?? '', whatsapp_opt_in: !!p?.whatsapp_opt_in });
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try {
      await tm.call('saveProfile', f);
      await tm.refresh();
      toast.success('Profile saved');
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card title="Your profile" className="max-w-2xl">
      <div className="space-y-3">
        <p className="text-sm text-slate-600">
          {tm.email} · Verification: <strong>{p?.verification_status?.replace('_', ' ') ?? '—'}</strong>
        </p>
        <Field label="Name"><input value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} className={inputCls} /></Field>
        <Field label="Organisation"><input value={f.org_name} onChange={(e) => setF({ ...f, org_name: e.target.value })} className={inputCls} /></Field>
        <Field label="Designation"><input value={f.designation} onChange={(e) => setF({ ...f, designation: e.target.value })} className={inputCls} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Phone"><input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} className={inputCls} /></Field>
          <Field label="WhatsApp"><input value={f.whatsapp_number} onChange={(e) => setF({ ...f, whatsapp_number: e.target.value })} className={inputCls} /></Field>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.whatsapp_opt_in} onChange={(e) => setF({ ...f, whatsapp_opt_in: e.target.checked })} /> WhatsApp updates about my tenders</label>
        <button type="button" onClick={save} disabled={busy} className={btn.primary}>Save</button>
      </div>
    </Card>
  );
}
