'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, useTransition } from 'react';
import { createPortal } from 'react-dom';
import { BellPlus, Search, SlidersHorizontal, X } from 'lucide-react';
import { toast } from 'sonner';
import { type TenderFilters, countActive, serializeFilters } from '../_lib/filters';
import {
  BID_SYSTEMS, CATEGORIES, CERTIFICATIONS, INDUSTRIES, LIFECYCLES, MATERIALS, MII_OPTIONS, PORTALS, PROCESSES,
  PROCESS_FAMILIES, PROCUREMENT_TYPES, SECTORS, STATES, SYSTEM_TAG_LABELS, labelOf,
} from '../_lib/taxonomy';
import { btn, cx, inputCls } from './bits';
import { useTm } from './tm-provider';

type Opt = { value: string; label: string };

function toggle(list: string[] | undefined, v: string) {
  const l = list ?? [];
  return l.includes(v) ? l.filter((x) => x !== v) : [...l, v];
}

function Section({ title, count, children, open = false }: { title: string; count?: number; children: React.ReactNode; open?: boolean }) {
  return (
    <details open={open || !!count} className="group border-b border-slate-100 py-3">
      <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-slate-800">
        <span>
          {title}
          {count ? <span className="ml-2 rounded-full bg-blue-700 px-1.5 py-0.5 text-[10px] text-white">{count}</span> : null}
        </span>
        <span className="text-slate-400 transition group-open:rotate-90">›</span>
      </summary>
      <div className="mt-3 space-y-2">{children}</div>
    </details>
  );
}

