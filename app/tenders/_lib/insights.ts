// Market intelligence computed from public tender results (bidder lists, L1,
// awards). Pure functions — same code for the server and demo mode.

import type { ResultBidder, Tender } from './types';
import { effectiveLifecycle } from './filters';
import { slugify } from './taxonomy';

export interface CompanyBid {
  tenderId: string;
  title: string;
  buyer: string;
  organisation: string;
  date: string | null;
  value: number | null;
  quoted: number | null;
  rank: number | null;
  outcome: string;
  won: boolean;
  sector: string;
  processes: string[];
  rivals: { name: string; rank: number | null; quoted: number | null; won: boolean }[];
}

export interface CompanySummary {
  slug: string;
  name: string;
  bids: number;
  wins: number;
  winRate: number;
  wonValue: number;
  lastSeen: string | null;
  sectors: string[];
}

function bidderRows(t: Tender): ResultBidder[] {
  const rows = [...(t.result_bidders ?? [])];
  const has = (n?: string | null) => !!n && rows.some((r) => r.name.toLowerCase() === n.toLowerCase());
  if (t.awarded_to && !has(t.awarded_to)) rows.push({ name: t.awarded_to, rank: 1, quoted_value: t.awarded_value ?? null, outcome: 'won' });
  if (t.l1_bidder && !has(t.l1_bidder)) rows.push({ name: t.l1_bidder, rank: 1, quoted_value: t.l1_value ?? null, outcome: t.awarded_to ? 'l1' : 'won' });
  return rows;
}

const isWin = (r: ResultBidder, t: Tender) =>
  r.outcome === 'won' || (!!t.awarded_to && r.name.toLowerCase() === t.awarded_to.toLowerCase());

export function companyIndex(tenders: Tender[]) {
  const map = new Map<string, { name: string; bids: CompanyBid[] }>();
  for (const t of tenders) {
    const rows = bidderRows(t);
    if (!rows.length) continue;
    for (const r of rows) {
      const slug = slugify(r.name);
      if (!slug) continue;
      const entry = map.get(slug) ?? { name: r.name, bids: [] };
      entry.bids.push({
        tenderId: t.id, title: t.title, buyer: t.buyer, organisation: t.organisation ?? t.buyer,
        date: t.award_date ?? t.bid_end_at ?? null, value: t.value ?? null, quoted: r.quoted_value ?? null,
        rank: r.rank ?? null, outcome: r.outcome ?? (isWin(r, t) ? 'won' : 'lost'), won: isWin(r, t), sector: t.sector,
        processes: t.process_tags,
        rivals: rows.filter((x) => x !== r).map((x) => ({ name: x.name, rank: x.rank ?? null, quoted: x.quoted_value ?? null, won: isWin(x, t) })),
      });
      map.set(slug, entry);
    }
  }
  return map;
}

export function companyList(tenders: Tender[], q?: string): CompanySummary[] {
  const out: CompanySummary[] = [];
  companyIndex(tenders).forEach((e, slug) => {
    if (q && !e.name.toLowerCase().includes(q.toLowerCase())) return;
    const wins = e.bids.filter((b) => b.won);
    out.push({
      slug, name: e.name, bids: e.bids.length, wins: wins.length, winRate: e.bids.length ? wins.length / e.bids.length : 0,
      wonValue: wins.reduce((s, b) => s + (b.quoted ?? 0), 0),
      lastSeen: e.bids.map((b) => b.date).filter(Boolean).sort().pop() ?? null,
      sectors: Array.from(new Set(e.bids.map((b) => b.sector))),
    });
  });
  return out.sort((a, b) => b.wonValue - a.wonValue || b.bids - a.bids);
}

