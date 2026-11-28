// Search filters: one contract shared by the URL, saved searches, the Supabase
// query and in-memory (sample/demo) filtering.

import type { Tender } from './types';
import {
  BID_SYSTEMS, CATEGORIES, CERTIFICATIONS, INDUSTRIES, LIFECYCLES, MATERIALS, MII_OPTIONS, PORTALS,
  PROCESSES, PROCUREMENT_TYPES, SECTORS, STATES, SYSTEM_TAG_LABELS,
} from './taxonomy';

export type Sort = 'closing' | 'relevance' | 'newest' | 'value_desc' | 'value_asc' | 'emd_asc';

export interface TenderFilters {
  q?: string;
  ex?: string[];
  src?: string[];
  xsrc?: string[];
  tfe?: boolean;
  res?: boolean;
  make?: string;
  sec?: string[];
  org?: string;
  cat?: string[];
  type?: string[];
  st?: string[];
  site?: string[];
  city?: string;
  proc?: string[];
  mat?: string[];
  ind?: string[];
  vmin?: number;
  vmax?: number;
  vu?: boolean; // include undisclosed value (default true)
  emax?: number;
  mse?: boolean;
  msr?: boolean;
  sur?: boolean;
  mii?: string[];
  bs?: string[];
  ra?: boolean;
  jv?: boolean;
  cert?: string[];
  drw?: boolean;
  cw?: number;
  cfrom?: string;
  cto?: string;
  pw?: number;
  life?: string[];
  onp?: boolean;
  vb?: boolean;
  tag?: string[];
  sort?: Sort;
  page?: number;
}

export const PAGE_SIZE = 20;

const vals = (o: { value: string }[]) => o.map((x) => x.value);
const ALLOWED: Record<string, string[]> = {
  src: vals(PORTALS),
  xsrc: vals(PORTALS),
  sec: vals(SECTORS),
  cat: vals(CATEGORIES),
  type: vals(PROCUREMENT_TYPES),
  st: vals(STATES),
  site: vals(STATES),
  proc: vals(PROCESSES),
  mat: vals(MATERIALS),
  ind: vals(INDUSTRIES),
  mii: vals(MII_OPTIONS).filter((v) => v !== 'not_applicable'),
  bs: vals(BID_SYSTEMS),
  cert: vals(CERTIFICATIONS),
  life: vals(LIFECYCLES).filter((v) => v !== 'draft'),
  tag: Object.keys(SYSTEM_TAG_LABELS),
};
const LIST_KEYS = ['ex', ...Object.keys(ALLOWED)] as const;
const BOOL_KEYS = ['mse', 'msr', 'sur', 'ra', 'jv', 'drw', 'onp', 'vb', 'tfe', 'res'] as const;
const NUM_KEYS = ['vmin', 'vmax', 'emax', 'cw', 'pw', 'page'] as const;
const SORTS: Sort[] = ['closing', 'relevance', 'newest', 'value_desc', 'value_asc', 'emd_asc'];

type ParamSource = URLSearchParams | Record<string, string | string[] | undefined>;

function getParam(src: ParamSource, key: string): string | undefined {
  if (src instanceof URLSearchParams) return src.get(key) ?? undefined;
  const v = src[key];
  return Array.isArray(v) ? v.join(',') : v;
}

/** Parse URL params; unknown values are dropped silently. */
export function parseFilters(src: ParamSource, defaults: Partial<TenderFilters> = {}): TenderFilters {
  const f: TenderFilters = {};
  const q = getParam(src, 'q')?.trim();
  if (q) f.q = q.slice(0, 200);
  for (const k of ['org', 'city', 'cfrom', 'cto', 'make'] as const) {
    const v = getParam(src, k)?.trim();
    if (v) (f as any)[k] = k.startsWith('c') && k !== 'city' ? (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined) : v.slice(0, 100);
  }
  for (const k of LIST_KEYS) {
    const raw = getParam(src, k);
    if (!raw) continue;
    let list = raw.split(',').map((s) => s.trim()).filter(Boolean);
    if (k !== 'ex') list = list.filter((v) => ALLOWED[k].includes(v));
    else list = list.map((s) => s.toLowerCase().slice(0, 40)).slice(0, 10);
    if (list.length) (f as any)[k] = Array.from(new Set(list));
  }
  for (const k of BOOL_KEYS) if (getParam(src, k) === '1') (f as any)[k] = true;
  if (getParam(src, 'ra') === '0') f.ra = false;
  if (getParam(src, 'vu') === '0') f.vu = false;
  for (const k of NUM_KEYS) {
    const n = Number(getParam(src, k));
    if (Number.isFinite(n) && n > 0) (f as any)[k] = Math.floor(n);
  }
  const sort = getParam(src, 'sort') as Sort | undefined;
  if (sort && SORTS.includes(sort)) f.sort = sort;
  return { ...defaults, ...f };
}