function Checks({ opts, value, onChange, searchable = false, max = 8 }: { opts: Opt[]; value?: string[]; onChange: (v: string[]) => void; searchable?: boolean; max?: number }) {
  const [q, setQ] = useState('');
  const [all, setAll] = useState(false);
  const list = opts.filter((o) => !q || o.label.toLowerCase().includes(q.toLowerCase()));
  const shown = all || q ? list : [...list.filter((o) => value?.includes(o.value)), ...list.filter((o) => !value?.includes(o.value))].slice(0, max);
  return (
    <div>
      {searchable && <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" className={cx(inputCls, 'mb-2 py-1.5 text-xs')} />}
      <div className="space-y-1">
        {shown.map((o) => (
          <label key={o.value} className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={!!value?.includes(o.value)} onChange={() => onChange(toggle(value, o.value))} className="h-4 w-4 rounded border-slate-300 text-blue-700" />
            {o.label}
          </label>
        ))}
      </div>
      {!q && list.length > max && (
        <button type="button" onClick={() => setAll(!all)} className="mt-1 text-xs font-medium text-blue-700">
          {all ? 'Show fewer' : `Show all ${list.length}`}
        </button>
      )}
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked?: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
      <input type="checkbox" checked={!!checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-blue-700" />
      {label}
    </label>
  );
}

const VALUE_BANDS = [
  { label: 'Up to ₹10 L', vmin: undefined, vmax: 10_00_000 },
  { label: '₹10 L – ₹1 Cr', vmin: 10_00_000, vmax: 1_00_00_000 },
  { label: '₹1 – 10 Cr', vmin: 1_00_00_000, vmax: 10_00_00_000 },
  { label: 'Above ₹10 Cr', vmin: 10_00_00_000, vmax: undefined },
];

export function SearchFilters({ filters, basePath = '/tenders/all', defaults = { life: ['open'] }, total }: { filters: TenderFilters; basePath?: string; defaults?: Partial<TenderFilters>; total: number }) {
  const router = useRouter();
  const tm = useTm();
  const [pending, start] = useTransition();
  const [f, setF] = useState<TenderFilters>(filters);
  const [q, setQ] = useState(filters.q ?? '');
  const [mobileOpen, setMobileOpen] = useState(false);
  useEffect(() => {
    setF(filters);
    setQ(filters.q ?? '');
  }, [filters]);

  function apply(next: TenderFilters) {
    const clean = { ...next, page: undefined };
    setF(clean);
    const qs = serializeFilters(clean, defaults);
    start(() => router.replace(`${basePath}${qs ? `?${qs}` : ''}`, { scroll: false }));
  }
  const set = (patch: Partial<TenderFilters>) => apply({ ...f, ...patch });
  const active = countActive(f, defaults);

  const processGroups = useMemo(() => PROCESS_FAMILIES.map((fam) => ({ fam, items: PROCESSES.filter((p) => p.family === fam) })), []);

  async function saveSearch() {
    if (!tm.signedIn) {
      router.push('/tenders/signin');
      return;
    }
    const name = window.prompt('Name this search', f.q ? `“${f.q}”` : 'My tender search');
    if (!name) return;
    try {
      await tm.call('saveSearch', { name, query: serializeFilters({ ...f, page: undefined }, defaults) });
      toast.success('Search saved', { description: 'See new results under Dashboard → Alerts.' });
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  const chips: { label: string; clear: Partial<TenderFilters> }[] = [];
  const listChip = (key: keyof TenderFilters, opts: Opt[], prefix = '') => {
    for (const v of (f[key] as string[] | undefined) ?? []) chips.push({ label: prefix + labelOf(opts, v), clear: { [key]: toggle(f[key] as string[], v) } as any });
  };
  if (f.q) chips.push({ label: `“${f.q}”`, clear: { q: undefined } });
  listChip('src', PORTALS);
  listChip('sec', SECTORS);
  listChip('cat', CATEGORIES);
  listChip('type', PROCUREMENT_TYPES);
  listChip('st', STATES);
  listChip('site', STATES, 'Site: ');
  listChip('proc', PROCESSES.map((p) => ({ value: p.value, label: p.label })));
  listChip('mat', MATERIALS);
  listChip('cert', CERTIFICATIONS, 'Needs ');
  listChip('tag', Object.entries(SYSTEM_TAG_LABELS).map(([value, label]) => ({ value, label })));
  if (f.vmin || f.vmax) chips.push({ label: `Value ${f.vmin ? `≥ ₹${(f.vmin / 1e5).toLocaleString('en-IN')} L` : ''} ${f.vmax ? `≤ ₹${(f.vmax / 1e5).toLocaleString('en-IN')} L` : ''}`, clear: { vmin: undefined, vmax: undefined } });
  if (f.cw) chips.push({ label: `Closing in ${f.cw} days`, clear: { cw: undefined } });
  if (f.mse) chips.push({ label: 'MSE EMD exempt', clear: { mse: undefined } });
  if (f.onp) chips.push({ label: 'Quote on Open Machining', clear: { onp: undefined } });
  listChip('xsrc', PORTALS, 'Not ');
  if (f.tfe) chips.push({ label: 'Tender fee waived', clear: { tfe: undefined } });
  if (f.res) chips.push({ label: 'Result published', clear: { res: undefined } });
  if (f.make) chips.push({ label: `Make: ${f.make}`, clear: { make: undefined } });

  const rail = (
    <div className="text-sm">
      <Section title="Source portal" count={(f.src?.length ?? 0) + (f.xsrc?.length ?? 0)} open>
        <Checks opts={PORTALS} value={f.src} onChange={(v) => set({ src: v })} />
        <details open={!!f.xsrc?.length}>
          <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-slate-400">Exclude portals</summary>
          <div className="mt-1"><Checks opts={PORTALS} value={f.xsrc} onChange={(v) => set({ xsrc: v })} /></div>
        </details>
      </Section>
      <Section title="Buyer sector" count={f.sec?.length}>
        <Checks opts={SECTORS} value={f.sec} onChange={(v) => set({ sec: v })} />
        <input defaultValue={f.org} onBlur={(e) => set({ org: e.target.value || undefined })} placeholder="Organisation contains…" className={cx(inputCls, 'py-1.5')} />
      </Section>
      <Section title="Category & type" count={(f.cat?.length ?? 0) + (f.type?.length ?? 0)} open>
        <Checks opts={CATEGORIES} value={f.cat} onChange={(v) => set({ cat: v })} />
        <p className="pt-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Procurement type</p>
        <Checks opts={PROCUREMENT_TYPES} value={f.type} onChange={(v) => set({ type: v })} max={5} />
      </Section>
      <Section title="Location" count={(f.st?.length ?? 0) + (f.site?.length ?? 0) + (f.city ? 1 : 0)}>
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">State (issuing / delivery)</p>
        <Checks opts={STATES} value={f.st} onChange={(v) => set({ st: v })} searchable max={6} />
        <p className="pt-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Work site state</p>
        <Checks opts={STATES} value={f.site} onChange={(v) => set({ site: v })} searchable max={4} />
        <input defaultValue={f.city} onBlur={(e) => set({ city: e.target.value || undefined })} placeholder="City or site contains…" className={cx(inputCls, 'py-1.5')} />
      </Section>
      <Section title="Process" count={f.proc?.length} open>
        {processGroups.map(({ fam, items }) => {
          const all = items.every((p) => f.proc?.includes(p.value));
          return (
            <details key={fam} open={items.some((p) => f.proc?.includes(p.value))}>
              <summary className="flex cursor-pointer items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
                {fam}
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    const vals = items.map((p) => p.value);
                    set({ proc: all ? (f.proc ?? []).filter((x) => !vals.includes(x)) : Array.from(new Set([...(f.proc ?? []), ...vals])) });
                  }}
                  className="font-medium normal-case text-blue-700"
                >
                  {all ? 'clear' : 'all'}
                </button>
              </summary>
              <div className="mt-1 space-y-1 pl-1">
                {items.map((p) => (
                  <label key={p.value} className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                    <input type="checkbox" checked={!!f.proc?.includes(p.value)} onChange={() => set({ proc: toggle(f.proc, p.value) })} className="h-4 w-4 rounded border-slate-300 text-blue-700" />
                    {p.label}
                  </label>
                ))}
              </div>
            </details>
          );
        })}
      </Section>
      <Section title="Material & industry" count={(f.mat?.length ?? 0) + (f.ind?.length ?? 0)}>
        <Checks opts={MATERIALS} value={f.mat} onChange={(v) => set({ mat: v })} max={6} />
        <p className="pt-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Industry</p>
        <Checks opts={INDUSTRIES} value={f.ind} onChange={(v) => set({ ind: v })} max={5} />
      </Section>
      <Section title="Value & EMD" count={(f.vmin || f.vmax ? 1 : 0) + (f.emax ? 1 : 0)}>
        <div className="flex flex-wrap gap-1.5">
          {VALUE_BANDS.map((b) => {
            const on = f.vmin === b.vmin && f.vmax === b.vmax;
            return (
              <button key={b.label} type="button" onClick={() => set(on ? { vmin: undefined, vmax: undefined } : { vmin: b.vmin, vmax: b.vmax })} className={cx('rounded-full border px-2.5 py-1 text-xs font-medium', on ? 'border-blue-700 bg-blue-700 text-white' : 'border-slate-300 bg-white text-slate-700')}>
                {b.label}
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input type="number" min={0} placeholder="Min ₹ lakh" defaultValue={f.vmin ? f.vmin / 1e5 : ''} onBlur={(e) => set({ vmin: e.target.value ? Number(e.target.value) * 1e5 : undefined })} className={cx(inputCls, 'py-1.5')} />
          <input type="number" min={0} placeholder="Max ₹ lakh" defaultValue={f.vmax ? f.vmax / 1e5 : ''} onBlur={(e) => set({ vmax: e.target.value ? Number(e.target.value) * 1e5 : undefined })} className={cx(inputCls, 'py-1.5')} />
        </div>
        <input type="number" min={0} placeholder="Max EMD (₹)" defaultValue={f.emax ?? ''} onBlur={(e) => set({ emax: e.target.value ? Number(e.target.value) : undefined })} className={cx(inputCls, 'py-1.5')} />
        <Toggle label="Include tenders with undisclosed value / EMD" checked={f.vu !== false} onChange={(v) => set({ vu: v ? undefined : false })} />
      </Section>
      <Section title="MSE, startup & policy" count={[f.mse, f.msr, f.sur, f.jv, f.drw, f.ra !== undefined].filter(Boolean).length + (f.mii?.length ?? 0) + (f.bs?.length ?? 0) + (f.cert?.length ?? 0)}>
        <Toggle label="EMD exempt for MSEs" checked={f.mse} onChange={(v) => set({ mse: v || undefined })} />
        <Toggle label="Turnover / experience relaxed for MSEs" checked={f.msr} onChange={(v) => set({ msr: v || undefined })} />
        <Toggle label="Startup relaxation" checked={f.sur} onChange={(v) => set({ sur: v || undefined })} />
        <Toggle label="Tender fee waived for MSEs" checked={f.tfe} onChange={(v) => set({ tfe: v || undefined })} />
        <Toggle label="JV / consortium allowed" checked={f.jv} onChange={(v) => set({ jv: v || undefined })} />
        <Toggle label="Drawings on portal" checked={f.drw} onChange={(v) => set({ drw: v || undefined })} />
        <label className="flex items-center gap-2 text-sm text-slate-700">
          Reverse auction
          <select value={f.ra === undefined ? '' : f.ra ? '1' : '0'} onChange={(e) => set({ ra: e.target.value === '' ? undefined : e.target.value === '1' })} className={cx(inputCls, 'w-auto py-1')}>
            <option value="">Any</option>
            <option value="1">Yes</option>
            <option value="0">No</option>
          </select>
        </label>
        <p className="pt-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Make in India</p>
        <Checks opts={MII_OPTIONS.filter((o) => o.value !== 'not_applicable')} value={f.mii} onChange={(v) => set({ mii: v })} />
        <p className="pt-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Bid system</p>
        <Checks opts={BID_SYSTEMS} value={f.bs} onChange={(v) => set({ bs: v })} />
        <p className="pt-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Required certification</p>
        <Checks opts={CERTIFICATIONS} value={f.cert} onChange={(v) => set({ cert: v })} max={5} />
      </Section>
      <Section title="Dates" count={(f.cw ? 1 : 0) + (f.cfrom || f.cto ? 1 : 0) + (f.pw ? 1 : 0)} open>
        <div className="flex flex-wrap gap-1.5">
          {[3, 7, 15, 30].map((d) => (
            <button key={d} type="button" onClick={() => set({ cw: f.cw === d ? undefined : d })} className={cx('rounded-full border px-2.5 py-1 text-xs font-medium', f.cw === d ? 'border-blue-700 bg-blue-700 text-white' : 'border-slate-300 bg-white text-slate-700')}>
              Closing ≤ {d}d
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input type="date" defaultValue={f.cfrom} onBlur={(e) => set({ cfrom: e.target.value || undefined })} className={cx(inputCls, 'py-1.5')} aria-label="Closing from" />
          <input type="date" defaultValue={f.cto} onBlur={(e) => set({ cto: e.target.value || undefined })} className={cx(inputCls, 'py-1.5')} aria-label="Closing to" />
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          Published
          <select value={f.pw ?? ''} onChange={(e) => set({ pw: e.target.value ? Number(e.target.value) : undefined })} className={cx(inputCls, 'w-auto py-1')}>
            <option value="">any time</option>
            <option value="1">today</option>
            <option value="7">last 7 days</option>
            <option value="30">last 30 days</option>
          </select>
        </label>
      </Section>
      <Section title="Status & tags" count={(f.onp ? 1 : 0) + (f.vb ? 1 : 0) + (f.tag?.length ?? 0)}>
        <Checks opts={LIFECYCLES.filter((l) => l.value !== 'draft')} value={f.life} onChange={(v) => set({ life: v })} />
        <Toggle label="Quote directly on Open Machining" checked={f.onp} onChange={(v) => set({ onp: v || undefined })} />
        <Toggle label="Listed by verified buyer" checked={f.vb} onChange={(v) => set({ vb: v || undefined })} />
        <Toggle label="Low competition (extended / ≤2 bidders)" checked={!!f.tag?.includes('low-competition')} onChange={(v) => set({ tag: v ? Array.from(new Set([...(f.tag ?? []), 'low-competition'])) : (f.tag ?? []).filter((x) => x !== 'low-competition') })} />
        <Toggle label="Result published" checked={f.res} onChange={(v) => set({ res: v || undefined })} />
        <input defaultValue={f.make} onBlur={(e) => set({ make: e.target.value || undefined })} placeholder="Approved make / brand…" className={cx(inputCls, 'py-1.5')} />
        <p className="pt-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Tags</p>
        <Checks opts={Object.entries(SYSTEM_TAG_LABELS).map(([value, label]) => ({ value, label }))} value={f.tag} onChange={(v) => set({ tag: v })} max={6} />
      </Section>
    </div>
  );

  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          set({ q: q.trim() || undefined });
        }}
        className="mb-4 flex flex-col gap-2 sm:flex-row"
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder='Search title, organisation, tender ID, part or drawing no. — try "shaft" -repair'
            className={cx(inputCls, 'py-2.5 pl-9')}
          />
        </div>
        <div className="flex gap-2">
          <button type="submit" className={btn.primary}>Search</button>
          <select value={f.sort ?? (f.q ? 'relevance' : 'closing')} onChange={(e) => set({ sort: e.target.value as any })} className={cx(inputCls, 'w-auto')} aria-label="Sort">
            <option value="closing">Closing soonest</option>
            <option value="relevance">Relevance</option>
            <option value="newest">Newest</option>
            <option value="value_desc">Value: high → low</option>
            <option value="value_asc">Value: low → high</option>
            <option value="emd_asc">EMD: low → high</option>
          </select>
          <button type="button" onClick={() => setMobileOpen(true)} className={cx(btn.secondary, 'lg:hidden')}>
            <SlidersHorizontal className="h-4 w-4" /> Filters{active ? ` (${active})` : ''}
          </button>
        </div>
      </form>

      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <span className={cx('font-semibold text-slate-900', pending && 'opacity-50')}>{total.toLocaleString('en-IN')} tender{total === 1 ? '' : 's'}</span>
        {chips.map((c) => (
          <button key={c.label} type="button" onClick={() => set(c.clear)} className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800 ring-1 ring-blue-200 hover:bg-blue-100">
            {c.label} <X className="h-3 w-3" />
          </button>
        ))}
        {active > 0 && (
          <button type="button" onClick={() => apply({ ...defaults })} className="text-xs font-medium text-slate-500 underline">
            Clear all
          </button>
        )}
        <button type="button" onClick={saveSearch} className={cx(btn.ghost, 'ml-auto text-blue-700')}>
          <BellPlus className="h-4 w-4" /> {tm.signedIn ? 'Save this search' : 'Sign in to save'}
        </button>
      </div>

      <FilterRailPortal>{rail}</FilterRailPortal>

      {mobileOpen && (
        <div className="fixed inset-0 z-[60] flex lg:hidden">
          <div className="flex-1 bg-black/40" onClick={() => setMobileOpen(false)} />
          <div className="h-full w-[85%] max-w-sm overflow-y-auto bg-white p-4 shadow-xl">
            <div className="mb-2 flex items-center justify-between">
              <p className="font-semibold">Filters</p>
              <button type="button" onClick={() => setMobileOpen(false)} className={btn.ghost} aria-label="Close filters">
                <X className="h-4 w-4" />
              </button>
            </div>
            {rail}
            <button type="button" onClick={() => setMobileOpen(false)} className={cx(btn.primary, 'mt-4 w-full')}>
              Show {total.toLocaleString('en-IN')} results
            </button>
          </div>
        </div>
      )}
    </>
  );
}

// The desktop rail is rendered into the left column via a portal target.
function FilterRailPortal({ children }: { children: React.ReactNode }) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => setEl(document.getElementById('tm-filter-rail')), []);
  return el ? createPortal(children, el) : null;
}

