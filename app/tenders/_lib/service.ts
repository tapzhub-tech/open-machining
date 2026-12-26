// Business operations for /tenders. Every operation checks permissions itself,
// so the single RPC route (server) and demo mode (browser) share one rule set.

import type {
  AuditRow, Bid, Capability, Corrigendum, CrawlRun, Interest, Invite, MatchRow, Outreach, PipelineItem, Principal,
  PrivateInfo, Profile, Question, Role, SavedSearch, Tender, TenderDocument, TenderItem,
} from './types';
import { BUYER_ROLES, VENDOR_ROLES, roleOf } from './types';
import { type Repo, RepoError, isPublicTender } from './repo';
import { type TenderFilters, PAGE_SIZE, effectiveLifecycle, parseFilters } from './filters';
import { completeness, matchTender, type MatchResult } from './match';
import {
  BID_SYSTEMS, BIDDER_TYPES, CATEGORIES, CERTIFICATIONS, DRAWINGS, INDUSTRIES, INTEREST_KINDS, MATERIALS, MII_OPTIONS,
  MSME_CATEGORIES, PIPELINE_STAGES, PORTALS, PROCESSES, PROCUREMENT_TYPES, REASON_CODES, REGISTRATIONS, SECTORS, STATES,
  TEAMING_ROLES, prepareTenderWrite, stateName, familyOf as familyOfProc,
} from './taxonomy';
import { formatDateTime, formatINR } from './format';

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export interface StorageAdapter {
  uploadUrl(path: string): Promise<{ url: string; token: string }>;
  downloadUrl(path: string): Promise<string>;
}

export interface AiAdapter {
  analyse(input: { pdfBase64: string; title: string; tenderTitle: string }): Promise<import('./types').AiSummary>;
}
export interface Mailer {
  send(to: string, subject: string, text: string): Promise<boolean>;
}

export interface Ctx {
  repo: Repo;
  principal: Principal;
  now: number;
  demo?: boolean;
  govtDomains?: string[];
  storage?: StorageAdapter & { download?(path: string): Promise<ArrayBuffer> };
  ai?: AiAdapter;
  mailer?: Mailer;
}

// ── helpers ────────────────────────────────────────────────────────────────
export const vocab = (o: { value: string }[]) => o.map((x) => x.value);
export const V = {
  portal: vocab(PORTALS), sector: vocab(SECTORS), cat: vocab(CATEGORIES), type: vocab(PROCUREMENT_TYPES),
  bs: vocab(BID_SYSTEMS), mii: vocab(MII_OPTIONS), ind: vocab(INDUSTRIES), drw: vocab(DRAWINGS), bidder: vocab(BIDDER_TYPES),
  proc: vocab(PROCESSES), mat: vocab(MATERIALS), cert: vocab(CERTIFICATIONS), reg: vocab(REGISTRATIONS), state: vocab(STATES),
  msme: vocab(MSME_CATEGORIES), team: vocab(TEAMING_ROLES), stage: vocab(PIPELINE_STAGES), reason: vocab(REASON_CODES),
  interest: vocab(INTEREST_KINDS),
};