/** Canonical query string: keys sorted, arrays sorted, defaults omitted. */
export function serializeFilters(f: TenderFilters, defaults: Partial<TenderFilters> = {}): string {
  const p: [string, string][] = [];
  for (const [k, v] of Object.entries(f)) {
    if (v === undefined || v === null || v === '') continue;
    if (k === 'page' && v === 1) continue;
    const d = (defaults as any)[k];
    if (Array.isArray(v)) {
      if (!v.length) continue;
      const s = [...v].sort().join(',');
      if (Array.isArray(d) && [...d].sort().join(',') === s) continue;
      p.push([k, s]);
    } else if (typeof v === 'boolean') {
      if (k === 'vu') { if (v === false) p.push([k, '0']); continue; }
      if (k === 'ra') { p.push([k, v ? '1' : '0']); continue; }
      if (v) p.push([k, '1']);
    } else {
      if (d === v) continue;
      p.push([k, String(v)]);
    }
  }
  p.sort((a, b) => a[0].localeCompare(b[0]));
  return new URLSearchParams(p).toString();
}

export function countActive(f: TenderFilters, defaults: Partial<TenderFilters> = {}) {
  const s = serializeFilters({ ...f, sort: undefined, page: undefined }, defaults);
  return s ? s.split('&').length : 0;
}

// ── In-memory filtering (sample data + demo mode) ──────────────────────────
const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

function textOf(t: Tender) {
  return [
    t.title, t.description, t.reference_no, t.portal_tender_id, t.organisation, t.department, t.ministry, t.buyer,
    t.quantity_summary, ...t.items.map((i) => `${i.description} ${i.part_no ?? ''} ${i.drawing_no ?? ''} ${i.material ?? ''}`),
    ...t.process_tags, ...t.materials,
  ].filter(Boolean).join(' ').toLowerCase();
}

