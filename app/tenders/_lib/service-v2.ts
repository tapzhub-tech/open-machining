// v2 operations: alerts & notifications, EMD/BG register, document vault,
// market intelligence, exact ID lookup, document AI + go/no-go, bidder-level
// results, public API keys. Registered into `ops` by ./ops.ts.

import type { ApiKey, Capability, Guarantee, Interest, Notification, PipelineItem, Profile, Question, SavedSearch, Tender, VaultDoc, Bid, Invite } from './types';
import { VENDOR_ROLES, roleOf } from './types';
import { parseFilters } from './filters';
import { matchTender } from './match';
import { prepareTenderWrite, slugify, GUARANTEE_KINDS, INSTRUMENTS, VAULT_TYPES } from './taxonomy';
import { formatDate } from './format';
import { companyList, companyProfile, makesDirectory, marketAnalytics, organisationList, organisationProfile, similarResults } from './insights';
import {
  type Ctx, HttpError, audit, cleanTenderInput, date, deny, diffTender, isAdmin, loadTender, myCapability, num, oneOf, ops, profileOf,
  requireAdmin, str, writeCorrigendum,
} from './service';

const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString();

// ── notifications ──────────────────────────────────────────────────────────
export async function notify(ctx: Ctx, userId: string | null | undefined, n: { kind: string; title: string; body?: string; link?: string; dedupe?: string }) {
  if (!userId) return false;
  if (n.dedupe) {
    const dup = await ctx.repo.list<Notification>('notifications', { eq: { user_id: userId, dedupe_key: n.dedupe }, limit: 1 });
    if (dup.length) return false;
  }
  try {
    await ctx.repo.insert('notifications', { user_id: userId, kind: n.kind, title: n.title.slice(0, 200), body: n.body?.slice(0, 500) ?? null, link: n.link ?? null, dedupe_key: n.dedupe ?? null });
    return true;
  } catch {
    return false;
  }
}

async function ownerOfCapability(ctx: Ctx, profileId: string) {
  return (await ctx.repo.get<Capability>('capabilities', profileId))?.owner_id ?? null;
}