export const str = (v: unknown, max = 500) => {
  const s = typeof v === 'string' ? v.trim() : v === null || v === undefined ? '' : String(v).trim();
  return s ? s.slice(0, max) : null;
};
export const num = (v: unknown) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
};
export const int = (v: unknown) => {
  const n = num(v);
  return n === null ? null : Math.round(n);
};
export const bool = (v: unknown) => (v === true || v === 'true' || v === 'yes' ? true : v === false || v === 'false' || v === 'no' ? false : null);
export const oneOf = (v: unknown, list: string[]) => (typeof v === 'string' && list.includes(v) ? v : null);
export const listOf = (v: unknown, list?: string[], max = 30) => {
  const arr = Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[;,]/) : [];
  const out = arr.map((x) => String(x).trim()).filter(Boolean);
  return Array.from(new Set(list ? out.filter((x) => list.includes(x)) : out.map((x) => x.slice(0, 60)))).slice(0, max);
};
export const date = (v: unknown) => {
  const s = str(v, 40);
  if (!s) return null;
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T23:59:00+05:30` : s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};
export const isUrl = (v: string | null) => !!v && /^https?:\/\/[^\s]+$/i.test(v);

export function deny(status: number, msg: string): never {
  throw new HttpError(status, msg);
}

export function userOf(ctx: Ctx) {
  if (ctx.principal.kind !== 'user') deny(401, 'Sign in required');
  return ctx.principal;
}
export function profileOf(ctx: Ctx, roles?: Role[]): Profile {
  const u = userOf(ctx);
  if (!u.profile) deny(403, 'Complete your profile first');
  if (roles && !roles.includes(u.profile.role)) deny(403, 'Not available for your role');
  return u.profile;
}
export const isAdmin = (ctx: Ctx) => roleOf(ctx.principal) === 'admin';
export function requireAdmin(ctx: Ctx) {
  if (!isAdmin(ctx)) deny(403, 'Admin only');
}
const actorId = (ctx: Ctx) => (ctx.principal.kind === 'user' ? ctx.principal.userId : null);
const actorLabel = (ctx: Ctx) =>
  ctx.principal.kind === 'admin' ? 'admin' : ctx.principal.kind === 'user' ? `${ctx.principal.profile?.role ?? 'user'}:${ctx.principal.email}` : 'anon';

export async function audit(ctx: Ctx, action: string, entity: string, entityId: string | null, detail: Record<string, unknown> = {}) {
  try {
    await ctx.repo.insert<AuditRow>('audit', { actor_id: actorId(ctx), actor_label: actorLabel(ctx), action, entity, entity_id: entityId, detail, at: new Date(ctx.now).toISOString() });
  } catch (e) {
    console.warn('[tenders] audit failed', e);
  }
}

export async function myCapability(ctx: Ctx): Promise<Capability | null> {
  if (ctx.principal.kind !== 'user') return null;
  return (await ctx.repo.list<Capability>('capabilities', { eq: { owner_id: ctx.principal.userId }, limit: 1 }))[0] ?? null;
}

// Official tender links must point at a government / PSU procurement portal.
const OFFICIAL_LINK_RE = /^https?:\/\/([a-z0-9-]+\.)*(gov\.in|nic\.in|gem\.gov\.in|eprocure\.gov\.in|ireps\.gov\.in|nprocure\.com|coalindia\.in|ongc\.co\.in|ntpc\.co\.in|sailtenders\.co\.in|powergrid\.in|bhel\.(com|in)|bel-india\.in|hal-india\.co\.in|iocl\.com|drdo\.gov\.in|isro\.gov\.in)(\/|$)/i;
// Security classification markings that must never be listed.
const CLASSIFIED_RE = /\b(top\s+secret|secret|restricted|confidential)\b/i;
const sameOrg = (a?: string | null, b?: string | null) => {
  const n = (x?: string | null) => (x ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return !!n(a) && !!n(b) && (n(a).includes(n(b)) || n(b).includes(n(a)));
};
function assertNotClassified(t: Partial<Tender>) {
  const text = [t.title, t.description, ...(t.items ?? []).map((i) => i.description)].filter(Boolean).join(' ');
  if (CLASSIFIED_RE.test(text)) deny(400, 'Remove security classification markings (SECRET / RESTRICTED / CONFIDENTIAL). Classified tenders cannot be listed.');
}
/** Required fields for a live (non-draft) tender. */
export function assertPublishable(t: Partial<Tender>, now: number) {
  if (!t.title) deny(400, 'Title is required');
  if (!t.bid_end_at) deny(400, 'Bid end date is required');
  if (new Date(t.bid_end_at).getTime() <= now) deny(400, 'Bid end must be in the future');
  if (t.bid_mode === 'on_platform' || t.source_portal === 'private') {
    if (!t.procurement_category) deny(400, 'Choose a category');
    if (!t.items?.length) deny(400, 'Add at least one line item');
    if (!t.state) deny(400, 'Delivery state is required');
  } else if (!t.portal_tender_id || !t.source_url || !t.organisation) deny(400, 'Official tender ID, official link and organisation are required');
}
/** Can this viewer download a non-public document of this tender? */
function canSeeDocs(owner: boolean, t: Tender, cap: Capability | null, invite: Invite | null) {
  if (owner) return true;
  if (!cap) return false;
  return t.visibility !== 'invite_only' || !!invite;
}

const isOwner = (ctx: Ctx, t: Tender) => ctx.principal.kind === 'user' && !!t.posted_by && t.posted_by === ctx.principal.userId;
const closed = (ctx: Ctx, t: Tender) => !!t.bid_end_at && new Date(t.bid_end_at).getTime() <= ctx.now;

async function invitedTo(ctx: Ctx, t: Tender, cap?: Capability | null) {
  const c = cap ?? (await myCapability(ctx));
  if (!c) return null;
  return (await ctx.repo.list<Invite>('invites', { eq: { tender_id: t.id, profile_id: c.id }, limit: 1 }))[0] ?? null;
}

/** Load a tender the caller may see, or 404. */
export async function loadTender(ctx: Ctx, id: string): Promise<{ t: Tender; owner: boolean; invite: Invite | null; cap: Capability | null }> {
  const t = await ctx.repo.get<Tender>('tenders', id);
  if (!t) deny(404, 'Tender not found');
  const owner = isOwner(ctx, t) || isAdmin(ctx);
  const cap = await myCapability(ctx);
  const invite = t.visibility === 'invite_only' ? await invitedTo(ctx, t, cap) : null;
  if (owner) return { t, owner, invite, cap };
  if (t.moderation_status !== 'approved' || t.lifecycle === 'draft') deny(404, 'Tender not found');
  if (t.visibility === 'invite_only' && !invite) deny(404, 'Tender not found');
  return { t, owner, invite, cap };
}

// Capability fields visible outside owner/admin.
export function maskCapability(c: Capability, viewer: { role: Role | null; verified: boolean }) {
  const buyerView = viewer.role === 'admin' || (viewer.verified && (viewer.role === 'govt_buyer' || viewer.role === 'private_buyer'));
  const contact = viewer.role === 'admin' || (buyerView && c.allow_buyer_contact);
  return {
    id: c.id,
    kind: c.kind,
    name: buyerView ? c.display_name : c.public_alias,
    public_alias: c.public_alias,
    msme_category: c.msme_category,
    owner_category: c.owner_category,
    dpiit_startup: c.dpiit_startup,
    year_established: c.year_established,
    state: c.state,
    city: c.city,
    states_served: c.states_served,
    pan_india: c.pan_india,
    processes: c.processes,
    materials: c.materials,
    max_part_size_mm: c.max_part_size_mm,
    best_tolerance_mm: c.best_tolerance_mm,
    machines: c.machines.map((m) => ({ type: m.type, envelope: m.envelope, axes: m.axes })),
    certifications: c.certifications,
    registrations: c.registrations,
    contractor_classes: c.contractor_classes.map((k) => ({ authority: k.authority, class: k.class })),
    teaming_roles: c.teaming_roles,
    spare_capacity_note: c.spare_capacity_note,
    verification_level: c.verification_level,
    last_verified_at: c.last_verified_at,
    allow_buyer_contact: c.allow_buyer_contact,
    contact: contact ? { email: c.contact_email, phone: c.contact_phone, whatsapp: c.whatsapp_opt_in ? c.whatsapp_number : null } : null,
  };
}
export type PublicVendor = ReturnType<typeof maskCapability>;

export function viewerOf(ctx: Ctx) {
  const role = roleOf(ctx.principal);
  const p = ctx.principal.kind === 'user' ? ctx.principal.profile : null;
  return { role, verified: role === 'admin' || p?.verification_status === 'domain_verified' || p?.verification_status === 'admin_verified' };
}

// ── tender input sanitising ────────────────────────────────────────────────
function cleanItems(v: unknown): TenderItem[] {
  if (!Array.isArray(v)) return [];
  return v
    .slice(0, 200)
    .map((i: any, idx) => ({
      line_no: int(i?.line_no) ?? idx + 1,
      description: str(i?.description, 500) ?? '',
      part_no: str(i?.part_no, 80),
      drawing_no: str(i?.drawing_no, 80),
      material: str(i?.material, 80),
      qty: num(i?.qty),
      unit: str(i?.unit, 20),
    }))
    .filter((i) => i.description);
}
function cleanDocs(v: unknown): TenderDocument[] {
  if (!Array.isArray(v)) return [];
  return v
    .slice(0, 30)
    .map((d: any) => ({
      kind: str(d?.kind, 30) ?? 'other',
      title: str(d?.title, 200) ?? 'Document',
      url: isUrl(str(d?.url, 1000)) ? str(d?.url, 1000) : null,
      storage_path: str(d?.storage_path, 300),
      access: oneOf(d?.access, ['public', 'bidders', 'invited']) as TenderDocument['access'] ?? 'public',
    }))
    .filter((d) => d.url || d.storage_path);
}

/** Whitelisted, typed tender fields from untrusted input. Only keys present in input are returned. */
export function cleanTenderInput(input: Record<string, any>): Partial<Tender> {
  const out: Record<string, any> = {};
  const set = (k: string, fn: (v: any) => any) => {
    if (k in input) out[k] = fn(input[k]);
  };
  set('source_portal', (v) => oneOf(v, V.portal));
  for (const k of ['source_portal_name', 'portal_tender_id', 'reference_no', 'ministry', 'organisation', 'department', 'city', 'site_location', 'quantity_summary', 'contractor_class_required', 'l1_bidder', 'awarded_to'])
    set(k, (v) => str(v, 200));
  set('title', (v) => str(v, 300));
  set('buyer', (v) => str(v, 200));
  set('description', (v) => str(v, 5000));
  set('elig_similar_work', (v) => str(v, 1000));
  for (const k of ['source_url', 'result_source_url']) set(k, (v) => (isUrl(str(v, 1000)) ? str(v, 1000) : null));
  set('sector', (v) => oneOf(v, V.sector) ?? 'Government');
  for (const k of ['state', 'site_state']) set(k, (v) => oneOf(v, V.state));
  set('procurement_category', (v) => oneOf(v, V.cat));
  set('procurement_type', (v) => oneOf(v, V.type));
  set('bid_system', (v) => oneOf(v, V.bs));
  set('evaluation_method', (v) => oneOf(v, ['l1', 'qcbs', 'other']));
  set('ppp_mii', (v) => oneOf(v, V.mii));
  set('industry', (v) => oneOf(v, V.ind));
  set('drawings_availability', (v) => oneOf(v, V.drw));
  set('bidder_type', (v) => oneOf(v, V.bidder));
  set('process_tags', (v) => listOf(v, V.proc));
  set('materials', (v) => listOf(v, V.mat));
  set('required_certifications', (v) => listOf(v, V.cert));
  set('required_registrations', (v) => listOf(v, V.reg));
  for (const k of ['value', 'emd_amount', 'tender_fee', 'pbg_pct', 'elig_min_avg_turnover', 'elig_similar_work_min_value', 'l1_value', 'awarded_value'])
    set(k, num);
  for (const k of ['elig_min_experience_years', 'delivery_period_days', 'bidder_count']) set(k, int);
  for (const k of ['reverse_auction', 'emd_exempt_mse', 'tender_fee_exempt_mse', 'mse_relaxation', 'startup_relaxation', 'mse_purchase_preference', 'jv_allowed'])
    set(k, bool);
  for (const k of ['published_at', 'prebid_at', 'bid_end_at', 'bid_opening_at']) set(k, date);
  set('award_date', (v) => date(v)?.slice(0, 10) ?? null);
  set('items', cleanItems);
  set('documents', cleanDocs);
  set('visibility', (v) => oneOf(v, ['public', 'invite_only']) ?? 'public');
  return out as Partial<Tender>;
}

export const TENDER_DEFAULTS: Partial<Tender> = {
  sector: 'Government', process_tags: [], materials: [], system_tags: [], admin_tags: [], required_certifications: [],
  required_registrations: [], items: [], documents: [], lifecycle: 'open', visibility: 'public', moderation_status: 'approved',
  bid_mode: 'official_portal', corrigendum_count: 0, view_count: 0,
};

// Fields whose change produces a corrigendum, with "critical" rules.
const DIFF_FIELDS: { field: keyof Tender; label: string; critical?: (o: any, n: any) => boolean; fmt?: (v: any) => string }[] = [
  { field: 'bid_end_at', label: 'Bid end', critical: (o, n) => !!o && !!n && new Date(n) < new Date(o), fmt: (v) => formatDateTime(v) },
  { field: 'bid_opening_at', label: 'Bid opening', fmt: (v) => formatDateTime(v) },
  { field: 'prebid_at', label: 'Pre-bid meeting', fmt: (v) => formatDateTime(v) },
  { field: 'value', label: 'Estimated value', fmt: (v) => formatINR(v, 'Not stated') },
  { field: 'emd_amount', label: 'EMD', critical: (o, n) => (n ?? 0) > (o ?? 0), fmt: (v) => formatINR(v, 'Not stated') },
  { field: 'emd_exempt_mse', label: 'MSE EMD exemption', critical: (o, n) => o === true && n !== true },
  { field: 'elig_min_avg_turnover', label: 'Min. average turnover', critical: (o, n) => (n ?? 0) > (o ?? 0), fmt: (v) => formatINR(v, 'Not stated') },
  { field: 'elig_min_experience_years', label: 'Min. experience (years)', critical: (o, n) => (n ?? 0) > (o ?? 0) },
  { field: 'required_certifications', label: 'Required certifications', critical: (o, n) => (n ?? []).some((x: string) => !(o ?? []).includes(x)) },
  { field: 'required_registrations', label: 'Required registrations', critical: (o, n) => (n ?? []).some((x: string) => !(o ?? []).includes(x)) },
  { field: 'delivery_period_days', label: 'Delivery period (days)' },
  { field: 'title', label: 'Title' },
  { field: 'source_url', label: 'Official tender link', critical: () => true },
  { field: 'portal_tender_id', label: 'Official tender ID', critical: () => true },
  { field: 'quantity_summary', label: 'Quantity' },
];

export function diffTender(before: Tender, after: Partial<Tender>) {
  const changes: Corrigendum['changes'] = [];
  for (const d of DIFF_FIELDS) {
    if (!(d.field in after)) continue;
    const o = (before as any)[d.field] ?? null;
    const n = (after as any)[d.field] ?? null;
    if (JSON.stringify(o) === JSON.stringify(n)) continue;
    const show = (v: any) => (v === null || v === undefined || (Array.isArray(v) && !v.length) ? 'Not stated' : d.fmt ? d.fmt(v) : Array.isArray(v) ? v.join(', ') : String(v));
    changes.push({ field: String(d.field), label: d.label, old: show(o), new: show(n), critical: d.critical ? d.critical(o, n) : false });
  }
  if ('items' in after && JSON.stringify(before.items) !== JSON.stringify(after.items))
    changes.push({ field: 'items', label: 'Scope / items', old: `${before.items.length} line(s)`, new: `${(after.items ?? []).length} line(s)`, critical: false });
  if ('documents' in after && JSON.stringify(before.documents) !== JSON.stringify(after.documents))
    changes.push({ field: 'documents', label: 'Documents', old: `${before.documents.length} file(s)`, new: `${(after.documents ?? []).length} file(s)`, critical: false });
  return changes;
}

export async function writeCorrigendum(ctx: Ctx, t: Tender, changes: Corrigendum['changes'], origin: Corrigendum['origin'], summary?: string) {
  if (!changes.length) return null;
  const seq = t.corrigendum_count + 1;
  const crit = changes.some((c) => c.critical);
  await ctx.repo.insert('corrigenda', {
    tender_id: t.id, seq, published_at: new Date(ctx.now).toISOString(), origin, created_by: actorLabel(ctx), changes,
    summary: summary ?? `${crit ? 'Critical change: ' : ''}${changes.map((c) => c.label).join(', ')} updated`,
  });
  return seq;
}

// ── matching helpers ───────────────────────────────────────────────────────
async function computeReach(ctx: Ctx, t: Tender) {
  const caps = await ctx.repo.list<Capability>('capabilities');
  const matched = caps
    .map((c) => ({ c, m: matchTender(t, c, { now: ctx.now, ignoreVisibility: true, ignorePrefilters: true }) }))
    .filter((x) => x.m && x.m.score >= 50 && x.m.verdict !== 'not_eligible');
  const by = (fn: (c: Capability) => string) => {
    const out: Record<string, number> = {};
    for (const { c } of matched) out[fn(c)] = (out[fn(c)] ?? 0) + 1;
    return out;
  };
  return {
    matched: matched.length,
    network: caps.length,
    mse: matched.filter(({ c }) => ['micro', 'small'].includes(c.msme_category)).length,
    women: matched.filter(({ c }) => c.owner_category.includes('women')).length,
    sc_st: matched.filter(({ c }) => c.owner_category.includes('sc_st')).length,
    startups: matched.filter(({ c }) => c.dpiit_startup).length,
    byState: by((c) => stateName(c.state) || 'Unknown'),
    byKind: by((c) => c.kind),
  };
}

function rankMatches(t: Tender, caps: Capability[], now: number, limit = 20) {
  return caps
    .map((c) => ({ c, m: matchTender(t, c, { now, ignoreVisibility: true, ignorePrefilters: true, forOthers: true }) as MatchResult }))
    .filter((x) => x.m.score >= 30)
    .sort((a, b) => b.m.score - a.m.score)
    .slice(0, limit);
}

export async function storeMatches(ctx: Ctx, t: Tender) {
  const caps = await ctx.repo.list<Capability>('capabilities');
  const existing = await ctx.repo.list<MatchRow>('matches', { eq: { tender_id: t.id } });
  const ranked = rankMatches(t, caps, ctx.now, 2000);
  for (const { c, m } of ranked) {
    const prev = existing.find((e) => e.profile_id === c.id);
    await ctx.repo.upsert('matches', {
      tender_id: t.id, profile_id: c.id, score: m.score, verdict: m.verdict, reasons: m.reasons, blockers: m.blockers,
      unknowns: m.unknowns, algo_version: m.algoVersion, computed_at: new Date(ctx.now).toISOString(), state: prev?.state ?? 'new',
    }, ['tender_id', 'profile_id']);
  }
  return ranked;
}

// ── ingestion (crawler, CSV, admin) ────────────────────────────────────────
export interface IngestResult { inserted: number; updated: number; corrigenda: number; errors: { row: number; error: string }[] }

/**
 * Upsert tenders on (source_portal, portal_tender_id). Existing rows only get
 * source-owned fields updated; a changed bid end writes a corrigendum.
 */
export async function ingestTenders(ctx: Ctx, rows: Record<string, any>[], channel: 'crawler' | 'csv' | 'manual'): Promise<IngestResult> {
  requireAdmin(ctx);
  const res: IngestResult = { inserted: 0, updated: 0, corrigenda: 0, errors: [] };
  const SOURCE_OWNED: (keyof Tender)[] = ['title', 'bid_end_at', 'bid_opening_at', 'published_at', 'quantity_summary', 'source_url', 'ministry', 'department', 'organisation', 'buyer', 'value', 'emd_amount', 'items', 'documents'];
  const cleaned = rows.map((r) => cleanTenderInput(r));
  // Prefetch existing rows in one query per portal.
  const existingByKey = new Map<string, Tender>();
  const portals = Array.from(new Set(cleaned.map((c) => c.source_portal).filter(Boolean))) as string[];
  for (const portal of portals) {
    const ids = cleaned.filter((c) => c.source_portal === portal && c.portal_tender_id).map((c) => c.portal_tender_id as string);
    for (let i = 0; i < ids.length; i += 100) {
      const found = await ctx.repo.list<Tender>('tenders', { eq: { source_portal: portal }, in: { portal_tender_id: ids.slice(i, i + 100) } });
      for (const t of found) existingByKey.set(`${portal}|${t.portal_tender_id}`, t);
    }
  }
  for (let i = 0; i < rows.length; i++) {
    try {
      const clean = cleaned[i];
      if (!clean.source_portal) throw new Error('source_portal is missing or unknown');
      if (!clean.portal_tender_id) throw new Error('portal_tender_id is required');
      if (!clean.title) throw new Error('title is required');
      clean.buyer = clean.buyer || clean.organisation || clean.ministry || 'Not stated';
      const existing = existingByKey.get(`${clean.source_portal}|${clean.portal_tender_id}`);
      const fetched = new Date(ctx.now).toISOString();
      if (!existing) {
        const row = prepareTenderWrite({ ...TENDER_DEFAULTS, ...clean, ingest_channel: channel, source_fetched_at: fetched } as Tender);
        const ins = await ctx.repo.insert<Tender>('tenders', row as any);
        existingByKey.set(`${clean.source_portal}|${clean.portal_tender_id}`, ins);
        res.inserted++;
      } else {
        const patch: Record<string, any> = { source_fetched_at: fetched };
        for (const k of SOURCE_OWNED) if (k in clean && (clean as any)[k] !== null && (clean as any)[k] !== undefined) patch[k] = (clean as any)[k];
        const istDay = (x?: string | null) => (x ? new Date(new Date(x).getTime() + 19_800_000).toISOString().slice(0, 10) : null);
        for (const k of ['bid_end_at', 'bid_opening_at', 'published_at'] as const) {
          const nv = patch[k], ov = (existing as any)[k];
          if (nv && ov && istDay(nv) === istDay(ov) && (/T18:29:00/.test(new Date(nv).toISOString()) || Math.abs(new Date(nv).getTime() - new Date(ov).getTime()) < 60_000)) patch[k] = ov;
        }
        const changes = diffTender(existing, patch).filter((c) => ['bid_end_at', 'bid_opening_at', 'value', 'emd_amount'].includes(c.field));
        if (changes.length && existing.lifecycle === 'open') {
          const seq = await writeCorrigendum(ctx, existing, changes, channel === 'crawler' ? 'crawler' : 'manual',
            changes.map((c) => `${c.label} changed ${c.old} → ${c.new}`).join('; '));
          if (seq) { patch.corrigendum_count = seq; res.corrigenda++; }
          if (patch.bid_end_at && existing.bid_end_at && new Date(patch.bid_end_at) > new Date(existing.bid_end_at))
            patch.bid_end_extensions = (existing.bid_end_extensions ?? 0) + 1;
        }
        const upd = await ctx.repo.update<Tender>('tenders', existing.id, prepareTenderWrite({ ...existing, ...patch }) as any);
        existingByKey.set(`${clean.source_portal}|${clean.portal_tender_id}`, upd);
        res.updated++;
      }
    } catch (e: any) {
      res.errors.push({ row: i + 1, error: e?.message ?? String(e) });
    }
  }
  if (res.inserted || res.updated) await audit(ctx, `ingest.${channel}`, 'tender', null, { inserted: res.inserted, updated: res.updated, corrigenda: res.corrigenda, errors: res.errors.length });
  return res;
}

// ── operations ─────────────────────────────────────────────────────────────
type Op = (ctx: Ctx, input: any) => Promise<any>;

export const ops: Record<string, Op> = {
  // ── public ──
  async search(ctx, input: { query?: string; filters?: TenderFilters; defaults?: Partial<TenderFilters> }) {
    const f = input.filters ?? parseFilters(new URLSearchParams(input.query ?? ''), input.defaults ?? { life: ['open'] });
    const page = Math.max(1, f.page ?? 1);
    return ctx.repo.searchTenders(f, { publicOnly: true, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE });
  },

  async getTender(ctx, { id }: { id: string }) {
    const { t, owner, invite, cap } = await loadTender(ctx, id);
    const corrigenda = (await ctx.repo.list<Corrigendum>('corrigenda', { eq: { tender_id: t.id }, order: { col: 'seq', asc: false } }));
    const role = roleOf(ctx.principal);
    const isVendor = !!role && VENDOR_ROLES.includes(role);
    let questions: Question[] = [];
    if (t.bid_mode === 'on_platform') {
      const all = await ctx.repo.list<Question>('questions', { eq: { tender_id: t.id }, order: { col: 'created_at', asc: true } });
      const uid = ctx.principal.kind === 'user' ? ctx.principal.userId : null;
      questions = owner ? all : isVendor ? all.filter((q) => q.asked_by === uid || (q.answer && q.visibility === 'all_bidders')) : [];
      if (!owner) questions = questions.map((q) => ({ ...q, asked_by: q.asked_by === uid ? 'you' : 'another bidder' }));
    }
    const myBid = cap ? (await ctx.repo.list<Bid>('bids', { eq: { tender_id: t.id, profile_id: cap.id }, limit: 1 }))[0] ?? null : null;
    const myPipeline = ctx.principal.kind === 'user'
      ? (await ctx.repo.list<PipelineItem>('pipeline', { eq: { user_id: ctx.principal.userId, tender_id: t.id }, limit: 1 }))[0] ?? null
      : null;
    const fit = cap ? matchTender(t, cap, { now: ctx.now, ignorePrefilters: true }) : null;
    if (!canSeeDocs(owner, t, cap, invite)) t.documents = t.documents.map((d) => (d.access && d.access !== 'public' ? { ...d, url: null, storage_path: d.storage_path ? 'restricted' : null } : d));
    const canQuote = t.bid_mode === 'on_platform' && isVendor && !!cap && effectiveLifecycle(t, ctx.now) === 'open' && (t.visibility === 'public' || !!invite);
    if (invite && invite.status === 'invited') await ctx.repo.update('invites', invite.id, { status: 'viewed' });
    return { tender: t, corrigenda, questions, myBid, myPipeline, fit, canQuote, isOwner: owner, invited: !!invite, hasCapability: !!cap };
  },

  async trackView(ctx, { id }: { id: string }) {
    const t = await ctx.repo.get<Tender>('tenders', id);
    if (t && isOwner(ctx, t)) return { ok: true, counted: false }; // the buyer's own visits don't count
    if (t && isPublicTender(t)) await ctx.repo.update('tenders', id, { view_count: (t.view_count ?? 0) + 1 });
    return { ok: true };
  },

  async networkCapacity(ctx, { id }: { id: string }) {
    const { t } = await loadTender(ctx, id);
    const r = await computeReach(ctx, t);
    return { matched: r.matched, network: r.network, mse: r.mse };
  },

  async searchVendors(ctx, f: { q?: string; proc?: string[]; mat?: string[]; st?: string[]; msme?: string[]; own?: string[]; startup?: boolean; cert?: string[]; reg?: string[]; ver?: string[]; kind?: string; role?: string; for?: string }) {
    let caps = (await ctx.repo.list<Capability>('capabilities')).filter((c) => c.public_listing || isAdmin(ctx));
    const has = (a: string[], b?: string[]) => !b?.length || a.some((x) => b.includes(x));
    caps = caps.filter((c) =>
      (!f.own?.length || f.own.every((o) => c.owner_category.includes(o))) &&
      has(c.processes, f.proc) && has(c.materials, f.mat) && (!f.st?.length || (!!c.state && f.st.includes(c.state)) || c.states_served.some((s) => f.st!.includes(s)) || c.pan_india) &&
      (!f.msme?.length || f.msme.includes(c.msme_category)) && (!f.startup || c.dpiit_startup) &&
      has(c.certifications.filter((x) => !x.valid_till || new Date(x.valid_till).getTime() >= ctx.now).map((x) => x.code), f.cert) && has(c.registrations, f.reg) && (!f.ver?.length || f.ver.includes(c.verification_level)) &&
      (!f.kind || c.kind === f.kind) && (!f.role || c.teaming_roles.includes(f.role)) &&
      (!f.q || `${c.public_alias} ${viewerOf(ctx).verified && roleOf(ctx.principal) !== 'manufacturer' && roleOf(ctx.principal) !== 'contractor' ? `${c.display_name} ${c.legal_name ?? ''}` : ''} ${c.city ?? ''} ${c.processes.join(' ')}`.toLowerCase().includes(f.q.toLowerCase())));
    const viewer = viewerOf(ctx);
    let forTender: Tender | null = null;
    if (f.for) forTender = (await loadTender(ctx, f.for).catch(() => null))?.t ?? null;
    const own = await myCapability(ctx);
    if (own) caps = caps.filter((c) => c.id !== own.id);
    const role = roleOf(ctx.principal);
    // Subcontract mode: a vendor looking for partners scores shops only on the processes being
    // subcontracted (the shop is not the bidder, so the tender's eligibility rules don't apply).
    let scoreTender = forTender;
    if (forTender && role && VENDOR_ROLES.includes(role)) {
      const procs = f.proc?.length ? f.proc : forTender.process_tags.filter((p) => familyOfProc(p) !== 'Works & services');
      scoreTender = { ...forTender, process_tags: procs, procurement_category: 'job_work', elig_min_avg_turnover: null, elig_min_experience_years: null, elig_similar_work_min_value: null, required_registrations: [], contractor_class_required: null, bidder_type: null, value: null };
    }
    const rows = caps.map((c) => ({ vendor: maskCapability(c, viewer), match: scoreTender ? matchTender(scoreTender, c, { now: ctx.now, ignorePrefilters: true, ignoreVisibility: true, forOthers: true }) : null }));
    rows.sort((a, b) => (b.match?.score ?? 0) - (a.match?.score ?? 0) || a.vendor.public_alias.localeCompare(b.vendor.public_alias));
    return { items: rows, total: rows.length, forTender: forTender ? { id: forTender.id, title: forTender.title } : null };
  },

  async getVendor(ctx, { id }: { id: string }) {
    const c = await ctx.repo.get<Capability>('capabilities', id);
    if (!c || (!c.public_listing && !isAdmin(ctx))) deny(404, 'Vendor not found');
    return { vendor: maskCapability(c, viewerOf(ctx)) };
  },

  // ── me ──
  async me(ctx) {
    if (ctx.principal.kind === 'admin') return { admin: true, profile: null, capability: null };
    if (ctx.principal.kind !== 'user') return { profile: null, capability: null };
    return { profile: ctx.principal.profile, capability: await myCapability(ctx), email: ctx.principal.email };
  },

  async saveProfile(ctx, input: Record<string, any>) {
    const u = userOf(ctx);
    const existing = u.profile;
    const role = existing?.role ?? (oneOf(input.role, ['govt_buyer', 'private_buyer', 'manufacturer', 'contractor']) as Role | null);
    if (!role) deny(400, 'Choose your role');
    if (!existing && !input.consent) deny(400, 'Please accept the privacy notice');
    const full_name = str(input.full_name, 120);
    if (!full_name) deny(400, 'Name is required');
    const domain = u.email.split('@')[1]?.toLowerCase() ?? '';
    const govtOk = (ctx.govtDomains ?? ['gov.in', 'nic.in']).some((d) => domain === d || domain.endsWith(`.${d}`));
    const row: Record<string, any> = {
      id: u.userId, role, full_name, email: u.email,
      phone: str(input.phone, 20), whatsapp_number: str(input.whatsapp_number, 20)?.replace(/\D/g, '') || null,
      whatsapp_opt_in: !!input.whatsapp_opt_in, org_name: str(input.org_name, 200), designation: str(input.designation, 120),
    };
    if (!existing) {
      row.consent_at = new Date(ctx.now).toISOString();
      row.verification_status = role === 'govt_buyer' && govtOk ? 'domain_verified' : 'pending';
    }
    const saved = await ctx.repo.upsert<Profile>('profiles', row, ['id']);
    await audit(ctx, existing ? 'profile.update' : 'profile.create', 'profile', u.userId, { role });
    return { profile: saved };
  },

  async saveCapability(ctx, input: Record<string, any>) {
    const p = profileOf(ctx, VENDOR_ROLES);
    const existing = await myCapability(ctx);
    // Partial saves merge with the stored profile instead of wiping unspecified fields.
    if (existing) input = { ...existing, ...Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)) };
    const kind = p.role as 'manufacturer' | 'contractor';
    const state = oneOf(input.state, V.state);
    const city = str(input.city, 80);
    const certs = Array.isArray(input.certifications)
      ? input.certifications.map((c: any) => ({ code: oneOf(c?.code, V.cert), valid_till: date(c?.valid_till)?.slice(0, 10) ?? null, verified: existing?.certifications.find((e) => e.code === c?.code)?.verified ?? false })).filter((c: any) => c.code)
      : existing?.certifications ?? [];
    const row: Record<string, any> = {
      owner_id: p.id, kind,
      display_name: str(input.display_name, 200) ?? p.org_name ?? p.full_name,
      public_alias: str(input.public_alias, 200) ?? `${kind === 'manufacturer' ? 'Manufacturing unit' : 'Contractor'}${city ? `, ${city}` : ''}${state ? ` (${state})` : ''}`,
      legal_name: str(input.legal_name, 200), gstin: str(input.gstin, 15)?.toUpperCase() ?? null, udyam_no: str(input.udyam_no, 30),
      msme_category: oneOf(input.msme_category, V.msme) ?? 'unknown', owner_category: listOf(input.owner_category, ['women', 'sc_st']),
      dpiit_startup: !!input.dpiit_startup, year_established: int(input.year_established), state, city,
      states_served: listOf(input.states_served, V.state, 36), pan_india: !!input.pan_india,
      processes: listOf(input.processes, V.proc, 60), materials: listOf(input.materials, V.mat),
      max_part_size_mm: num(input.max_part_size_mm), best_tolerance_mm: num(input.best_tolerance_mm),
      machines: Array.isArray(input.machines) ? input.machines.slice(0, 50).map((m: any) => ({ type: str(m?.type, 60) ?? '', count: int(m?.count) ?? 1, envelope: str(m?.envelope, 60), axes: int(m?.axes) })).filter((m: any) => m.type) : existing?.machines ?? [],
      certifications: certs, registrations: listOf(input.registrations, V.reg),
      contractor_classes: Array.isArray(input.contractor_classes) ? input.contractor_classes.slice(0, 10).map((k: any) => ({ authority: str(k?.authority, 80) ?? '', class: str(k?.class, 40) ?? '', value_limit: num(k?.value_limit) })).filter((k: any) => k.authority || k.class) : existing?.contractor_classes ?? [],
      largest_similar_work_value: num(input.largest_similar_work_value), peak_workforce: int(input.peak_workforce),
      avg_turnover_3y: num(input.avg_turnover_3y), min_order_value: num(input.min_order_value), max_order_value: num(input.max_order_value),
      tender_categories: listOf(input.tender_categories, V.cat), exclude_keywords: listOf(input.exclude_keywords).map((k) => k.toLowerCase()).slice(0, 20),
      teaming_roles: listOf(input.teaming_roles, V.team), spare_capacity_note: str(input.spare_capacity_note, 300),
      contact_email: str(input.contact_email, 120) ?? p.email, contact_phone: str(input.contact_phone, 20) ?? p.phone ?? null,
      whatsapp_number: str(input.whatsapp_number, 20)?.replace(/\D/g, '') || p.whatsapp_number || null,
      whatsapp_opt_in: !!input.whatsapp_opt_in, allow_buyer_contact: !!input.allow_buyer_contact,
      public_listing: input.public_listing === undefined ? true : !!input.public_listing,
    };
    row.completeness = completeness(row as Capability).pct;
    const saved = existing
      ? await ctx.repo.update<Capability>('capabilities', existing.id, row)
      : await ctx.repo.insert<Capability>('capabilities', { ...row, verification_level: 'self_declared', managed_by_admin: false });
    await audit(ctx, existing ? 'capability.update' : 'capability.create', 'capability', saved.id);
    return { capability: saved };
  },

  async feed(ctx, input: { minScore?: number; includeDismissed?: boolean; markSeen?: boolean }) {
    const p = profileOf(ctx, VENDOR_ROLES);
    const cap = await myCapability(ctx);
    if (!cap) return { needsProfile: true, items: [], invited: [], newCount: 0 };
    const { items: open } = await ctx.repo.searchTenders({ life: ['open'] }, { publicOnly: true, limit: 1500, offset: 0 });
    const invites = await ctx.repo.list<Invite>('invites', { eq: { profile_id: cap.id } });
    const invitedTenders: Tender[] = [];
    for (const inv of invites) {
      const t = await ctx.repo.get<Tender>('tenders', inv.tender_id);
      if (t && t.moderation_status === 'approved' && t.lifecycle !== 'draft') invitedTenders.push(t);
    }
    const states = await ctx.repo.list<MatchRow>('matches', { eq: { profile_id: cap.id } });
    const all = new Map<string, Tender>();
    for (const t of [...open, ...invitedTenders]) all.set(t.id, t);
    const minScore = input.minScore ?? 40;
    const lastSeen = p.last_feed_seen_at ? new Date(p.last_feed_seen_at).getTime() : 0;
    const rows = Array.from(all.values())
      .map((t) => {
        const invited = invites.some((i) => i.tender_id === t.id);
        const m = matchTender(t, cap, { now: ctx.now, invited });
        const st = states.find((s) => s.tender_id === t.id);
        const isNew = new Date(t.published_at ?? t.created_at ?? 0).getTime() > lastSeen;
        return m ? { tender: t, match: m, invited, state: st?.state ?? 'new', isNew } : null;
      })
      .filter((x): x is NonNullable<typeof x> => !!x && (x.invited || x.match.score >= minScore) && (input.includeDismissed || x.state !== 'dismissed'))
      .sort((a, b) => Number(b.invited) - Number(a.invited) || b.match.score - a.match.score || (a.tender.bid_end_at ?? '').localeCompare(b.tender.bid_end_at ?? ''));
    const newCount = rows.filter((r) => r.isNew).length;
    if (input.markSeen) await ctx.repo.update('profiles', p.id, { last_feed_seen_at: new Date(ctx.now).toISOString() });
    return { needsProfile: false, items: rows.slice(0, 100), newCount, capability: cap };
  },

  async dismissMatch(ctx, { tenderId, reason }: { tenderId: string; reason?: string }) {
    profileOf(ctx, VENDOR_ROLES);
    const cap = await myCapability(ctx);
    if (!cap) deny(400, 'Create your capability profile first');
    const t = await ctx.repo.get<Tender>('tenders', tenderId);
    if (!t) deny(404, 'Tender not found');
    const m = matchTender(t, cap, { now: ctx.now, ignorePrefilters: true, ignoreVisibility: true })!;
    await ctx.repo.upsert('matches', {
      tender_id: tenderId, profile_id: cap.id, score: m.score, verdict: m.verdict, reasons: m.reasons, blockers: m.blockers, unknowns: m.unknowns,
      algo_version: m.algoVersion, state: 'dismissed', dismissed_reason: str(reason, 60), computed_at: new Date(ctx.now).toISOString(),
    }, ['tender_id', 'profile_id']);
    return { ok: true };
  },

  async dashboard(ctx) {
    const p = profileOf(ctx);
    const uid = p.id;
    const pipeline = await ctx.repo.list<PipelineItem>('pipeline', { eq: { user_id: uid } });
    const tenders = new Map<string, Tender>();
    for (const it of pipeline) {
      const t = await ctx.repo.get<Tender>('tenders', it.tender_id);
      if (t) tenders.set(t.id, t);
    }
    const changed = pipeline.filter((it) => (tenders.get(it.tender_id)?.corrigendum_count ?? 0) > it.seen_corrigendum_count)
      .map((it) => ({ item: it, tender: tenders.get(it.tender_id)! }));
    const upcoming: { tenderId: string; title: string; label: string; at: string }[] = [];
    const horizon = ctx.now + 14 * 86_400_000;
    for (const it of pipeline) {
      const t = tenders.get(it.tender_id);
      if (!t || ['won', 'lost', 'no_bid', 'cancelled'].includes(it.stage)) continue;
      for (const [label, at] of [['Pre-bid meeting', t.prebid_at], ['Bid end', t.bid_end_at], ['Bid opening', t.bid_opening_at]] as const) {
        if (at) {
          const ts = new Date(at).getTime();
          if (ts >= ctx.now && ts <= horizon) upcoming.push({ tenderId: t.id, title: t.title, label, at });
        }
      }
    }
    upcoming.sort((a, b) => a.at.localeCompare(b.at));
    const requests = await ctx.repo.list<Interest>('interests', { eq: { user_id: uid }, order: { col: 'created_at', asc: false } });
    const reqTitles: Record<string, string> = {};
    for (const r of requests) if (r.tender_id && !reqTitles[r.tender_id]) reqTitles[r.tender_id] = (await ctx.repo.get<Tender>('tenders', r.tender_id))?.title ?? '';
    return {
      changed, upcoming,
      requests: requests.map((r) => ({ ...r, admin_notes: undefined, tender_title: r.tender_id ? reqTitles[r.tender_id] : null })),
      pipelineCount: pipeline.length,
    };
  },

  // ── pipeline ──
  async pipelineList(ctx) {
    const p = profileOf(ctx, VENDOR_ROLES);
    const items = await ctx.repo.list<PipelineItem>('pipeline', { eq: { user_id: p.id }, order: { col: 'created_at', asc: false } });
    const out = [];
    for (const it of items) {
      const t = await ctx.repo.get<Tender>('tenders', it.tender_id);
      if (t) out.push({ item: it, tender: t, changed: t.corrigendum_count > it.seen_corrigendum_count });
    }
    return { items: out };
  },

  async pipelineSave(ctx, input: { tenderId: string; stage?: string; notes?: string; user_tags?: string[]; quote_value?: number; reason_code?: string; markSeen?: boolean }) {
    const p = profileOf(ctx, VENDOR_ROLES);
    const { t } = await loadTender(ctx, input.tenderId);
    const existing = (await ctx.repo.list<PipelineItem>('pipeline', { eq: { user_id: p.id, tender_id: t.id }, limit: 1 }))[0];
    const stage = oneOf(input.stage, V.stage) ?? existing?.stage ?? 'watching';
    const reason = oneOf(input.reason_code, V.reason) ?? (input.stage ? null : existing?.reason_code ?? null);
    if ((stage === 'lost' || stage === 'no_bid') && !reason) deny(400, 'Choose a reason for No-bid / Lost');
    const tags = input.user_tags !== undefined
      ? Array.from(new Set(input.user_tags.map((x) => String(x).toLowerCase().trim()).filter((x) => /^[a-z0-9-]{2,24}$/.test(x)))).slice(0, 10)
      : existing?.user_tags ?? [];
    const row: Record<string, any> = {
      user_id: p.id, tender_id: t.id, stage, reason_code: reason, user_tags: tags,
      notes: input.notes !== undefined ? str(input.notes, 2000) : existing?.notes ?? null,
      quote_value: input.quote_value !== undefined ? num(input.quote_value) : existing?.quote_value ?? null,
      seen_corrigendum_count: input.markSeen || !existing ? t.corrigendum_count : existing.seen_corrigendum_count,
    };
    const saved = await ctx.repo.upsert<PipelineItem>('pipeline', row, ['user_id', 'tender_id']);
    return { item: saved };
  },

  async pipelineRemove(ctx, { tenderId }: { tenderId: string }) {
    const p = profileOf(ctx, VENDOR_ROLES);
    const it = (await ctx.repo.list<PipelineItem>('pipeline', { eq: { user_id: p.id, tender_id: tenderId }, limit: 1 }))[0];
    if (it) await ctx.repo.remove('pipeline', it.id);
    return { ok: true };
  },

  // ── saved searches ──
  async savedSearches(ctx) {
    const p = profileOf(ctx);
    const list = await ctx.repo.list<SavedSearch>('saved_searches', { eq: { user_id: p.id }, order: { col: 'created_at', asc: false } });
    const out = [];
    for (const s of list) {
      const f = parseFilters(new URLSearchParams(s.query), { life: ['open'] });
      const { items } = await ctx.repo.searchTenders({ ...f, page: undefined }, { publicOnly: true, limit: 300, offset: 0 });
      const since = new Date(s.last_opened_at).getTime();
      out.push({ ...s, total: items.length, newCount: items.filter((t) => new Date(t.published_at ?? t.created_at ?? 0).getTime() > since).length });
    }
    return { items: out };
  },
  async saveSearch(ctx, input: { id?: string; name: string; query: string; frequency?: string }) {
    const p = profileOf(ctx);
    const name = str(input.name, 80);
    if (!name) deny(400, 'Name the search');
    const row = { user_id: p.id, name, query: str(input.query, 2000) ?? '', frequency: oneOf(input.frequency, ['off', 'daily', 'instant']) ?? 'daily' };
    if (input.id) {
      const s = await ctx.repo.get<SavedSearch>('saved_searches', input.id);
      if (!s || s.user_id !== p.id) deny(404, 'Not found');
      return { item: await ctx.repo.update('saved_searches', input.id, row) };
    }
    const count = (await ctx.repo.list('saved_searches', { eq: { user_id: p.id } })).length;
    if (count >= 25) deny(400, 'You can save up to 25 searches');
    return { item: await ctx.repo.insert('saved_searches', { ...row, last_opened_at: new Date(ctx.now).toISOString() }) };
  },
  async touchSearch(ctx, { id }: { id: string }) {
    const p = profileOf(ctx);
    const s = await ctx.repo.get<SavedSearch>('saved_searches', id);
    if (!s || s.user_id !== p.id) deny(404, 'Not found');
    await ctx.repo.update('saved_searches', id, { last_opened_at: new Date(ctx.now).toISOString() });
    return { ok: true };
  },
  async deleteSearch(ctx, { id }: { id: string }) {
    const p = profileOf(ctx);
    const s = await ctx.repo.get<SavedSearch>('saved_searches', id);
    if (!s || s.user_id !== p.id) deny(404, 'Not found');
    await ctx.repo.remove('saved_searches', id);
    return { ok: true };
  },

  // ── interests / requests ──
  async createInterest(ctx, input: { tenderId?: string; kind: string; message?: string; details?: Record<string, any> }) {
    const p = profileOf(ctx);
    const kind = oneOf(input.kind, V.interest);
    if (!kind) deny(400, 'Unknown request type');
    const vendorKinds = ['interested', 'bid_assistance', 'teaming_partner', 'subcontract_offer', 'subcontractor_needed'];
    if (vendorKinds.includes(kind) && !VENDOR_ROLES.includes(p.role)) deny(403, 'Only manufacturers and contractors can make this request');
    let t: Tender | null = null;
    if (input.tenderId) t = (await loadTender(ctx, input.tenderId)).t;
    const d = input.details ?? {};
    const details: Record<string, any> = {
      service: str(d.service, 60), gap: str(d.gap, 60), role: str(d.role, 30), capacity: str(d.capacity, 300),
      masked_identity: !!d.masked_identity, target_profile_ids: listOf(d.target_profile_ids).slice(0, 10), needed_by: date(d.needed_by),
    };
    details.scope = str(d.scope, 500);
    details.quantity = str(d.quantity, 120);
    if (t && ['teaming_partner', 'subcontract_offer', 'subcontractor_needed', 'bid_assistance', 'interested'].includes(kind) && effectiveLifecycle(t, ctx.now) !== 'open')
      deny(400, 'This tender is no longer open for bidding');
    if (kind === 'teaming_partner' && t?.jv_allowed === false) deny(400, 'This tender does not allow JV / consortium bids — consider a subcontract arrangement instead');
    if (kind === 'subcontractor_needed') {
      if (d.needed_by && !details.needed_by) deny(400, 'Needed-by date is not a valid date');
      if (details.needed_by && new Date(details.needed_by).getTime() < ctx.now) deny(400, 'Needed-by date is in the past');
      if (t?.bid_end_at && details.needed_by && new Date(details.needed_by).getTime() > new Date(t.bid_end_at).getTime() - 2 * 86_400_000) deny(400, 'Needed-by date must be at least 2 days before bid end');
    }
    const cap = await myCapability(ctx);
    const row = await ctx.repo.insert<Interest>('interests', {
      tender_id: t?.id ?? null, user_id: p.id, profile_id: cap?.id ?? null, kind, message: str(input.message, 2000), details, status: 'new',
    });
    await audit(ctx, `interest.${kind}`, 'tender', t?.id ?? null, { interest_id: row.id });
    return { item: { ...row, admin_notes: undefined } };
  },

  // ── private RFQ: questions & quotes ──
  async askQuestion(ctx, { tenderId, question }: { tenderId: string; question: string }) {
    const p = profileOf(ctx, VENDOR_ROLES);
    const { t, invite, cap } = await loadTender(ctx, tenderId);
    if (t.bid_mode !== 'on_platform') deny(400, 'Clarifications for this tender go through the official portal');
    if (!cap) deny(400, 'Create your capability profile first');
    if (t.visibility === 'invite_only' && !invite) deny(403, 'Invite required');
    if (closed(ctx, t)) deny(400, 'Bid end has passed');
    const q = str(question, 2000);
    if (!q || q.length < 5) deny(400, 'Question is too short');
    const row = await ctx.repo.insert<Question>('questions', { tender_id: t.id, asked_by: p.id, question: q, visibility: 'all_bidders' });
    await audit(ctx, 'question.ask', 'tender', t.id, { question_id: row.id });
    return { item: row };
  },

  async answerQuestion(ctx, { questionId, answer, visibility }: { questionId: string; answer: string; visibility?: string }) {
    const q = await ctx.repo.get<Question>('questions', questionId);
    if (!q) deny(404, 'Question not found');
    const { t, owner } = await loadTender(ctx, q.tender_id);
    if (!owner) deny(403, 'Only the buyer can answer');
    const a = str(answer, 3000);
    if (!a) deny(400, 'Answer is empty');
    const row = await ctx.repo.update<Question>('questions', q.id, { answer: a, answered_at: new Date(ctx.now).toISOString(), visibility: oneOf(visibility, ['all_bidders', 'asker_only']) ?? 'all_bidders' });
    await audit(ctx, 'question.answer', 'tender', t.id, { question_id: q.id });
    return { item: row };
  },

  async submitQuote(ctx, input: Record<string, any>) {
    const p = profileOf(ctx, VENDOR_ROLES);
    const { t, invite, cap } = await loadTender(ctx, String(input.tenderId ?? ''));
    if (t.bid_mode !== 'on_platform') deny(400, 'This tender accepts bids only on its official portal');
    if (!cap) deny(400, 'Create your capability profile first');
    if (t.visibility === 'invite_only' && !invite) deny(403, 'Invite required');
    if (effectiveLifecycle(t, ctx.now) !== 'open') deny(400, 'Bid end has passed');
    const total = num(input.total_amount);
    const lead = int(input.lead_time_days);
    if (!total || total <= 0) deny(400, 'Enter the total amount');
    if (!lead || lead <= 0) deny(400, 'Enter the lead time in days');
    const existing = (await ctx.repo.list<Bid>('bids', { eq: { tender_id: t.id, profile_id: cap.id }, limit: 1 }))[0];
    const row = {
      tender_id: t.id, profile_id: cap.id, submitted_by: p.id, total_amount: total,
      gst_pct: [0, 5, 12, 18, 28].includes(Number(input.gst_pct)) ? Number(input.gst_pct) : 18,
      price_basis: oneOf(input.price_basis, ['ex_works', 'for_destination']) ?? 'ex_works', lead_time_days: lead,
      validity_days: int(input.validity_days) ?? 90, deviations: str(input.deviations, 2000), notes: str(input.notes, 2000),
      status: 'submitted', revision: (existing?.revision ?? 0) + 1, submitted_at: new Date(ctx.now).toISOString(),
    };
    const saved = await ctx.repo.upsert<Bid>('bids', row, ['tender_id', 'profile_id']);
    if (invite) await ctx.repo.update('invites', invite.id, { status: 'quoted' });
    await audit(ctx, existing ? 'bid.revise' : 'bid.submit', 'tender', t.id, { bid_id: saved.id, revision: saved.revision });
    return { item: saved };
  },

  async withdrawQuote(ctx, { tenderId }: { tenderId: string }) {
    profileOf(ctx, VENDOR_ROLES);
    const { t, cap } = await loadTender(ctx, tenderId);
    if (!cap) deny(400, 'No profile');
    if (closed(ctx, t)) deny(400, 'Bid end has passed');
    const b = (await ctx.repo.list<Bid>('bids', { eq: { tender_id: t.id, profile_id: cap.id }, limit: 1 }))[0];
    if (!b) deny(404, 'No quote to withdraw');
    await ctx.repo.update('bids', b.id, { status: 'withdrawn' });
    await audit(ctx, 'bid.withdraw', 'tender', t.id, { bid_id: b.id });
    return { ok: true };
  },

  // ── buyers ──
  async myTenders(ctx) {
    const p = profileOf(ctx, [...BUYER_ROLES, 'admin']);
    const list = await ctx.repo.list<Tender>('tenders', { eq: { posted_by: p.id }, order: { col: 'created_at', asc: false } });
    const out = [];
    for (const t of list) {
      const [pipe, interests, questions, bids] = await Promise.all([
        ctx.repo.list('pipeline', { eq: { tender_id: t.id } }),
        ctx.repo.list('interests', { eq: { tender_id: t.id } }),
        ctx.repo.list<Question>('questions', { eq: { tender_id: t.id } }),
        ctx.repo.list<Bid>('bids', { eq: { tender_id: t.id } }),
      ]);
      out.push({
        tender: t, saves: pipe.length, interested: interests.length, openQuestions: questions.filter((q) => !q.answer).length,
        quotes: closed(ctx, t) ? bids.filter((b) => b.status !== 'withdrawn').length : null,
      });
    }
    return { items: out, profile: p };
  },

  async createTender(ctx, input: Record<string, any>) {
    const role = roleOf(ctx.principal);
    if (!role || ![...BUYER_ROLES, 'admin'].includes(role)) deny(403, 'Only buyers can post tenders');
    const p = ctx.principal.kind === 'user' ? profileOf(ctx) : null;
    const mode = input.mode === 'private' ? 'private' : 'official';
    if (role === 'govt_buyer' && mode !== 'official') deny(403, 'Government buyers publicise official tenders');
    if (role === 'private_buyer' && mode !== 'private') deny(403, 'Private buyers post RFQs');
    if (!input.declaration) deny(400, 'Confirm the tender contains no classified or restricted material');
    const clean = cleanTenderInput(input.tender ?? {});
    const draft = !!input.draft;
    if (!clean.title) deny(400, 'Title is required');
    if (!draft) {
      if (!clean.bid_end_at) deny(400, 'Bid end date is required');
      if (new Date(clean.bid_end_at).getTime() < ctx.now) deny(400, 'Bid end must be in the future');
    }
    const verified = role === 'admin' || p?.verification_status === 'domain_verified' || p?.verification_status === 'admin_verified';
    const row: Record<string, any> = { ...TENDER_DEFAULTS, ...clean, posted_by: p?.id ?? null, posted_by_role: role, ingest_channel: 'buyer', verified_buyer: verified && role !== 'admin', published_at: new Date(ctx.now).toISOString() };
    assertNotClassified(clean);
    if (mode === 'official') {
      if (!clean.source_portal || clean.source_portal === 'private') deny(400, 'Choose the official portal');
      if (!draft && (!clean.portal_tender_id || !clean.source_url || !clean.organisation)) deny(400, 'Official tender ID, official link and organisation are required');
      row.bid_mode = 'official_portal';
      row.visibility = 'public';
      row.buyer = clean.buyer || clean.organisation || p?.org_name || 'Not stated';
      // Auto-publish only when the officer is verified, the listing is for their own
      // organisation and the link points at an official procurement portal.
      const ownOrg = role === 'admin' || sameOrg(clean.organisation, p?.org_name);
      const officialLink = !clean.source_url || OFFICIAL_LINK_RE.test(clean.source_url);
      if (!draft && clean.source_url && !officialLink && role !== 'admin') row.moderation_note = 'Official link is not on a recognised government portal — held for review';
      if (!ownOrg) row.moderation_note = `Listed for "${clean.organisation}" but your verified organisation is "${p?.org_name ?? 'not set'}" — held for review`;
      row.verified_buyer = verified && role !== 'admin' && ownOrg;
      row.moderation_status = verified && ownOrg && officialLink ? 'approved' : 'pending';
    } else {
      if (!draft) {
        if (!clean.procurement_category) deny(400, 'Choose a category');
        if (!clean.items?.length) deny(400, 'Add at least one line item');
        if (!clean.state) deny(400, 'Delivery state is required');
      }
      row.source_portal = 'private';
      row.source_portal_name = 'Open Machining';
      row.sector = 'Private';
      row.procurement_type = clean.procurement_type ?? 'rfq';
      row.bid_mode = 'on_platform';
      row.portal_tender_id = `OM-RFQ-${Math.floor(1000 + Math.random() * 9000)}${String(ctx.now).slice(-3)}`;
      row.buyer = input.mask && str(input.mask, 120) ? str(input.mask, 120) : p?.org_name ?? 'Private buyer';
      let approved = role === 'admin';
      if (!approved && verified && p) {
        const prior = await ctx.repo.list<Tender>('tenders', { eq: { posted_by: p.id, moderation_status: 'approved' }, limit: 1 });
        approved = prior.length > 0;
      }
      row.moderation_status = approved ? 'approved' : 'pending';
    }
    if (draft) row.lifecycle = 'draft';
    const t = await ctx.repo.insert<Tender>('tenders', prepareTenderWrite(row as Tender) as any);
    await ctx.repo.insert('private', {
      tender_id: t.id, buyer_legal_name: mode === 'private' ? p?.org_name ?? null : null, contact_name: p?.full_name ?? null,
      contact_email: p?.email ?? null, contact_phone: p?.phone ?? null, internal_ref: str(input.internal_ref, 60),
      target_price: num(input.target_price), outcome: {},
    });
    await audit(ctx, 'tender.create', 'tender', t.id, { mode, moderation: t.moderation_status, draft });
    if (t.moderation_status === 'approved' && !draft) await storeMatches(ctx, t);
    return { tender: t };
  },

  async updateTender(ctx, { id, patch, publish }: { id: string; patch: Record<string, any>; publish?: boolean }) {
    const { t, owner } = await loadTender(ctx, id);
    if (!owner) deny(403, 'Only the buyer can edit this tender');
    if (['awarded', 'cancelled'].includes(t.lifecycle) && !isAdmin(ctx)) deny(400, 'This tender is closed for edits');
    const clean = cleanTenderInput(patch ?? {});
    delete (clean as any).source_portal;
    if (t.bid_mode === 'on_platform') delete (clean as any).portal_tender_id;
    const isDraft = t.lifecycle === 'draft';
    // Visibility is fixed once published; official tenders are always public.
    if (!isDraft || t.bid_mode === 'official_portal') delete (clean as any).visibility;
    if (!isDraft && t.bid_mode === 'official_portal' && 'portal_tender_id' in clean && clean.portal_tender_id !== t.portal_tender_id && !isAdmin(ctx))
      deny(400, 'The official tender ID cannot be changed after publishing — cancel this listing and publicise the correct tender.');
    if ('bid_end_at' in clean && clean.bid_end_at !== t.bid_end_at) {
      if (!clean.bid_end_at || new Date(clean.bid_end_at).getTime() <= ctx.now) deny(400, 'Bid end must be in the future');
      if (!isDraft && closed(ctx, t)) deny(400, 'Bid end has passed and bids are open — the deadline can no longer be changed. Cancel and re-tender instead.');
    }
    if (!isDraft && closed(ctx, t)) {
      for (const k of ['emd_amount', 'value', 'elig_min_avg_turnover', 'elig_min_experience_years', 'required_certifications', 'required_registrations', 'items'] as const)
        if (k in clean && JSON.stringify((clean as any)[k]) !== JSON.stringify((t as any)[k])) deny(400, 'Terms cannot be changed after bid end.');
    }
    assertNotClassified({ ...t, ...clean });
    const update: Record<string, any> = { ...clean };
    if (publish && isDraft) {
      assertPublishable({ ...t, ...clean }, ctx.now);
      update.lifecycle = 'open';
    }
    const live = !isDraft && t.moderation_status === 'approved';
    let changes: Corrigendum['changes'] = [];
    if (live) {
      changes = diffTender(t, clean);
      const seq = await writeCorrigendum(ctx, t, changes, 'auto_diff');
      if (seq) update.corrigendum_count = seq;
      if (t.bid_mode === 'official_portal' && 'source_url' in clean && clean.source_url && !OFFICIAL_LINK_RE.test(clean.source_url) && !isAdmin(ctx)) {
        update.moderation_status = 'pending';
        update.moderation_note = 'Official link changed to a non-government domain — held for review';
      }
    }
    if (publish && isDraft && t.moderation_status === 'approved') {
      const pub = { ...t, ...update } as Tender;
      await storeMatches(ctx, pub);
    }
    const saved = await ctx.repo.update<Tender>('tenders', t.id, prepareTenderWrite({ ...t, ...update }) as any);
    await audit(ctx, publish && isDraft ? 'tender.publish' : 'tender.update', 'tender', t.id, { changes: changes.map((c) => ({ field: c.field, old: c.old, new: c.new })), fields: Object.keys(clean) });
    return { tender: saved, changes };
  },

  async controlRoom(ctx, { id }: { id: string }) {
    const { t, owner } = await loadTender(ctx, id);
    if (!owner) deny(403, 'Only the buyer can open the control room');
    const caps = await ctx.repo.list<Capability>('capabilities');
    const capById = new Map(caps.map((c) => [c.id, c]));
    const viewer = viewerOf(ctx);
    const alias = (pid: string) => {
      const c = capById.get(pid);
      return c ? maskCapability(c, viewer) : null;
    };
    const isClosed = closed(ctx, t);
    const [priv, corrigenda, questions, invites, bids, outreach, auditRows, pipe, interests] = await Promise.all([
      ctx.repo.get<PrivateInfo>('private', t.id, 'tender_id'),
      ctx.repo.list<Corrigendum>('corrigenda', { eq: { tender_id: t.id }, order: { col: 'seq', asc: false } }),
      ctx.repo.list<Question>('questions', { eq: { tender_id: t.id }, order: { col: 'created_at', asc: true } }),
      ctx.repo.list<Invite>('invites', { eq: { tender_id: t.id } }),
      ctx.repo.list<Bid>('bids', { eq: { tender_id: t.id } }),
      ctx.repo.list<Outreach>('outreach', { eq: { tender_id: t.id }, order: { col: 'created_at', asc: true } }),
      ctx.repo.list<AuditRow>('audit', { eq: { entity: 'tender', entity_id: t.id }, order: { col: 'at', asc: false }, limit: 100 }),
      ctx.repo.list('pipeline', { eq: { tender_id: t.id } }),
      ctx.repo.list<Interest>('interests', { eq: { tender_id: t.id } }),
    ]);
    const reach = await computeReach(ctx, t);
    const recommended = t.bid_mode === 'on_platform'
      ? rankMatches(t, caps.filter((c) => c.public_listing || invites.some((i) => i.profile_id === c.id)), ctx.now, 20).map(({ c, m }) => ({ vendor: maskCapability(c, viewer), match: m, invited: invites.some((i) => i.profile_id === c.id) }))
      : [];
    let quotes: any = { sealed: true, count: bids.filter((b) => b.status !== 'withdrawn').length };
    if (t.bid_mode === 'on_platform' && isClosed) {
      quotes = {
        sealed: false,
        items: bids.filter((b) => b.status !== 'withdrawn').sort((a, b) => a.total_amount - b.total_amount).map((b, i) => ({ ...b, rank: `L${i + 1}`, vendor: alias(b.profile_id) })),
      };
      await audit(ctx, 'bid.read', 'tender', t.id, { count: quotes.items.length });
    }
    // Vendor names in reach/interest views only after bid end (GB-3).
    return {
      tender: t, private: priv, corrigenda, isClosed, reach,
      stats: { views: t.view_count, saves: pipe.length, interested: interests.length },
      interests: isClosed ? interests.map((i) => ({ kind: i.kind, created_at: i.created_at })) : interests.map((i) => ({ kind: i.kind, created_at: i.created_at })),
      questions, invites: invites.map((i) => ({ ...i, vendor: alias(i.profile_id) })), recommended, quotes,
      outreach: outreach.map((o) => ({ ...o, profile_id: isClosed || isAdmin(ctx) ? o.profile_id : null, vendor: (isClosed || isAdmin(ctx)) && o.profile_id ? alias(o.profile_id)?.public_alias : null })),
      audit: isClosed || isAdmin(ctx)
        ? auditRows
        : auditRows.map((a) => (/^(manufacturer|contractor):/.test(a.actor_label) ? { ...a, actor_id: null, actor_label: a.actor_label.split(':')[0] + ' (identity hidden until bid end)' } : a)),
    };
  },

  async invite(ctx, { tenderId, profileId }: { tenderId: string; profileId: string }) {
    const { t, owner } = await loadTender(ctx, tenderId);
    if (!owner) deny(403, 'Only the buyer can invite');
    if (t.bid_mode !== 'on_platform') deny(400, 'Invites are for RFQs that take quotes on Open Machining');
    if (t.lifecycle !== 'open' || t.moderation_status !== 'approved' || closed(ctx, t)) deny(400, 'Invites can be sent only while the RFQ is published and open');
    const c = await ctx.repo.get<Capability>('capabilities', profileId);
    if (!c) deny(404, 'Vendor not found');
    const row = await ctx.repo.upsert<Invite>('invites', { tender_id: t.id, profile_id: c.id, invited_by: actorId(ctx), status: 'invited' }, ['tender_id', 'profile_id']);
    await audit(ctx, 'invite.create', 'tender', t.id, { profile_id: c.id });
    return { item: row };
  },

  async award(ctx, { tenderId, bidId }: { tenderId: string; bidId: string }) {
    const { t, owner } = await loadTender(ctx, tenderId);
    if (!owner) deny(403, 'Only the buyer can award');
    if (!closed(ctx, t)) deny(400, 'Quotes are sealed until bid end');
    if (t.lifecycle === 'awarded') deny(409, 'This RFQ has already been awarded. Awards are final.');
    if (t.lifecycle === 'cancelled') deny(400, 'This RFQ was cancelled');
    const bids = await ctx.repo.list<Bid>('bids', { eq: { tender_id: t.id } });
    const win = bids.find((b) => b.id === bidId);
    if (!win) deny(404, 'Quote not found');
    if (win.status !== 'submitted') deny(400, 'Only a valid submitted quote can be awarded');
    for (const b of bids) if (b.status !== 'withdrawn') await ctx.repo.update('bids', b.id, { status: b.id === bidId ? 'awarded' : 'not_awarded' });
    const c = await ctx.repo.get<Capability>('capabilities', win.profile_id);
    const sorted = bids.filter((b) => b.status !== 'withdrawn').sort((a, b) => a.total_amount - b.total_amount);
    // Private RFQ prices stay private: the public row records only that it was awarded.
    const saved = await ctx.repo.update<Tender>('tenders', t.id, prepareTenderWrite({
      ...t, lifecycle: 'awarded', award_date: new Date(ctx.now).toISOString().slice(0, 10), bidder_count: sorted.length,
    }) as any);
    const priv = await ctx.repo.get<PrivateInfo>('private', t.id, 'tender_id');
    const outcome = { ...(priv?.outcome ?? {}), awarded_bid_id: win.id, awarded_to: c?.display_name ?? null, awarded_value: win.total_amount, l1_value: sorted[0]?.total_amount ?? null, bids_received: sorted.length };
    if (priv) await ctx.repo.update('private', t.id, { outcome }, 'tender_id');
    else await ctx.repo.insert('private', { tender_id: t.id, outcome });
    await audit(ctx, 'tender.award', 'tender', t.id, { bid_id: bidId });
    return { tender: saved };
  },

  async cancelTender(ctx, { tenderId, reason }: { tenderId: string; reason: string }) {
    const { t, owner } = await loadTender(ctx, tenderId);
    if (!owner) deny(403, 'Only the buyer can cancel');
    if (t.lifecycle === 'awarded') deny(400, 'An awarded tender cannot be cancelled');
    if (t.lifecycle === 'cancelled') deny(400, 'Already cancelled');
    const r = str(reason, 300);
    if (!r) deny(400, 'Give a reason');
    const seq = await writeCorrigendum(ctx, t, [{ field: 'lifecycle', label: 'Status', old: 'Open', new: 'Cancelled', critical: true }], 'auto_diff', `Tender cancelled: ${r}`);
    const saved = await ctx.repo.update<Tender>('tenders', t.id, { lifecycle: 'cancelled', corrigendum_count: seq ?? t.corrigendum_count });
    const priv = await ctx.repo.get('private', t.id, 'tender_id');
    if (priv) await ctx.repo.update('private', t.id, { cancel_reason: r }, 'tender_id');
    await audit(ctx, 'tender.cancel', 'tender', t.id, { reason: r });
    return { tender: saved };
  },

  async recordOutcome(ctx, input: Record<string, any>) {
    const { t, owner } = await loadTender(ctx, String(input.tenderId ?? ''));
    if (!owner) deny(403, 'Only the buyer can record the outcome');
    if (!closed(ctx, t)) deny(400, 'The outcome can be recorded only after bid end');
    const clean = cleanTenderInput({ awarded_to: input.awarded_to, awarded_value: input.awarded_value, award_date: input.award_date, l1_bidder: input.l1_bidder, l1_value: input.l1_value, bidder_count: input.bidder_count, result_source_url: input.result_source_url });
    const awarded = !!clean.awarded_to;
    const saved = await ctx.repo.update<Tender>('tenders', t.id, prepareTenderWrite({ ...t, ...clean, lifecycle: awarded ? 'awarded' : t.lifecycle }) as any);
    const outcome = { bids_received: int(input.bids_received), technically_qualified: int(input.technically_qualified), note: str(input.note, 500) };
    const priv = await ctx.repo.get('private', t.id, 'tender_id');
    if (priv) await ctx.repo.update('private', t.id, { outcome }, 'tender_id');
    else await ctx.repo.insert('private', { tender_id: t.id, outcome });
    await audit(ctx, 'tender.outcome', 'tender', t.id, { awarded });
    return { tender: saved };
  },

  async documentUrl(ctx, { tenderId, index }: { tenderId: string; index: number }) {
    const { t, owner, invite, cap } = await loadTender(ctx, tenderId);
    const doc = t.documents[index];
    if (!doc) deny(404, 'Document not found');
    if (doc.access && doc.access !== 'public' && !canSeeDocs(owner, t, cap, invite)) {
      if (!cap) deny(403, 'Create your capability profile to download drawings');
      deny(403, 'Invite required');
    }
    if (doc.url) {
      await audit(ctx, 'document.download', 'tender', t.id, { index, url: doc.url });
      return { url: doc.url };
    }
    if (!ctx.storage || !doc.storage_path) deny(400, 'File downloads are not available in demo mode');
    const url = await ctx.storage.downloadUrl(doc.storage_path);
    await audit(ctx, 'document.download', 'tender', t.id, { index, path: doc.storage_path });
    return { url };
  },

  async uploadUrl(ctx, { filename, purpose }: { filename: string; purpose?: 'tender' | 'analysis' | 'vault' | 'order' }) {
    const role = roleOf(ctx.principal);
    if (!role) deny(401, 'Sign in required');
    if (!ctx.storage) deny(400, 'File uploads are not available in demo mode — add a link instead');
    const ext = (filename.split('.').pop() ?? '').toLowerCase();
    if (!['pdf', 'dxf', 'dwg', 'step', 'stp', 'igs', 'iges', 'xlsx', 'xls', 'csv', 'doc', 'docx', 'png', 'jpg', 'jpeg', 'zip'].includes(ext)) deny(400, 'File type not allowed');
    if ((purpose ?? 'tender') === 'tender' && ![...BUYER_ROLES, 'admin'].includes(role)) deny(403, 'Only buyers can attach tender files');
    if (purpose === 'order' && role !== 'admin') deny(403, 'Admin only');
    const path = `${purpose ?? 'tender'}/${actorId(ctx) ?? 'admin'}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { url, token } = await ctx.storage.uploadUrl(path);
    return { path, url, token };
  },

  // ── admin ──
  async adminOverview(ctx) {
    requireAdmin(ctx);
    const tenders = await ctx.repo.list<Tender>('tenders');
    const now = ctx.now;
    const open = tenders.filter((t) => effectiveLifecycle(t, now) === 'open' && t.moderation_status === 'approved');
    const profiles = await ctx.repo.list<Profile>('profiles');
    const interests = await ctx.repo.list<Interest>('interests', { order: { col: 'created_at', asc: false } });
    const outreach = await ctx.repo.list<Outreach>('outreach');
    const runs = await ctx.repo.list<CrawlRun>('crawl_runs', { order: { col: 'started_at', asc: false }, limit: 20 });
    const caps = await ctx.repo.list<Capability>('capabilities');
    const bySource: Record<string, number> = {};
    for (const t of open) bySource[t.source_portal] = (bySource[t.source_portal] ?? 0) + 1;
    return {
      health: {
        open: open.length,
        closing7: open.filter((t) => t.bid_end_at && new Date(t.bid_end_at).getTime() - now <= 7 * 86_400_000).length,
        pendingTenders: tenders.filter((t) => t.moderation_status === 'pending').length,
        pendingBuyers: profiles.filter((p) => BUYER_ROLES.includes(p.role) && p.verification_status === 'pending').length,
        newRequests: interests.filter((i) => i.status === 'new').length,
        outreachWeek: outreach.filter((o) => now - new Date(o.created_at).getTime() <= 7 * 86_400_000).length,
        profiles: caps.length,
        bySource,
      },
      pendingTenders: tenders.filter((t) => t.moderation_status === 'pending'),
      pendingBuyers: profiles.filter((p) => BUYER_ROLES.includes(p.role) && p.verification_status === 'pending'),
      runs,
    };
  },

  async adminTenders(ctx, { q, scope }: { q?: string; scope?: 'open' | 'all' }) {
    requireAdmin(ctx);
    const f = parseFilters(new URLSearchParams(q ? `q=${encodeURIComponent(q)}` : ''), scope === 'all' ? {} : { life: ['open'] });
    const { items, total } = await ctx.repo.searchTenders({ ...f, sort: 'closing' }, { publicOnly: false, limit: 100, offset: 0 });
    return { items, total };
  },

  async moderateTender(ctx, { id, decision, note }: { id: string; decision: 'approve' | 'reject'; note?: string }) {
    requireAdmin(ctx);
    if (decision !== 'approve' && decision !== 'reject') deny(400, 'Decision must be approve or reject');
    const t = await ctx.repo.get<Tender>('tenders', id);
    if (!t) deny(404, 'Tender not found');
    const saved = await ctx.repo.update<Tender>('tenders', id, { moderation_status: decision === 'approve' ? 'approved' : 'rejected', moderation_note: str(note, 300) });
    await audit(ctx, `tender.${decision}`, 'tender', id, { note });
    if (decision === 'approve' && saved.lifecycle !== 'draft') await storeMatches(ctx, saved);
    return { tender: saved };
  },

  async verifyProfile(ctx, { id, decision }: { id: string; decision: 'verify' | 'reject' }) {
    requireAdmin(ctx);
    if (decision !== 'verify' && decision !== 'reject') deny(400, 'Decision must be verify or reject');
    const saved = await ctx.repo.update<Profile>('profiles', id, { verification_status: decision === 'verify' ? 'admin_verified' : 'rejected' });
    if (decision === 'verify') {
      for (const t of await ctx.repo.list<Tender>('tenders', { eq: { posted_by: id } })) await ctx.repo.update('tenders', t.id, { verified_buyer: true, system_tags: prepareTenderWrite({ ...t, verified_buyer: true }).system_tags });
    }
    await audit(ctx, `profile.${decision}`, 'profile', id);
    return { profile: saved };
  },

  async computeMatches(ctx, { tenderId }: { tenderId: string }) {
    requireAdmin(ctx);
    const t = await ctx.repo.get<Tender>('tenders', tenderId);
    if (!t) deny(404, 'Tender not found');
    const ranked = await storeMatches(ctx, t);
    const outreach = await ctx.repo.list<Outreach>('outreach', { eq: { tender_id: t.id } });
    return {
      tender: t,
      items: ranked.map(({ c, m }) => ({
        vendor: maskCapability(c, { role: 'admin', verified: true }), match: m, whatsapp: c.whatsapp_opt_in ? c.whatsapp_number : null,
        notified: outreach.filter((o) => o.profile_id === c.id).map((o) => ({ channel: o.channel, at: o.created_at })),
      })),
    };
  },

  async logOutreach(ctx, { tenderId, profileId, channel, message }: { tenderId: string; profileId?: string; channel: string; message?: string }) {
    requireAdmin(ctx);
    const ch = oneOf(channel, ['whatsapp_link', 'email', 'phone', 'in_app', 'other']);
    if (!ch) deny(400, 'Unknown channel');
    const row = await ctx.repo.insert<Outreach>('outreach', { tender_id: tenderId, profile_id: profileId ?? null, channel: ch, message: str(message, 1000), actor: 'admin' });
    if (profileId) {
      const m = (await ctx.repo.list<MatchRow>('matches', { eq: { tender_id: tenderId, profile_id: profileId }, limit: 1 }))[0];
      if (m) await ctx.repo.update('matches', m.id, { state: 'notified', notified_at: new Date(ctx.now).toISOString() });
    }
    await audit(ctx, 'outreach.log', 'tender', tenderId, { profile_id: profileId, channel: ch });
    return { item: row };
  },

  async adminInterests(ctx, { status, kind }: { status?: string; kind?: string }) {
    requireAdmin(ctx);
    const eq: Record<string, unknown> = {};
    if (status) eq.status = status;
    if (kind) eq.kind = kind;
    const items = await ctx.repo.list<Interest>('interests', { eq, order: { col: 'created_at', asc: false }, limit: 300 });
    const out = [];
    for (const i of items) {
      const [t, prof, cap] = await Promise.all([
        i.tender_id ? ctx.repo.get<Tender>('tenders', i.tender_id) : null,
        i.user_id ? ctx.repo.get<Profile>('profiles', i.user_id) : null,
        i.profile_id ? ctx.repo.get<Capability>('capabilities', i.profile_id) : null,
      ]);
      out.push({ ...i, tender_title: t?.title ?? null, requester: prof ? { name: prof.full_name, email: prof.email, role: prof.role, org: prof.org_name, whatsapp: prof.whatsapp_number } : null, vendor: cap?.display_name ?? null });
    }
    return { items: out };
  },

  async updateInterest(ctx, { id, status, admin_notes }: { id: string; status?: string; admin_notes?: string }) {
    requireAdmin(ctx);
    const patch: Record<string, unknown> = {};
    const s = oneOf(status, ['new', 'in_progress', 'introduced', 'won', 'closed']);
    if (status !== undefined && !s) deny(400, 'Unknown status');
    if (s) patch.status = s;
    if (admin_notes !== undefined) patch.admin_notes = str(admin_notes, 2000);
    const row = await ctx.repo.update('interests', id, patch);
    await audit(ctx, 'interest.update', 'interest', id, patch);
    return { item: row };
  },

  async importTenders(ctx, { rows }: { rows: Record<string, any>[] }) {
    requireAdmin(ctx);
    if (!Array.isArray(rows) || !rows.length) deny(400, 'No rows to import');
    if (rows.length > 500) deny(400, 'Import at most 500 rows at a time');
    return ingestTenders(ctx, rows, 'csv');
  },

  async adminSaveTender(ctx, { id, tender, admin_tags, lifecycle }: { id?: string; tender: Record<string, any>; admin_tags?: string[]; lifecycle?: string }) {
    requireAdmin(ctx);
    const clean = cleanTenderInput(tender ?? {});
    const extra: Record<string, any> = {};
    if (admin_tags) extra.admin_tags = listOf(admin_tags, ['om-prime', 'network-fit', 'indigenisation', 'repeat-item']);
    const lc = oneOf(lifecycle, ['draft', 'open', 'under_evaluation', 'awarded', 'cancelled', 'closed']);
    if (lc) extra.lifecycle = lc;
    if (id) {
      const t = await ctx.repo.get<Tender>('tenders', id);
      if (!t) deny(404, 'Tender not found');
      const update: Record<string, any> = { ...clean, ...extra };
      if (t.lifecycle === 'open' && t.moderation_status === 'approved') {
        const seq = await writeCorrigendum(ctx, t, diffTender(t, clean), 'manual');
        if (seq) update.corrigendum_count = seq;
      }
      const saved = await ctx.repo.update<Tender>('tenders', id, prepareTenderWrite({ ...t, ...update }) as any);
      await audit(ctx, 'tender.update', 'tender', id, { fields: Object.keys(update) });
      return { tender: saved };
    }
    if (!clean.title || !clean.source_portal) deny(400, 'Title and source portal are required');
    const row = prepareTenderWrite({ ...TENDER_DEFAULTS, ...clean, ...extra, buyer: clean.buyer || clean.organisation || 'Not stated', ingest_channel: 'manual' } as Tender);
    const saved = await ctx.repo.insert<Tender>('tenders', row as any);
    await audit(ctx, 'tender.create', 'tender', saved.id, { by: 'admin' });
    await storeMatches(ctx, saved);
    return { tender: saved };
  },

  async networkVendors(ctx) {
    requireAdmin(ctx);
    let vendors: any[] = [];
    try {
      vendors = await ctx.repo.list('vendors', { order: { col: 'created_at', asc: false }, limit: 500 });
    } catch (e) {
      if (!(e instanceof RepoError)) throw e;
    }
    const caps = await ctx.repo.list<Capability>('capabilities');
    return {
      vendors: vendors.map((v) => ({ id: v.id, company_name: v.company_name, state: v.state ?? null, address: v.address ?? null, machines: v.number_of_machines ?? null, profileId: caps.find((c) => c.vendor_id === v.id)?.id ?? null })),
      profiles: caps.map((c) => ({ id: c.id, name: c.display_name, alias: c.public_alias, kind: c.kind, managed: !!c.managed_by_admin, completeness: c.completeness, verification: c.verification_level, owner: !!c.owner_id })),
    };
  },

  async createProfileFromVendor(ctx, { vendorId, documentsChecked }: { vendorId: string; documentsChecked?: boolean }) {
    requireAdmin(ctx);
    const v: any = await ctx.repo.get('vendors', vendorId);
    if (!v) deny(404, 'Vendor not found');
    const existing = (await ctx.repo.list<Capability>('capabilities', { eq: { vendor_id: vendorId }, limit: 1 }))[0];
    if (existing) deny(409, 'A capability profile already exists for this vendor');
    const machines: any[] = await ctx.repo.list('machines', { eq: { vendor_id: vendorId } });
    const procs = new Set<string>();
    const unmapped: string[] = [];
    for (const m of machines) {
      const s = `${m.machine_type ?? ''} ${m.mapped_subtype ?? ''}`.toLowerCase();
      const hit = ([
        [/turn|lathe/, 'cnc_turning'], [/vmc|vertical machining|milling/, 'cnc_milling'], [/hmc|horizontal machining/, 'hmc_milling'], [/5.*axis/, 'five_axis_milling'],
        [/wire/, 'wire_edm'], [/\bedm\b|spark/, 'sinker_edm'], [/surface grind/, 'surface_grinding'], [/cylindrical grind|\bgrind(?!.*surface)/, 'cylindrical_grinding'], [/laser/, 'laser_cutting'], [/press brake|bending/, 'press_brake_bending'], [/cmm/, 'cmm_inspection'],
      ] as [RegExp, string][]).filter(([re]) => re.test(s)).map(([, p]) => p);
      hit.forEach((p) => procs.add(p));
      if (!hit.length && m.machine_type) unmapped.push(m.machine_type);
    }
    const state = STATES.find((s) => s.label.toLowerCase() === String(v.state ?? '').toLowerCase())?.value ?? null;
    const row = {
      vendor_id: vendorId, managed_by_admin: true, kind: 'manufacturer', display_name: v.company_name ?? 'Registered vendor',
      public_alias: `Machining unit${v.city ? `, ${v.city}` : ''}${state ? ` (${state})` : ''}`, state, city: v.city ?? null, processes: Array.from(procs),
      gstin: v.gst_no ?? null, contact_email: v.email ?? null, contact_phone: v.phone_number ?? v.phone ?? null,
      whatsapp_number: (v.phone_number ?? v.phone ?? '').replace(/\D/g, '') || null, whatsapp_opt_in: false,
      machines: machines.map((m) => ({ type: m.machine_type ?? 'Machine', count: 1 })),
      verification_level: documentsChecked ? 'documents_checked' : 'self_declared', public_listing: false,
      msme_category: 'unknown', owner_category: [], dpiit_startup: false, states_served: [], pan_india: false, materials: [], certifications: [],
      registrations: [], contractor_classes: [], tender_categories: [], exclude_keywords: [], teaming_roles: [], allow_buyer_contact: false,
    };
    const saved = await ctx.repo.insert<Capability>('capabilities', { ...row, completeness: completeness(row as any).pct });
    await audit(ctx, 'capability.from_vendor', 'capability', saved.id, { vendor_id: vendorId, unmapped });
    return { capability: saved, unmapped };
  },

  async crawlRuns(ctx) {
    requireAdmin(ctx);
    return { runs: await ctx.repo.list<CrawlRun>('crawl_runs', { order: { col: 'started_at', asc: false }, limit: 30 }) };
  },
};

export type OpName = keyof typeof ops;

export async function runOp(ctx: Ctx, op: string, input: unknown) {
  const fn = ops[op];
  if (!fn) throw new HttpError(404, `Unknown operation: ${op}`);
  try {
    return await fn(ctx, input ?? {});
  } catch (e) {
    if (e instanceof RepoError) throw new HttpError(400, e.message);
    throw e;
  }
}