export function companyProfile(tenders: Tender[], slug: string) {
  const e = companyIndex(tenders).get(slug);
  if (!e) return null;
  const wins = e.bids.filter((b) => b.won);
  const h2h = new Map<string, { name: string; met: number; beat: number; lostTo: number }>();
  for (const b of e.bids) {
    for (const r of b.rivals) {
      const k = slugify(r.name);
      const row = h2h.get(k) ?? { name: r.name, met: 0, beat: 0, lostTo: 0 };
      row.met++;
      const meBetter = b.won || (b.rank != null && r.rank != null && b.rank < r.rank);
      const themBetter = r.won || (b.rank != null && r.rank != null && r.rank < b.rank);
      if (meBetter) row.beat++;
      else if (themBetter) row.lostTo++;
      h2h.set(k, row);
    }
  }
  const byOrg = new Map<string, number>();
  for (const b of e.bids) byOrg.set(b.organisation, (byOrg.get(b.organisation) ?? 0) + 1);
  const procs = new Map<string, number>();
  for (const b of e.bids) for (const p of b.processes) procs.set(p, (procs.get(p) ?? 0) + 1);
  // Price position: quoted vs estimate where both known.
  const vsEstimate = e.bids.filter((b) => b.quoted && b.value).map((b) => ((b.quoted! - b.value!) / b.value!) * 100);
  return {
    slug, name: e.name,
    bids: e.bids.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')),
    stats: {
      bids: e.bids.length, wins: wins.length, winRate: e.bids.length ? wins.length / e.bids.length : 0,
      wonValue: wins.reduce((s, b) => s + (b.quoted ?? 0), 0),
      avgVsEstimate: vsEstimate.length ? vsEstimate.reduce((s, x) => s + x, 0) / vsEstimate.length : null,
    },
    competitors: Array.from(h2h.entries()).map(([s, r]) => ({ slug: s, ...r })).sort((a, b) => b.met - a.met).slice(0, 10),
    buyers: Array.from(byOrg.entries()).map(([name, n]) => ({ name, slug: slugify(name), n })).sort((a, b) => b.n - a.n),
    processes: Array.from(procs.entries()).sort((a, b) => b[1] - a[1]).map(([p]) => p),
  };
}

export function organisationList(tenders: Tender[], q?: string) {
  const map = new Map<string, { name: string; total: number; open: number; awarded: number; value: number }>();
  for (const t of tenders) {
    const name = t.organisation || t.buyer;
    if (!name || (q && !name.toLowerCase().includes(q.toLowerCase()))) continue;
    const k = slugify(name);
    const row = map.get(k) ?? { name, total: 0, open: 0, awarded: 0, value: 0 };
    row.total++;
    const l = effectiveLifecycle(t);
    if (l === 'open') row.open++;
    if (l === 'awarded') { row.awarded++; row.value += t.awarded_value ?? 0; }
    map.set(k, row);
  }
  return Array.from(map.entries()).map(([slug, r]) => ({ slug, ...r })).sort((a, b) => b.total - a.total);
}

export function organisationProfile(tenders: Tender[], slug: string) {
  const list = tenders.filter((t) => slugify(t.organisation || t.buyer) === slug);
  if (!list.length) return null;
  const awarded = list.filter((t) => effectiveLifecycle(t) === 'awarded');
  const winners = new Map<string, { name: string; wins: number; value: number }>();
  const participants = new Map<string, number>();
  for (const t of awarded) {
    for (const r of bidderRows(t)) {
      participants.set(r.name, (participants.get(r.name) ?? 0) + 1);
      if (isWin(r, t)) {
        const w = winners.get(r.name) ?? { name: r.name, wins: 0, value: 0 };
        w.wins++;
        w.value += r.quoted_value ?? t.awarded_value ?? 0;
        winners.set(r.name, w);
      }
    }
  }
  const bidders = awarded.map((t) => t.bidder_count).filter((n): n is number => n != null);
  const savings = awarded.filter((t) => t.value && t.awarded_value).map((t) => ((t.awarded_value! - t.value!) / t.value!) * 100);
  const states = new Map<string, number>();
  for (const t of list) if (t.state) states.set(t.state, (states.get(t.state) ?? 0) + 1);
  return {
    slug, name: list[0].organisation || list[0].buyer,
    open: list.filter((t) => effectiveLifecycle(t) === 'open'),
    awarded: awarded.sort((a, b) => (b.award_date ?? '').localeCompare(a.award_date ?? '')),
    stats: {
      total: list.length, awarded: awarded.length, awardedValue: awarded.reduce((s, t) => s + (t.awarded_value ?? 0), 0),
      avgBidders: bidders.length ? bidders.reduce((s, x) => s + x, 0) / bidders.length : null,
      avgVsEstimate: savings.length ? savings.reduce((s, x) => s + x, 0) / savings.length : null,
    },
    winners: Array.from(winners.values()).sort((a, b) => b.wins - a.wins || b.value - a.value).map((w) => ({ ...w, slug: slugify(w.name) })),
    participants: participants.size,
    states: Array.from(states.entries()).sort((a, b) => b[1] - a[1]),
  };
}

const monthKey = (iso?: string | null) => (iso ? iso.slice(0, 7) : null);

