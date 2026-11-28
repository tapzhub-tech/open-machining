'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { BadgeCheck, Download, MapPin, Send, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import type { PublicVendor } from '../_lib/service';
import type { MatchResult } from '../_lib/match';
import type { Tender } from '../_lib/types';
import { CERTIFICATIONS, MATERIALS, MSME_CATEGORIES, PROCESSES, PROCESS_FAMILIES, REGISTRATIONS, STATES, TEAMING_ROLES, labelOf, processLabel, stateName } from '../_lib/taxonomy';
import { downloadText, formatDate, toCsv } from '../_lib/format';
import { Empty, FitBadge, MatchExplainer, Pill, SampleNotice, btn, cx, inputCls } from './bits';
import { Modal } from './modal';
import { useTm } from './tm-provider';

type Row = { vendor: PublicVendor; match: MatchResult | null };
type Result = { items: Row[]; total: number; forTender: { id: string; title: string } | null };

const VER_LABEL: Record<string, string> = { self_declared: 'Self-declared', documents_checked: 'Documents checked', site_audited: 'Site audited' };

function MultiSelect({ label, opts, value, onChange }: { label: string; opts: { value: string; label: string }[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
      {label}
      <select
        multiple
        value={value}
        onChange={(e) => onChange(Array.from(e.target.selectedOptions).map((o) => o.value))}
        className={cx(inputCls, 'mt-1 h-28 py-1 text-sm font-normal normal-case tracking-normal')}
      >
        {opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

export function VendorSearch({ initial, initialFor, isSample }: { initial: Result; initialFor?: string; isSample?: boolean }) {
  const tm = useTm();
  const [f, setF] = useState<Record<string, any>>({ for: initialFor });
  const [data, setData] = useState<Result>(initial);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [inviteFor, setInviteFor] = useState<PublicVendor | null>(null);
  const [myTenders, setMyTenders] = useState<Tender[]>([]);
  const isBuyer = tm.role === 'govt_buyer' || tm.role === 'private_buyer' || tm.role === 'admin';
  const key = JSON.stringify(f);

  useEffect(() => {
    if (!tm.ready) return;
    if (isSample && tm.mode === 'live') return; // public sample shown until real profiles exist
    let alive = true;
    setLoading(true);
    tm.call<Result>('searchVendors', f)
      .then((r) => alive && setData(r))
      .catch((e) => alive && toast.error(e.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tm.ready, tm.mode, tm.demoRole, tm.email, key]);

  useEffect(() => {
    if (tm.role === 'private_buyer' || tm.role === 'admin') {
      tm.call<{ items: { tender: Tender }[] }>('myTenders').then((r) => setMyTenders(r.items.map((i) => i.tender).filter((t) => t.bid_mode === 'on_platform'))).catch(() => undefined);
    }
  }, [tm, tm.role]);

  const set = (k: string, v: any) => setF((x) => ({ ...x, [k]: Array.isArray(v) && !v.length ? undefined : v || undefined }));
  const procOpts = useMemo(() => PROCESS_FAMILIES.flatMap((fam) => PROCESSES.filter((p) => p.family === fam).map((p) => ({ value: p.value, label: `${fam} · ${p.label}` }))), []);

  async function requestIntro(ids: string[]) {
    if (!tm.signedIn) {
      window.location.href = '/tenders/signin';
      return;
    }
    const msg = window.prompt('What would you like to discuss? (Open Machining makes the introduction; contacts are shared only with consent)');
    if (msg === null) return;
    try {
      if (data.forTender && tm.role === 'contractor') {
        await tm.call('createInterest', { tenderId: data.forTender.id, kind: 'subcontractor_needed', message: msg, details: { target_profile_ids: ids, masked_identity: true } });
      } else {
        await tm.call('createInterest', { tenderId: data.forTender?.id, kind: 'intro_request', message: msg, details: { target_profile_ids: ids } });
      }
      toast.success('Request sent to Open Machining', { description: 'We contact the vendors and come back within 1 working day.' });
      setSelected([]);
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  async function invite(tenderId: string, v: PublicVendor) {
    try {
      await tm.call('invite', { tenderId, profileId: v.id });
      toast.success(`Invited ${v.name}`);
      setInviteFor(null);
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  function exportCsv() {
    const header = `# Open Machining capability search — ${new Date().toISOString()} — filters: ${JSON.stringify(f)}`;
    const csv = toCsv(
      data.items.map(({ vendor: v, match }) => ({
        name: v.name, kind: v.kind, city: v.city, state: stateName(v.state), msme: v.msme_category, processes: v.processes.map(processLabel),
        certifications: v.certifications.map((c) => `${labelOf(CERTIFICATIONS, c.code)}${c.verified ? ' (verified)' : ''}`),
        registrations: v.registrations.map((r) => labelOf(REGISTRATIONS, r)), verification: VER_LABEL[v.verification_level],
        fit_score: match?.score ?? '', contact_email: v.contact?.email ?? '', contact_phone: v.contact?.phone ?? '',
      }))
    );
    downloadText('capability-search.csv', `${header}\n${csv}`);
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[280px_1fr]">
      <aside className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:sticky lg:top-40 lg:self-start">
        <input placeholder="Search name, city, process…" onChange={(e) => set('q', e.target.value)} className={inputCls} />
        <div className="grid grid-cols-2 gap-2">
          <select value={f.kind ?? ''} onChange={(e) => set('kind', e.target.value)} className={inputCls}>
            <option value="">All vendors</option>
            <option value="manufacturer">Manufacturers</option>
            <option value="contractor">Contractors</option>
          </select>
          <select value={f.role ?? ''} onChange={(e) => set('role', e.target.value)} className={inputCls}>
            <option value="">Any role</option>
            {TEAMING_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
        </div>
        <MultiSelect label="Process" opts={procOpts} value={f.proc ?? []} onChange={(v) => set('proc', v)} />
        <MultiSelect label="Material" opts={MATERIALS} value={f.mat ?? []} onChange={(v) => set('mat', v)} />
        <MultiSelect label="State served" opts={STATES} value={f.st ?? []} onChange={(v) => set('st', v)} />
        <MultiSelect label="Certification" opts={CERTIFICATIONS} value={f.cert ?? []} onChange={(v) => set('cert', v)} />
        <MultiSelect label="Vendor registration" opts={REGISTRATIONS} value={f.reg ?? []} onChange={(v) => set('reg', v)} />
        <MultiSelect label="MSME category" opts={MSME_CATEGORIES.filter((m) => m.value !== 'unknown')} value={f.msme ?? []} onChange={(v) => set('msme', v)} />
        <div className="space-y-1 text-sm text-slate-700">
          {(['women', 'sc_st'] as const).map((o) => (
            <label key={o} className="flex items-center gap-2">
              <input type="checkbox" checked={!!f.own?.includes(o)} onChange={(e) => set('own', e.target.checked ? Array.from(new Set([...(f.own ?? []), o])) : (f.own ?? []).filter((x: string) => x !== o))} />
              {o === 'women' ? 'Women-owned' : 'SC/ST-owned'}
            </label>
          ))}
          <label className="flex items-center gap-2"><input type="checkbox" checked={!!f.startup} onChange={(e) => set('startup', e.target.checked)} /> DPIIT startup</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={!!f.ver?.length} onChange={(e) => set('ver', e.target.checked ? ['documents_checked', 'site_audited'] : undefined)} /> Documents checked or audited</label>
        </div>
        <p className="text-xs text-slate-400">Ranked by objective match only. No sponsored results, ever.</p>
      </aside>

      <section>
        {isSample && tm.mode === 'live' && <div className="mb-4"><SampleNotice what="vendor profiles" /></div>}
        {data.forTender && (
          <div className="mb-4 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
            Ranked by fit for <Link href={`/tenders/${data.forTender.id}`} className="font-semibold underline">{data.forTender.title}</Link>
            <button type="button" onClick={() => set('for', undefined)} className="ml-3 text-xs underline">clear</button>
          </div>
        )}
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          <span className={cx('font-semibold text-slate-900', loading && 'opacity-50')}>{data.total} vendor{data.total === 1 ? '' : 's'}</span>
          {selected.length > 0 && (
            <button type="button" onClick={() => requestIntro(selected)} className={btn.primary}>
              <Send className="h-4 w-4" /> {data.forTender && tm.role === 'contractor' ? `Request back-to-back quotes (${selected.length})` : `Request introductions (${selected.length})`}
            </button>
          )}
          {isBuyer && data.items.length > 0 && (
            <button type="button" onClick={exportCsv} className={cx(btn.secondary, 'ml-auto')}>
              <Download className="h-4 w-4" /> Export CSV
            </button>
          )}
        </div>
        {data.items.length ? (
          <ul className="space-y-3">
            {data.items.map(({ vendor: v, match }) => (
              <li key={v.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex flex-col gap-3 md:flex-row md:items-start">
                  <input type="checkbox" checked={selected.includes(v.id)} onChange={() => setSelected((s) => (s.includes(v.id) ? s.filter((x) => x !== v.id) : [...s, v.id].slice(0, 10)))} className="mt-1 h-4 w-4" aria-label={`Select ${v.name}`} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/tenders/vendors/${v.id}`} className="font-semibold text-slate-900 hover:text-blue-700">{v.name}</Link>
                      <Pill tone={v.kind === 'manufacturer' ? 'blue' : 'violet'}>{v.kind === 'manufacturer' ? 'Manufacturer' : 'Contractor'}</Pill>
                      {['micro', 'small'].includes(v.msme_category) ? <Pill tone="green">MSE · {labelOf(MSME_CATEGORIES, v.msme_category)}</Pill> : v.msme_category === 'medium' ? <Pill>Medium enterprise</Pill> : null}
                      {v.owner_category.includes('women') && <Pill tone="violet">Women-owned</Pill>}
                      {v.dpiit_startup && <Pill tone="sky">Startup</Pill>}
                      <Pill tone={v.verification_level === 'self_declared' ? 'slate' : 'green'}>
                        {v.verification_level !== 'self_declared' && <BadgeCheck className="h-3 w-3" />} {VER_LABEL[v.verification_level]}
                      </Pill>
                    </div>
                    <p className="mt-0.5 flex items-center gap-1 text-sm text-slate-500">
                      <MapPin className="h-3.5 w-3.5" /> {[v.city, stateName(v.state)].filter(Boolean).join(', ') || 'Location not stated'}
                      {v.pan_india ? ' · supplies pan-India' : v.states_served.length ? ` · serves ${v.states_served.slice(0, 5).join(', ')}` : ''}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {v.processes.slice(0, 8).map((p) => <span key={p} className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700">{processLabel(p)}</span>)}
                    </div>
                    <p className="mt-2 text-xs text-slate-500">
                      {v.certifications.map((c) => `${labelOf(CERTIFICATIONS, c.code)}${c.verified ? ' ✓' : ''}`).join(' · ') || 'No certifications listed'}
                      {v.last_verified_at && ` · last verified ${formatDate(v.last_verified_at)}`}
                    </p>
                    {match && <div className="mt-3 rounded-lg bg-slate-50 p-3"><MatchExplainer m={match} /></div>}
                    {v.contact && (
                      <p className="mt-2 text-xs text-slate-600">Contact (shared with consent): {[v.contact.email, v.contact.phone].filter(Boolean).join(' · ')}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 md:flex-col md:items-end">
                    {match && <FitBadge m={match} />}
                    {(tm.role === 'private_buyer' || tm.role === 'admin') && myTenders.length > 0 && (
                      <button type="button" onClick={() => setInviteFor(v)} className={btn.secondary}><UserPlus className="h-4 w-4" /> Invite</button>
                    )}
                    <button type="button" onClick={() => requestIntro([v.id])} className={btn.ghost}>Request introduction</button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>No vendors match these filters.</Empty>
        )}
      </section>

      <Modal open={!!inviteFor} onClose={() => setInviteFor(null)} title={`Invite ${inviteFor?.name ?? ''} to quote`}>
        <p className="mb-3 text-sm text-slate-600">Choose one of your RFQs. The vendor sees it under “Invited” in their dashboard.</p>
        <ul className="space-y-2">
          {myTenders.map((t) => (
            <li key={t.id}>
              <button type="button" onClick={() => inviteFor && invite(t.id, inviteFor)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-left text-sm hover:border-blue-400 hover:bg-blue-50">
                <span className="font-medium text-slate-900">{t.title}</span>
                <span className="block text-xs text-slate-500">{t.visibility === 'invite_only' ? 'Invite only' : 'Public'} · {t.portal_tender_id}</span>
              </button>
            </li>
          ))}
        </ul>
      </Modal>
    </div>
  );
}