/** Generate due alerts for every user (or one), then email undelivered ones. */
export async function runAlerts(ctx: Ctx, onlyUserId?: string) {
  const profiles = onlyUserId ? [await ctx.repo.get<Profile>('profiles', onlyUserId)].filter(Boolean) as Profile[] : await ctx.repo.list<Profile>('profiles');
  const counts = { created: 0, emailed: 0, users: 0 };
  for (const p of profiles) {
    let created = 0;
    // Saved searches → new matches since last digest
    const searches = await ctx.repo.list<SavedSearch & { last_digest_at?: string | null }>('saved_searches', { eq: { user_id: p.id } });
    for (const s of searches) {
      if (s.frequency === 'off') continue;
      const since = new Date(s.last_digest_at ?? s.last_opened_at).getTime();
      const f = parseFilters(new URLSearchParams(s.query), { life: ['open'] });
      const { items } = await ctx.repo.searchTenders({ ...f, page: undefined, sort: 'newest' }, { publicOnly: true, limit: 200, offset: 0 });
      const fresh = items.filter((t) => new Date(t.published_at ?? t.created_at ?? 0).getTime() > since);
      if (fresh.length) {
        if (await notify(ctx, p.id, {
          kind: 'saved_search', title: `${fresh.length} new tender${fresh.length > 1 ? 's' : ''} for “${s.name}”`,
          body: fresh.slice(0, 5).map((t) => `• ${t.title} — closes ${formatDate(t.bid_end_at)}`).join('\n'),
          link: `/tenders/all?${s.query}`, dedupe: `ss:${s.id}:${fresh.map((t) => t.published_at ?? t.created_at).sort().pop()}`,
        })) created++;
      }
      await ctx.repo.update('saved_searches', s.id, { last_digest_at: iso(ctx.now) });
    }
    // Pipeline deadlines and corrigenda
    const pipe = await ctx.repo.list<PipelineItem>('pipeline', { eq: { user_id: p.id } });
    for (const it of pipe) {
      if (['won', 'lost', 'no_bid', 'cancelled'].includes(it.stage)) continue;
      const t = await ctx.repo.get<Tender>('tenders', it.tender_id);
      if (!t) continue;
      const end = t.bid_end_at ? new Date(t.bid_end_at).getTime() - ctx.now : NaN;
      const bucket = end > 0 && end <= DAY ? 1 : end > 0 && end <= 3 * DAY ? 3 : end > 0 && end <= 7 * DAY ? 7 : 0;
      if (bucket) {
        const hours = Math.round(end / 3_600_000);
        const left = hours < 48 ? `${hours} hour${hours === 1 ? '' : 's'}` : `${Math.round(hours / 24)} days`;
        if (await notify(ctx, p.id, { kind: 'deadline', title: `Bid closes in ${left}: ${t.title}`, body: `Closes ${formatDate(t.bid_end_at)} — submit on ${t.source_portal_name ?? 'the portal'}`, link: `/tenders/${t.id}`, dedupe: `deadline:${t.id}:${bucket}` })) created++;
      }
      const pre = t.prebid_at ? new Date(t.prebid_at).getTime() - ctx.now : NaN;
      if (pre > 0 && pre <= 2 * DAY && (await notify(ctx, p.id, { kind: 'deadline', title: `Pre-bid meeting soon: ${t.title}`, link: `/tenders/${t.id}`, dedupe: `prebid:${t.id}` }))) created++;
      if (t.corrigendum_count > it.seen_corrigendum_count && (await notify(ctx, p.id, { kind: 'corrigendum', title: `Corrigendum issued: ${t.title}`, link: `/tenders/${t.id}#corrigenda`, dedupe: `cor:${t.id}:${t.corrigendum_count}` }))) created++;
    }
    // Guarantees and vault expiry (30 / 7 days)
    for (const g of await ctx.repo.list<Guarantee>('guarantees', { eq: { user_id: p.id, status: 'active' } })) {
      const left = g.expires_on ? Math.ceil((new Date(g.expires_on).getTime() - ctx.now) / DAY) : NaN;
      const bucket = left <= 7 ? 7 : left <= 30 ? 30 : 0;
      if (left >= 0 && bucket && (await notify(ctx, p.id, { kind: 'guarantee_expiry', title: `${g.kind.toUpperCase()} ${g.number ?? ''} expires in ${left} day${left === 1 ? '' : 's'}`, body: g.tender_label ?? undefined, link: '/tenders/dashboard/guarantees', dedupe: `g:${g.id}:${bucket}` }))) created++;
    }
    for (const v of await ctx.repo.list<VaultDoc>('vault', { eq: { user_id: p.id } })) {
      const left = v.valid_till ? Math.ceil((new Date(v.valid_till).getTime() - ctx.now) / DAY) : NaN;
      const bucket = left <= 7 ? 7 : left <= 30 ? 30 : 0;
      if (left >= 0 && bucket && (await notify(ctx, p.id, { kind: 'vault_expiry', title: `${v.title} expires in ${left} day${left === 1 ? '' : 's'}`, body: 'Renew it before your next bid.', link: '/tenders/dashboard/vault', dedupe: `v:${v.id}:${bucket}` }))) created++;
    }
    counts.created += created;
    // Email digest of everything not yet emailed
    if (ctx.mailer && p.email) {
      const pending = (await ctx.repo.list<Notification>('notifications', { eq: { user_id: p.id }, order: { col: 'created_at', asc: false }, limit: 50 })).filter((n) => !n.emailed_at);
      if (pending.length) {
        const text = [
          `Hello ${p.full_name},`, '', `You have ${pending.length} update${pending.length > 1 ? 's' : ''} on Open Machining Tenders:`, '',
          ...pending.map((n) => `${n.title}${n.body ? `\n${n.body}` : ''}${n.link ? `\nhttps://www.openmachining.com${n.link}` : ''}\n`),
          'Manage or stop these emails: https://www.openmachining.com/tenders/dashboard/alerts (set each saved search to Off).',
        ].join('\n');
        if (await ctx.mailer.send(p.email, `Tender updates: ${pending[0].title}${pending.length > 1 ? ` (+${pending.length - 1} more)` : ''}`, text)) {
          for (const n of pending) await ctx.repo.update('notifications', n.id, { emailed_at: iso(ctx.now) });
          counts.emailed++;
        }
      }
    }
    if (created) counts.users++;
  }
  return counts;
}

// ── helpers ────────────────────────────────────────────────────────────────
async function insightTenders(ctx: Ctx) {
  // Results-bearing and recent tenders; bounded for serverless.
  const [results, recent] = await Promise.all([
    ctx.repo.searchTenders({ res: true, sort: 'newest' }, { publicOnly: true, limit: 3000, offset: 0 }),
    ctx.repo.searchTenders({ sort: 'newest' }, { publicOnly: true, limit: 3000, offset: 0 }),
  ]);
  const map = new Map<string, Tender>();
  for (const t of [...results.items, ...recent.items]) map.set(t.id, t);
  return Array.from(map.values());
}

const DOC_KEYWORDS: [RegExp, string][] = [
  [/\bgst/i, 'gst'], [/\bpan\b/i, 'pan'], [/udyam|msme|nsic|mse certificate/i, 'udyam'], [/iso|as9100|iatf|quality cert/i, 'iso'],
  [/balance sheet|audited/i, 'balance_sheet'], [/itr|income tax/i, 'itr'], [/turnover/i, 'ca_turnover'], [/purchase order|\bpo\b|supply order/i, 'po'],
  [/completion|performance cert/i, 'completion_certificate'], [/oem|authori[sz]ation/i, 'oem_authorisation'], [/rdso|vendor registration|approval letter|enlistment/i, 'vendor_registration'],
];

export const opsV2: Record<string, (ctx: Ctx, input: any) => Promise<any>> = {
  // ── notifications ──
  async notifications(ctx, { limit }: { limit?: number }) {
    const p = profileOf(ctx);
    const items = await ctx.repo.list<Notification>('notifications', { eq: { user_id: p.id }, order: { col: 'created_at', asc: false }, limit: Math.min(limit ?? 50, 200) });
    return { items, unread: items.filter((n) => !n.read_at).length };
  },
  async markNotifications(ctx, { ids, all }: { ids?: string[]; all?: boolean }) {
    const p = profileOf(ctx);
    const items = await ctx.repo.list<Notification>('notifications', { eq: { user_id: p.id } });
    for (const n of items) if (!n.read_at && (all || ids?.includes(n.id))) await ctx.repo.update('notifications', n.id, { read_at: iso(ctx.now) });
    return { ok: true };
  },
  async runMyAlerts(ctx) {
    const p = profileOf(ctx);
    return runAlerts({ ...ctx, mailer: undefined }, p.id);
  },
  async runAlertsAll(ctx) {
    requireAdmin(ctx);
    return runAlerts(ctx);
  },

  // ── EMD / BG register ──
  async guarantees(ctx) {
    const p = profileOf(ctx, VENDOR_ROLES);
    const items = await ctx.repo.list<Guarantee>('guarantees', { eq: { user_id: p.id }, order: { col: 'expires_on', asc: true } });
    const active = items.filter((g) => g.status === 'active');
    return { items, exposure: active.reduce((s, g) => s + (g.amount ?? 0), 0), expiring30: active.filter((g) => g.expires_on && new Date(g.expires_on).getTime() - ctx.now <= 30 * DAY).length };
  },
  async guaranteeSave(ctx, input: Record<string, any>) {
    const p = profileOf(ctx, VENDOR_ROLES);
    const amount = num(input.amount);
    if (amount === null) deny(400, 'Enter the amount');
    const kind = oneOf(input.kind, GUARANTEE_KINDS.map((k) => k.value));
    if (!kind) deny(400, 'Choose the type');
    let tender_label = str(input.tender_label, 200);
    const tender_id = str(input.tender_id, 40);
    if (tender_id && !tender_label) tender_label = (await loadTender(ctx, tender_id).catch(() => null))?.t.title ?? null;
    const row = {
      user_id: p.id, tender_id, tender_label, kind, instrument: oneOf(input.instrument, INSTRUMENTS.map((k) => k.value)), amount,
      issuer: str(input.issuer, 120), number: str(input.number, 60), issued_on: date(input.issued_on)?.slice(0, 10) ?? null,
      expires_on: date(input.expires_on)?.slice(0, 10) ?? null, claim_until: date(input.claim_until)?.slice(0, 10) ?? null,
      status: oneOf(input.status, ['active', 'released', 'forfeited', 'expired']) ?? 'active', notes: str(input.notes, 500),
    };
    if (input.id) {
      const g = await ctx.repo.get<Guarantee>('guarantees', input.id);
      if (!g || g.user_id !== p.id) deny(404, 'Not found');
      return { item: await ctx.repo.update('guarantees', input.id, row) };
    }
    return { item: await ctx.repo.insert('guarantees', row) };
  },
  async guaranteeDelete(ctx, { id }: { id: string }) {
    const p = profileOf(ctx, VENDOR_ROLES);
    const g = await ctx.repo.get<Guarantee>('guarantees', id);
    if (!g || g.user_id !== p.id) deny(404, 'Not found');
    await ctx.repo.remove('guarantees', id);
    return { ok: true };
  },

  // ── document vault ──
  async vault(ctx) {
    const p = profileOf(ctx, VENDOR_ROLES);
    return { items: await ctx.repo.list<VaultDoc>('vault', { eq: { user_id: p.id }, order: { col: 'created_at', asc: false } }) };
  },
  async vaultSave(ctx, input: Record<string, any>) {
    const p = profileOf(ctx, VENDOR_ROLES);
    const title = str(input.title, 200);
    if (!title) deny(400, 'Give the document a title');
    const storage_path = str(input.storage_path, 300);
    if (storage_path && !storage_path.startsWith(`vault/${p.id}/`)) deny(400, 'Invalid file');
    const row = {
      user_id: p.id, doc_type: oneOf(input.doc_type, VAULT_TYPES.map((k) => k.value)) ?? 'other', title, number: str(input.number, 80),
      valid_till: date(input.valid_till)?.slice(0, 10) ?? null, storage_path, notes: str(input.notes, 500),
    };
    if (input.id) {
      const d = await ctx.repo.get<VaultDoc>('vault', input.id);
      if (!d || d.user_id !== p.id) deny(404, 'Not found');
      return { item: await ctx.repo.update('vault', input.id, { ...row, storage_path: storage_path ?? d.storage_path }) };
    }
    return { item: await ctx.repo.insert('vault', row) };
  },
  async vaultDelete(ctx, { id }: { id: string }) {
    const p = profileOf(ctx, VENDOR_ROLES);
    const d = await ctx.repo.get<VaultDoc>('vault', id);
    if (!d || d.user_id !== p.id) deny(404, 'Not found');
    await ctx.repo.remove('vault', id);
    return { ok: true };
  },
  async vaultFileUrl(ctx, { id }: { id: string }) {
    const p = profileOf(ctx, VENDOR_ROLES);
    const d = await ctx.repo.get<VaultDoc>('vault', id);
    if (!d || d.user_id !== p.id || !d.storage_path) deny(404, 'No file');
    if (!ctx.storage) deny(400, 'File downloads are not available in demo mode');
    return { url: await ctx.storage.downloadUrl(d.storage_path) };
  },

  // ── market intelligence (public) ──
  async companies(ctx, { q }: { q?: string }) {
    return { items: companyList(await insightTenders(ctx), q).slice(0, 200) };
  },
  async company(ctx, { slug }: { slug: string }) {
    const prof = companyProfile(await insightTenders(ctx), slug);
    if (!prof) deny(404, 'Company not found');
    return prof;
  },
  async organisations(ctx, { q }: { q?: string }) {
    return { items: organisationList(await insightTenders(ctx), q).slice(0, 300) };
  },
  async organisation(ctx, { slug }: { slug: string }) {
    const prof = organisationProfile(await insightTenders(ctx), slug);
    if (!prof) deny(404, 'Organisation not found');
    return prof;
  },
  async analytics(ctx) {
    return marketAnalytics(await insightTenders(ctx));
  },
  async similarResults(ctx, { id }: { id: string }) {
    const { t } = await loadTender(ctx, id);
    return { items: similarResults(await insightTenders(ctx), t) };
  },
  async makes(ctx, { q }: { q?: string }) {
    const { items } = await ctx.repo.searchTenders({ sort: 'newest' }, { publicOnly: true, limit: 3000, offset: 0 });
    return { items: makesDirectory(items.filter((t) => (t.approved_makes ?? []).length), q) };
  },

  // ── exact lookup by portal tender ID / reference no. ──
  async lookup(ctx, { id }: { id: string }) {
    const raw = str(id, 120);
    if (!raw) return { items: [] };
    const norm = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const { items } = await ctx.repo.searchTenders({ q: raw, life: undefined }, { publicOnly: true, limit: 50, offset: 0 });
    const exact = items.filter((t) => [t.portal_tender_id, t.reference_no].some((x) => x && x.toUpperCase().replace(/[^A-Z0-9]/g, '') === norm));
    return { items: exact };
  },

  // ── bidder-level results ──
  async recordResultBidders(ctx, { tenderId, bidders, result_source_url }: { tenderId: string; bidders: any[]; result_source_url?: string }) {
    const { t, owner } = await loadTender(ctx, tenderId);
    if (!owner) deny(403, 'Only the buyer or Open Machining can record results');
    if (t.bid_end_at && new Date(t.bid_end_at).getTime() > ctx.now) deny(400, 'Results can be recorded only after bid end');
    const rows = (Array.isArray(bidders) ? bidders : []).slice(0, 100).map((b: any) => ({
      name: str(b?.name, 200) ?? '', rank: num(b?.rank), quoted_value: num(b?.quoted_value),
      outcome: oneOf(b?.outcome, ['won', 'l1', 'qualified', 'disqualified', 'lost']),
    })).filter((b) => b.name);
    const sorted = rows.filter((r) => r.quoted_value != null && r.outcome !== 'disqualified').sort((a, b) => a.quoted_value! - b.quoted_value!);
    const winner = rows.find((r) => r.outcome === 'won');
    const patch: Record<string, any> = {
      result_bidders: rows, bidder_count: rows.length, l1_bidder: sorted[0]?.name ?? t.l1_bidder ?? null, l1_value: sorted[0]?.quoted_value ?? t.l1_value ?? null,
      result_source_url: cleanTenderInput({ result_source_url }).result_source_url ?? t.result_source_url ?? null,
    };
    if (winner) Object.assign(patch, { awarded_to: winner.name, awarded_value: winner.quoted_value ?? t.awarded_value ?? null, lifecycle: 'awarded', award_date: t.award_date ?? iso(ctx.now).slice(0, 10) });
    const saved = await ctx.repo.update<Tender>('tenders', t.id, prepareTenderWrite({ ...t, ...patch }) as any);
    await audit(ctx, 'tender.results', 'tender', t.id, { bidders: rows.length });
    return { tender: saved };
  },

  // ── document AI ──
  async analyseTender(ctx, { tenderId, documentIndex, storagePath }: { tenderId: string; documentIndex?: number; storagePath?: string }) {
    const role = roleOf(ctx.principal);
    if (!role) deny(401, 'Sign in to analyse tender documents');
    const { t, owner } = await loadTender(ctx, tenderId);
    if (!ctx.ai || !ctx.storage) deny(400, ctx.demo ? 'Document AI runs on the live backend — the sample analysis on the railway shaft tender shows what it produces.' : 'Document AI is not configured (set ANTHROPIC_API_KEY).');
    // Fair-use limit for non-admins: 10 analyses per user per day.
    if (!isAdmin(ctx) && ctx.principal.kind === 'user') {
      const recent = await ctx.repo.list<{ at: string }>('audit', { eq: { actor_id: ctx.principal.userId, action: 'tender.ai_analyse' }, order: { col: 'at', asc: false }, limit: 10 });
      if (recent.length >= 10 && ctx.now - new Date(recent[9].at).getTime() < DAY) deny(429, 'Daily document analysis limit reached (10). Try again tomorrow.');
    }
    let bytes: ArrayBuffer | null = null;
    let title = 'Uploaded document';
    if (storagePath) {
      const uid = ctx.principal.kind === 'user' ? ctx.principal.userId : 'admin';
      if (!storagePath.startsWith(`analysis/${uid}/`) && !isAdmin(ctx)) deny(400, 'Invalid file');
      if (!ctx.storage.download) deny(400, 'Storage download not available');
      bytes = await ctx.storage.download(storagePath);
    } else {
      const doc = t.documents[documentIndex ?? 0];
      if (!doc) deny(400, 'Upload the tender PDF to analyse it');
      title = doc.title;
      if (doc.storage_path) {
        if (!owner && !(await myCapability(ctx))) deny(403, 'Create your capability profile to analyse private documents');
        bytes = await ctx.storage.download!(doc.storage_path);
      } else if (doc.url) {
        const res = await fetch(doc.url, { signal: AbortSignal.timeout(30_000) }).catch(() => null);
        if (!res || !res.ok) deny(502, 'Could not download the document from the portal (many portals need a CAPTCHA or block servers) — download it yourself and upload the PDF.');
        bytes = await res.arrayBuffer();
      }
    }
    if (!bytes) deny(400, 'No document to analyse');
    const head = new Uint8Array(bytes.slice(0, 5));
    if (String.fromCharCode(...Array.from(head)) !== '%PDF-') deny(400, 'Only PDF documents can be analysed');
    if (bytes.byteLength > 30 * 1024 * 1024) deny(400, 'PDF is larger than 30 MB');
    const pdfBase64 = Buffer.from(bytes).toString('base64');
    const summary = await ctx.ai.analyse({ pdfBase64, title, tenderTitle: t.title });
    const saved = await ctx.repo.update<Tender>('tenders', t.id, prepareTenderWrite({
      ...t, ai_summary: summary, ai_extracted_at: iso(ctx.now),
      approved_makes: Array.from(new Set([...(t.approved_makes ?? []), ...summary.approved_makes])).slice(0, 50),
    }) as any);
    await audit(ctx, 'tender.ai_analyse', 'tender', t.id, { source: title });
    return { tender: saved };
  },

  async applyAiFields(ctx, { tenderId }: { tenderId: string }) {
    const { t, owner } = await loadTender(ctx, tenderId);
    if (!owner) deny(403, 'Only the buyer or Open Machining can apply extracted fields');
    const ex = t.ai_summary?.extracted;
    if (!ex) deny(400, 'No extracted fields');
    const clean = cleanTenderInput(ex as Record<string, any>);
    // Only fill fields that are empty; never overwrite curated values.
    const fill: Record<string, any> = {};
    for (const [k, v] of Object.entries(clean)) {
      const cur = (t as any)[k];
      if (v !== null && v !== undefined && (cur === null || cur === undefined || (Array.isArray(cur) && !cur.length))) fill[k] = v;
    }
    const update: Record<string, any> = { ...fill, last_verified_at: iso(ctx.now) };
    if (t.lifecycle === 'open' && t.moderation_status === 'approved') {
      const seq = await writeCorrigendum(ctx, t, diffTender(t, fill).filter((c) => c.field === 'bid_end_at'), 'manual', 'Dates updated from tender document');
      if (seq) update.corrigendum_count = seq;
    }
    const saved = await ctx.repo.update<Tender>('tenders', t.id, prepareTenderWrite({ ...t, ...update }) as any);
    await audit(ctx, 'tender.ai_apply', 'tender', t.id, { fields: Object.keys(fill) });
    return { tender: saved, applied: Object.keys(fill) };
  },

  /** Go / no-go for a vendor: fit score on stated + AI-extracted fields, plus document checklist vs vault. */
  async goNoGo(ctx, { tenderId }: { tenderId: string }) {
    const p = profileOf(ctx, VENDOR_ROLES);
    const { t } = await loadTender(ctx, tenderId);
    const cap = await myCapability(ctx);
    if (!cap) deny(400, 'Create your capability profile first');
    const ex = t.ai_summary?.extracted ?? {};
    const merged: Tender = { ...t };
    for (const [k, v] of Object.entries(ex)) {
      const cur = (merged as any)[k];
      if (v !== null && v !== undefined && (cur === null || cur === undefined || (Array.isArray(cur) && !cur.length))) (merged as any)[k] = v;
    }
    const m = matchTender(merged, cap, { now: ctx.now, ignorePrefilters: true, ignoreVisibility: true })!;
    const vault = await ctx.repo.list<VaultDoc>('vault', { eq: { user_id: p.id } });
    const fromFields: { text: string; page?: number | null }[] = [];
    if (!t.ai_summary) {
      fromFields.push({ text: 'GST registration' }, { text: 'PAN' });
      if (t.emd_exempt_mse) fromFields.push({ text: 'Udyam / MSE certificate (for EMD exemption)' });
      if (t.elig_min_avg_turnover) fromFields.push({ text: 'CA-certified turnover certificate' });
      if (t.elig_min_experience_years || t.elig_similar_work) fromFields.push({ text: 'Past purchase orders / completion certificates' });
      if (t.required_certifications.length) fromFields.push({ text: 'ISO / quality certificates' });
      if (t.required_registrations.length) fromFields.push({ text: 'Vendor registration / approval letter' });
      if (t.bidder_type === 'oem_or_dealer') fromFields.push({ text: 'OEM authorisation' });
    }
    const needed = [...(t.ai_summary?.required_documents ?? []), ...fromFields].map((d) => {
      const type = DOC_KEYWORDS.find(([re]) => re.test(d.text))?.[1] ?? null;
      const have = type ? vault.find((v) => v.doc_type === type) : undefined;
      const expired = !!have?.valid_till && t.bid_end_at != null && new Date(have.valid_till) < new Date(t.bid_end_at);
      return { text: d.text, page: d.page ?? null, type, status: !type ? 'check' : have ? (expired ? 'expired' : 'ready') : 'missing', vaultTitle: have?.title ?? null };
    });
    const missing = needed.filter((n) => n.status === 'missing' || n.status === 'expired').length;
    const decision = m.verdict === 'not_eligible' ? 'no_go' : m.verdict === 'eligible_with_partner' ? 'go_with_partner' : missing || m.verdict === 'unknown' || !t.ai_summary ? 'review' : 'go';
    return { decision, match: m, documents: needed, highRisks: (t.ai_summary?.risks ?? []).filter((r) => r.severity === 'high'), usedAi: !!t.ai_summary };
  },

  /** Server-generated outreach evidence snapshot (fixed timestamp, report id, content hash). */
  async outreachReport(ctx, { id }: { id: string }) {
    const { t, owner } = await loadTender(ctx, id);
    if (!owner) deny(403, 'Only the buyer can generate the outreach report');
    const outreach = await ctx.repo.list<{ profile_id?: string | null; channel: string; created_at: string }>('outreach', { eq: { tender_id: t.id }, order: { col: 'created_at', asc: true } });
    const matches = await ctx.repo.list<{ score: number }>('matches', { eq: { tender_id: t.id } });
    const generatedAt = iso(ctx.now);
    const body = JSON.stringify({ tender: t.id, portal_tender_id: t.portal_tender_id, listed: t.created_at, bid_end: t.bid_end_at, outreach: outreach.map((o) => [o.channel, o.created_at]), generatedAt });
    const hash = await sha256Hex(body);
    const reportId = `OMR-${generatedAt.slice(0, 10).replace(/-/g, '')}-${hash.slice(0, 8).toUpperCase()}`;
    await audit(ctx, 'tender.outreach_report', 'tender', t.id, { reportId, hash });
    return {
      reportId, generatedAt, hash, notifications: outreach.length,
      notifiedVendors: new Set(outreach.map((o) => o.profile_id).filter(Boolean)).size,
      matched: matches.filter((m) => m.score >= 50).length,
    };
  },

  // ── public API keys (admin) ──
  async apiKeys(ctx) {
    requireAdmin(ctx);
    const items = await ctx.repo.list<ApiKey>('api_keys', { order: { col: 'created_at', asc: false } });
    return { items: items.map(({ key_hash, ...k }) => k) };
  },
  async revokeApiKey(ctx, { id }: { id: string }) {
    requireAdmin(ctx);
    await ctx.repo.update('api_keys', id, { revoked_at: iso(ctx.now) });
    await audit(ctx, 'api_key.revoke', 'api_key', id);
    return { ok: true };
  },
};

// createApiKey needs a hash function that differs server/browser; registered in ops.ts.
export async function createApiKey(ctx: Ctx, name: string, hash: (s: string) => Promise<string>) {
  requireAdmin(ctx);
  const n = str(name, 80);
  if (!n) throw new HttpError(400, 'Name the key');
  const bytes = new Uint8Array(24);
  (globalThis.crypto as Crypto).getRandomValues(bytes);
  const key = `omk_${Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('')}`;
  await ctx.repo.insert('api_keys', { name: n, prefix: key.slice(0, 10), key_hash: await hash(key), created_by: ctx.principal.kind === 'admin' ? ctx.principal.label : 'admin' });
  await audit(ctx, 'api_key.create', 'api_key', null, { name: n });
  return { key, prefix: key.slice(0, 10) };
}

export async function sha256Hex(s: string) {
  const buf = await (globalThis.crypto as Crypto).subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Everyone affected by a change: savers, bidders (asked to re-confirm), invitees and strong matches. */
async function notifyAffected(ctx: Ctx, t: Tender, title: string, dedupe: string) {
  const users = new Map<string, string | undefined>();
  for (const it of await ctx.repo.list<PipelineItem>('pipeline', { eq: { tender_id: t.id } })) users.set(it.user_id, undefined);
  for (const b of await ctx.repo.list<Bid>('bids', { eq: { tender_id: t.id } })) if (b.status === 'submitted') users.set(b.submitted_by, 'You have quoted — review the change and revise or confirm your quote.');
  for (const i of await ctx.repo.list<Invite>('invites', { eq: { tender_id: t.id } })) {
    const o = await ownerOfCapability(ctx, i.profile_id);
    if (o && !users.has(o)) users.set(o, undefined);
  }
  const stored = await ctx.repo.list<{ profile_id: string; score: number }>('matches', { eq: { tender_id: t.id } });
  const strong = stored.length
    ? stored.filter((m) => m.score >= 50).map((m) => m.profile_id)
    : (await ctx.repo.list<Capability>('capabilities')).filter((c) => (matchTender(t, c, { now: ctx.now, ignorePrefilters: true, ignoreVisibility: true })?.score ?? 0) >= 60).map((c) => c.id);
  // Invite-only RFQs: only invitees and bidders hear about changes.
  if (t.visibility !== 'invite_only') {
    for (const pid of strong) {
      const o = await ownerOfCapability(ctx, pid);
      if (o && !users.has(o)) users.set(o, undefined);
    }
  }
  for (const [uid, body] of Array.from(users.entries())) await notify(ctx, uid, { kind: 'corrigendum', title, body, link: `/tenders/${t.id}#corrigenda`, dedupe });
}

/** Wrap existing operations to emit notifications on events. */
export function installEventNotifications() {
  const wrap = (name: string, after: (ctx: Ctx, input: any, result: any) => Promise<void>) => {
    const orig = ops[name];
    if (!orig || (orig as any).__wrapped) return;
    const fn = async (ctx: Ctx, input: any) => {
      const result = await orig(ctx, input);
      try {
        await after(ctx, input, result);
      } catch (e) {
        console.warn(`[tenders] notification after ${name} failed`, e);
      }
      return result;
    };
    (fn as any).__wrapped = true;
    ops[name] = fn;
  };

  wrap('invite', async (ctx, { tenderId, profileId }) => {
    const t = await ctx.repo.get<Tender>('tenders', tenderId);
    await notify(ctx, await ownerOfCapability(ctx, profileId), { kind: 'invite', title: `Invited to quote: ${t?.title ?? 'RFQ'}`, body: `Quotes due ${formatDate(t?.bid_end_at)}`, link: `/tenders/${tenderId}`, dedupe: `invite:${tenderId}:${profileId}` });
  });
  wrap('award', async (ctx, { tenderId, bidId }) => {
    const t = await ctx.repo.get<Tender>('tenders', tenderId);
    for (const b of await ctx.repo.list<Bid>('bids', { eq: { tender_id: tenderId } })) {
      if (b.status === 'withdrawn') continue;
      const won = b.id === bidId;
      await notify(ctx, b.submitted_by, { kind: 'award', title: won ? `You won: ${t?.title}` : `Not awarded: ${t?.title}`, body: won ? 'The buyer will contact you with the purchase order.' : 'Thank you for quoting. The RFQ was awarded to another vendor.', link: `/tenders/${tenderId}`, dedupe: `award:${tenderId}:${b.id}` });
    }
  });
  wrap('askQuestion', async (ctx, { tenderId }) => {
    const t = await ctx.repo.get<Tender>('tenders', tenderId);
    if (t?.posted_by) await notify(ctx, t.posted_by, { kind: 'clarification', title: `New clarification question: ${t.title}`, body: 'Answer once for all bidders from the control room.', link: `/tenders/dashboard/tenders/${tenderId}`, dedupe: `ask:${tenderId}:${ctx.now}` });
  });
  wrap('answerQuestion', async (ctx, { questionId }) => {
    const q = await ctx.repo.get<Question>('questions', questionId);
    if (!q) return;
    const t = await ctx.repo.get<Tender>('tenders', q.tender_id);
    const recipients = new Set<string>([q.asked_by]);
    if (q.visibility === 'all_bidders') {
      for (const b of await ctx.repo.list<Bid>('bids', { eq: { tender_id: q.tender_id } })) recipients.add(b.submitted_by);
      for (const i of await ctx.repo.list<Invite>('invites', { eq: { tender_id: q.tender_id } })) {
        const o = await ownerOfCapability(ctx, i.profile_id);
        if (o) recipients.add(o);
      }
    }
    for (const uid of Array.from(recipients)) await notify(ctx, uid, { kind: 'clarification', title: `Clarification published: ${t?.title}`, link: `/tenders/${q.tender_id}#clarifications`, dedupe: `qa:${q.id}:${q.answered_at}` });
  });
  wrap('updateInterest', async (ctx, { id, status }, result) => {
    if (!status || result?.item?.status !== status) return;
    const i = await ctx.repo.get<Interest>('interests', id);
    if (!i) return;
    await notify(ctx, i.user_id, { kind: 'request_update', title: `Your request is now “${status.replace('_', ' ')}”`, link: '/tenders/dashboard', dedupe: `int:${id}:${status}` });
  });
  wrap('updateTender', async (ctx, { id }, result) => {
    const t: Tender = result?.tender;
    if (!t || !t.corrigendum_count || !result?.changes?.length) return;
    await notifyAffected(ctx, t, `Corrigendum issued: ${t.title}`, `cor:${id}:${t.corrigendum_count}`);
  });
  wrap('cancelTender', async (ctx, { tenderId }, result) => {
    const t: Tender = result?.tender;
    if (t) await notifyAffected(ctx, t, `Tender cancelled: ${t.title}`, `cancel:${tenderId}`);
  });
  wrap('moderateTender', async (ctx, { id, decision, note }) => {
    const t = await ctx.repo.get<Tender>('tenders', id);
    if (!t?.posted_by) return;
    await notify(ctx, t.posted_by, { kind: 'request_update', title: decision === 'approve' ? `Published: ${t.title}` : `Not published: ${t.title}`, body: decision === 'approve' ? 'Matched vendors can now see your tender.' : note ?? undefined, link: `/tenders/dashboard/tenders/${id}`, dedupe: `mod:${id}:${decision}` });
  });
  wrap('verifyProfile', async (ctx, { id, decision }) => {
    await notify(ctx, id, { kind: 'request_update', title: decision === 'verify' ? 'Your buyer account is verified' : 'Your buyer verification was declined', body: decision === 'verify' ? 'Your tenders now carry the verified badge and publish without review.' : 'Contact Open Machining if you think this is a mistake.', link: '/tenders/dashboard', dedupe: `verify:${id}:${decision}` });
  });
}

export { slugify };