export function marketAnalytics(tenders: Tender[]) {
  const count = (fn: (t: Tender) => string | null | undefined, list = tenders) => {
    const m = new Map<string, { n: number; value: number }>();
    for (const t of list) {
      const k = fn(t);
      if (!k) continue;
      const r = m.get(k) ?? { n: 0, value: 0 };
      r.n++;
      r.value += t.value ?? 0;
      m.set(k, r);
    }
    return Array.from(m.entries()).map(([key, r]) => ({ key, ...r })).sort((a, b) => b.n - a.n);
  };
  const months = new Map<string, { month: string; floated: number; awarded: number; floatedValue: number; awardedValue: number }>();
  for (const t of tenders) {
    const fm = monthKey(t.published_at ?? t.created_at);
    if (fm) {
      const r = months.get(fm) ?? { month: fm, floated: 0, awarded: 0, floatedValue: 0, awardedValue: 0 };
      r.floated++;
      r.floatedValue += t.value ?? 0;
      months.set(fm, r);
    }
    const am = monthKey(t.award_date);
    if (am) {
      const r = months.get(am) ?? { month: am, floated: 0, awarded: 0, floatedValue: 0, awardedValue: 0 };
      r.awarded++;
      r.awardedValue += t.awarded_value ?? 0;
      months.set(am, r);
    }
  }
  const band = (v?: number | null) => (!v ? 'Not disclosed' : v < 10_00_000 ? '< ₹10 L' : v < 1_00_00_000 ? '₹10 L–1 Cr' : v < 10_00_00_000 ? '₹1–10 Cr' : '> ₹10 Cr');
  const awarded = tenders.filter((t) => t.awarded_value && t.value);
  const open = tenders.filter((t) => effectiveLifecycle(t) === 'open');
  return {
    totals: {
      tenders: tenders.length, open: open.length, openValue: open.reduce((s, t) => s + (t.value ?? 0), 0),
      awarded: tenders.filter((t) => effectiveLifecycle(t) === 'awarded').length,
      avgVsEstimate: awarded.length ? awarded.reduce((s, t) => s + ((t.awarded_value! - t.value!) / t.value!) * 100, 0) / awarded.length : null,
    },
    bySource: count((t) => t.source_portal_name || t.source_portal),
    byCategory: count((t) => t.procurement_category),
    byState: count((t) => t.site_state ?? t.state).slice(0, 15),
    bySector: count((t) => t.sector),
    byProcess: (() => {
      const m = new Map<string, number>();
      for (const t of open) for (const p of t.process_tags) m.set(p, (m.get(p) ?? 0) + 1);
      return Array.from(m.entries()).map(([key, n]) => ({ key, n })).sort((a, b) => b.n - a.n).slice(0, 12);
    })(),
    byValueBand: count((t) => band(t.value)),
    monthly: Array.from(months.values()).sort((a, b) => a.month.localeCompare(b.month)).slice(-12),
  };
}

/** Past results comparable to a tender: same organisation or overlapping processes. */
export function similarResults(tenders: Tender[], t: Tender, limit = 6) {
  const org = slugify(t.organisation || t.buyer);
  return tenders
    .filter((x) => x.id !== t.id && (x.awarded_value || x.l1_value))
    .map((x) => {
      const overlap = x.process_tags.filter((p) => t.process_tags.includes(p)).length;
      const sameOrg = slugify(x.organisation || x.buyer) === org;
      return { x, score: overlap * 2 + (sameOrg ? 3 : 0) + (x.procurement_category === t.procurement_category ? 1 : 0) };
    })
    .filter((r) => r.score >= 2)
    .sort((a, b) => b.score - a.score || (b.x.award_date ?? '').localeCompare(a.x.award_date ?? ''))
    .slice(0, limit)
    .map(({ x }) => ({
      id: x.id, title: x.title, buyer: x.buyer, award_date: x.award_date, value: x.value ?? null,
      winning: x.awarded_value ?? x.l1_value ?? null, winner: x.awarded_to ?? x.l1_bidder ?? null, bidders: x.bidder_count ?? null,
      vsEstimate: x.value && (x.awarded_value ?? x.l1_value) ? (((x.awarded_value ?? x.l1_value)! - x.value) / x.value) * 100 : null,
    }));
}

export function makesDirectory(tenders: Tender[], q?: string) {
  const m = new Map<string, { make: string; tenders: { id: string; title: string; buyer: string; lifecycle: string; winner: string | null }[] }>();
  for (const t of tenders) {
    for (const make of t.approved_makes ?? []) {
      if (q && !make.toLowerCase().includes(q.toLowerCase())) continue;
      const k = make.toLowerCase();
      const row = m.get(k) ?? { make, tenders: [] };
      row.tenders.push({ id: t.id, title: t.title, buyer: t.buyer, lifecycle: effectiveLifecycle(t), winner: t.awarded_to ?? null });
      m.set(k, row);
    }
  }
  return Array.from(m.values()).sort((a, b) => b.tenders.length - a.tenders.length);
}