/** Minimal websearch: quoted phrases, -exclusions, OR; all other terms must match. */
export function matchesQuery(t: Tender, q: string) {
  const text = textOf(t);
  const code = norm(q);
  if (code.length >= 5 && /\d/.test(code)) {
    const codes = [t.reference_no, t.portal_tender_id, ...t.items.flatMap((i) => [i.part_no, i.drawing_no])]
      .filter(Boolean)
      .map((c) => norm(String(c)));
    if (codes.some((c) => c.includes(code))) return true;
  }
  const tokens = q.toLowerCase().match(/-?"[^"]+"|\S+/g) ?? [];
  const groups: string[][] = [[]];
  const neg: string[] = [];
  for (const raw of tokens) {
    if (raw === 'or') { groups.push([]); continue; }
    const isNeg = raw.startsWith('-');
    const term = raw.replace(/^-/, '').replace(/"/g, '');
    if (!term) continue;
    (isNeg ? neg : groups[groups.length - 1]).push(term);
  }
  if (neg.some((n) => text.includes(n))) return false;
  const nonEmpty = groups.filter((g) => g.length);
  if (!nonEmpty.length) return true;
  return nonEmpty.some((g) => g.every((term) => text.includes(term)));
}

export function filterTendersInMemory(items: Tender[], f: TenderFilters, now = Date.now()): Tender[] {
  const inList = (v: string | null | undefined, list?: string[]) => !list?.length || (!!v && list.includes(v));
  const overlap = (a: string[], list?: string[]) => !list?.length || a.some((x) => list.includes(x));
  const day = 86_400_000;
  return items.filter((t) => {
    if (f.q && !matchesQuery(t, f.q)) return false;
    if (f.ex?.length) {
      const text = textOf(t);
      if (f.ex.some((e) => text.includes(e))) return false;
    }
    if (!inList(t.source_portal, f.src)) return false;
    if (f.xsrc?.length && f.xsrc.includes(t.source_portal)) return false;
    if (f.tfe && t.tender_fee_exempt_mse !== true) return false;
    if (f.res && !(t.awarded_value || t.l1_value || (t.result_bidders ?? []).length)) return false;
    if (f.make && !(t.approved_makes ?? []).some((m) => m.toLowerCase().includes(f.make!.toLowerCase()))) return false;
    if (!inList(t.sector, f.sec)) return false;
    if (f.org) {
      const o = f.org.toLowerCase();
      if (![t.organisation, t.buyer, t.department, t.ministry].some((x) => x?.toLowerCase().includes(o))) return false;
    }
    if (!inList(t.procurement_category, f.cat)) return false;
    if (!inList(t.procurement_type, f.type)) return false;
    if (!inList(t.state, f.st)) return false;
    if (!inList(t.site_state ?? t.state, f.site)) return false;
    if (f.city) {
      const c = f.city.toLowerCase();
      if (![t.city, t.site_location].some((x) => x?.toLowerCase().includes(c))) return false;
    }
    if (!overlap(t.process_tags, f.proc)) return false;
    if (!overlap(t.materials, f.mat)) return false;
    if (!inList(t.industry, f.ind)) return false;
    const includeUnknown = f.vu !== false;
    if (f.vmin || f.vmax) {
      const v = t.value;
      if (!v) { if (!includeUnknown) return false; }
      else if ((f.vmin && v < f.vmin) || (f.vmax && v > f.vmax)) return false;
    }
    if (f.emax) {
      if (t.emd_amount === null || t.emd_amount === undefined) { if (!includeUnknown) return false; }
      else if (t.emd_amount > f.emax) return false;
    }
    if (f.mse && t.emd_exempt_mse !== true) return false;
    if (f.msr && t.mse_relaxation !== true) return false;
    if (f.sur && t.startup_relaxation !== true) return false;
    if (!inList(t.ppp_mii, f.mii)) return false;
    if (!inList(t.bid_system, f.bs)) return false;
    if (f.ra !== undefined && !!t.reverse_auction !== f.ra) return false;
    if (f.jv && t.jv_allowed !== true) return false;
    if (!overlap(t.required_certifications, f.cert)) return false;
    if (f.drw && t.drawings_availability !== 'on_portal') return false;
    const end = t.bid_end_at ? new Date(t.bid_end_at).getTime() : NaN;
    if (f.cw && !(end >= now && end <= now + f.cw * day)) return false;
    if (f.cfrom && !(end >= new Date(f.cfrom + 'T00:00:00+05:30').getTime())) return false;
    if (f.cto && !(end <= new Date(f.cto + 'T23:59:59+05:30').getTime())) return false;
    if (f.pw) {
      const pub = new Date(t.published_at ?? t.created_at ?? 0).getTime();
      if (pub < now - f.pw * day) return false;
    }
    if (f.life?.length && !f.life.includes(effectiveLifecycle(t, now))) return false;
    if (f.onp && t.bid_mode !== 'on_platform') return false;
    if (f.vb && !t.verified_buyer) return false;
    if (f.tag?.length && ![...t.system_tags, ...t.admin_tags].some((x) => f.tag!.includes(x))) return false;
    return true;
  });
}

/** An 'open' tender whose bid end has passed reads as under evaluation. */
export function effectiveLifecycle(t: Pick<Tender, 'lifecycle' | 'bid_end_at'>, now = Date.now()) {
  if (t.lifecycle === 'open' && t.bid_end_at && new Date(t.bid_end_at).getTime() < now) return 'under_evaluation';
  return t.lifecycle;
}

export function sortTenders(items: Tender[], sort: Sort = 'closing', q?: string): Tender[] {
  const s = sort === 'relevance' && !q ? 'closing' : sort;
  const ts = (x?: string | null) => (x ? new Date(x).getTime() : NaN);
  const nullsLast = (a: number, b: number, dir: 1 | -1) =>
    Number.isNaN(a) && Number.isNaN(b) ? 0 : Number.isNaN(a) ? 1 : Number.isNaN(b) ? -1 : (a - b) * dir;
  const out = [...items];
  if (s === 'relevance' && q) {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    const score = (t: Tender) => terms.reduce((n, term) => n + (t.title.toLowerCase().includes(term) ? 3 : 0) + (textOf(t).includes(term) ? 1 : 0), 0);
    return out.sort((a, b) => score(b) - score(a));
  }
  return out.sort((a, b) => {
    switch (s) {
      case 'newest': return nullsLast(ts(a.published_at ?? a.created_at), ts(b.published_at ?? b.created_at), -1);
      case 'value_desc': return nullsLast(a.value || NaN, b.value || NaN, -1);
      case 'value_asc': return nullsLast(a.value || NaN, b.value || NaN, 1);
      case 'emd_asc': return nullsLast(a.emd_amount ?? NaN, b.emd_amount ?? NaN, 1);
      default: return nullsLast(ts(a.bid_end_at), ts(b.bid_end_at), 1);
    }
  });
}

// ── Supabase query builder application (server) ────────────────────────────
// `query` is a PostgrestFilterBuilder on tm_tenders; typed loosely so this
// module stays client-safe.
export function applyFiltersToQuery(query: any, f: TenderFilters, now = new Date()): any {
  const pgArr = (a: string[]) => `{${a.map((x) => `"${x.replace(/"/g, '')}"`).join(',')}}`;
  const like = (s: string) => `%${s.replace(/[%_,().:"]/g, ' ')}%`;
  const q = (s: string) => `"${s}"`;
  const ors: string[] = [];
  const or = (g: string) => { ors.push(g); };
  if (f.src?.length) query = query.in('source_portal', f.src);
  if (f.xsrc?.length) query = query.not('source_portal', 'in', `(${f.xsrc.join(',')})`);
  if (f.tfe) query = query.eq('tender_fee_exempt_mse', true);
  if (f.res) or('awarded_value.not.is.null,l1_value.not.is.null');
  if (f.make) query = query.overlaps('approved_makes', pgArr([f.make]));
  if (f.sec?.length) query = query.in('sector', f.sec);
  if (f.org) or(`organisation.ilike.${like(f.org)},buyer.ilike.${like(f.org)},department.ilike.${like(f.org)},ministry.ilike.${like(f.org)}`);
  if (f.cat?.length) query = query.in('procurement_category', f.cat);
  if (f.type?.length) query = query.in('procurement_type', f.type);
  if (f.st?.length) query = query.in('state', f.st);
  if (f.site?.length) or(`site_state.in.(${f.site.join(',')}),and(site_state.is.null,state.in.(${f.site.join(',')}))`);
  if (f.city) or(`city.ilike.${like(f.city)},site_location.ilike.${like(f.city)}`);
  if (f.proc?.length) query = query.overlaps('process_tags', pgArr(f.proc));
  if (f.mat?.length) query = query.overlaps('materials', pgArr(f.mat));
  if (f.ind?.length) query = query.in('industry', f.ind);
  const unk = f.vu !== false;
  if (f.vmin || f.vmax) {
    const range = [f.vmin ? `value.gte.${f.vmin}` : '', f.vmax ? `value.lte.${f.vmax}` : ''].filter(Boolean);
    const inRange = range.length > 1 ? `and(${range.join(',')})` : range[0];
    or(unk ? `${inRange},value.is.null,value.eq.0` : inRange);
  }
  if (f.emax) or(unk ? `emd_amount.lte.${f.emax},emd_amount.is.null` : `emd_amount.lte.${f.emax}`);
  if (f.mse) query = query.eq('emd_exempt_mse', true);
  if (f.msr) query = query.eq('mse_relaxation', true);
  if (f.sur) query = query.eq('startup_relaxation', true);
  if (f.mii?.length) query = query.in('ppp_mii', f.mii);
  if (f.bs?.length) query = query.in('bid_system', f.bs);
  if (f.ra === true) query = query.eq('reverse_auction', true);
  if (f.ra === false) or('reverse_auction.is.null,reverse_auction.eq.false');
  if (f.jv) query = query.eq('jv_allowed', true);
  if (f.cert?.length) query = query.overlaps('required_certifications', pgArr(f.cert));
  if (f.drw) query = query.eq('drawings_availability', 'on_portal');
  const iso = (d: Date) => d.toISOString();
  if (f.cw) query = query.gte('bid_end_at', iso(now)).lte('bid_end_at', iso(new Date(now.getTime() + f.cw * 86_400_000)));
  if (f.cfrom) query = query.gte('bid_end_at', `${f.cfrom}T00:00:00+05:30`);
  if (f.cto) query = query.lte('bid_end_at', `${f.cto}T23:59:59+05:30`);
  if (f.pw) query = query.gte('published_at', iso(new Date(now.getTime() - f.pw * 86_400_000)));
  if (f.life?.length) {
    const parts: string[] = [];
    const nowIso = iso(now);
    for (const l of f.life) {
      if (l === 'open') parts.push(`and(lifecycle.eq.open,or(bid_end_at.is.null,bid_end_at.gte.${q(nowIso)}))`);
      else if (l === 'under_evaluation') parts.push('lifecycle.eq.under_evaluation', `and(lifecycle.eq.open,bid_end_at.lt.${q(nowIso)})`);
      else parts.push(`lifecycle.eq.${l}`);
    }
    or(parts.join(','));
  }
  if (f.onp) query = query.eq('bid_mode', 'on_platform');
  if (f.vb) query = query.eq('verified_buyer', true);
  if (f.tag?.length) or(`system_tags.ov.{${f.tag.join(",")}},admin_tags.ov.{${f.tag.join(",")}}`);
  if (ors.length === 1) query = query.or(ors[0]);
  else if (ors.length > 1) query = query.or(`and(${ors.map((g) => `or(${g})`).join(',')})`);
  return query;
}

export function applySortToQuery(query: any, sort: Sort = 'closing') {
  switch (sort) {
    case 'newest': return query.order('published_at', { ascending: false, nullsFirst: false });
    case 'value_desc': return query.order('value', { ascending: false, nullsFirst: false });
    case 'value_asc': return query.order('value', { ascending: true, nullsFirst: false });
    case 'emd_asc': return query.order('emd_amount', { ascending: true, nullsFirst: false });
    default: return query.order('bid_end_at', { ascending: true, nullsFirst: false });
  }
}
