// GeM (bidplus.gem.gov.in) crawler for /tenders.
//
// Uses the same public, anonymous JSON search that GeM's own "Advance Search"
// page calls (no login, no CAPTCHA): open the page for a session + CSRF
// cookie, then POST /search-bids page by page, one ministry at a time.
// A cursor in tm_crawl_state lets successive runs walk all configured
// ministries within serverless time limits.
//
// GeM blocks most traffic from outside India: deploy the crawl route to an
// Indian region (Vercel bom1). Failures are recorded in tm_crawl_runs, never
// hidden.

import type { Repo } from '../repo';
import { ingestTenders } from '../service';
import { guessState } from '../taxonomy';
import { adminCtx } from './context';

const BASE = 'https://bidplus.gem.gov.in';
const ADVANCE_SEARCH = `${BASE}/advance-search`;
const SEARCH_BIDS = `${BASE}/search-bids`;
const CSRF_COOKIE = 'csrf_gem_cookie';
const CSRF_FIELD = 'csrf_bd_gem_nk';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36';
const PAUSE_MS = 700; // polite gap between page requests

export const DEFAULT_GEM_MINISTRIES = [
  'Ministry of Defence',
  'Ministry of Railways',
  'Ministry of Heavy Industries',
  'Ministry of Power',
  'Ministry of Petroleum and Natural Gas',
  'Ministry of Steel',
  'Department of Space',
  'Department of Atomic Energy',
  'Ministry of Coal',
  'Ministry of Ports, Shipping and Waterways',
  'Ministry of Home Affairs',
  'Ministry of Science and Technology',
];

export function gemMinistries() {
  const env = (process.env.TENDERS_GEM_MINISTRIES || '').split(',').map((s) => s.trim()).filter(Boolean);
  return env.length ? env : DEFAULT_GEM_MINISTRIES;
}

export class GemCrawlError extends Error {}

const first = (doc: Record<string, any>, key: string) => {
  const v = doc[key];
  return Array.isArray(v) ? v[0] : v;
};

function gemTimestamp(v: unknown): string | null {
  if (typeof v !== 'string' || v.startsWith('-')) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function sectorFor(ministry: string) {
  const m = ministry.toLowerCase();
  if (m.includes('defence')) return { sector: 'Defence', industry: 'defence' };
  if (m.includes('railway')) return { sector: 'Railways', industry: 'railways' };
  if (m.includes('power') || m.includes('coal')) return { sector: 'PSU', industry: 'power' };
  if (m.includes('petroleum')) return { sector: 'PSU', industry: 'oil_gas' };
  if (m.includes('steel') || m.includes('heavy industr')) return { sector: 'PSU', industry: 'heavy_engineering' };
  if (m.includes('space') || m.includes('atomic')) return { sector: 'Government', industry: 'aerospace' };
  return { sector: 'Government', industry: null };
}

/** Map one GeM search document to a tm_tenders input row. */
export function gemDocToRow(doc: Record<string, any>, ministryQueried: string): Record<string, any> | null {
  const bidNumber = String(first(doc, 'b_bid_number') ?? '').trim();
  if (!bidNumber) return null;
  const bidId = String(first(doc, 'b_id') ?? '').trim();
  const bidType = Number(first(doc, 'b_bid_type'));
  const docPath = bidType === 5 ? 'showdirectradocumentPdf' : bidType === 2 ? 'showradocumentPdf' : 'showbidDocument';
  const ministry = String(first(doc, 'ba_official_details_minName') ?? '').trim() || ministryQueried;
  const deptRaw = String(first(doc, 'ba_official_details_deptName') ?? '').trim();
  const department = deptRaw === 'NA' ? '' : deptRaw;
  const category = String(first(doc, 'b_category_name') ?? '').trim() || 'GeM bid';
  const quantity = String(first(doc, 'b_total_quantity') ?? '').trim();
  const url = bidId ? `${BASE}/${docPath}/${bidId}` : `${BASE}/all-bids`;
  // Any location-like field GeM includes helps place the tender in a state.
  const locText = Object.entries(doc)
    .filter(([k]) => /state|city|location|address|consignee/i.test(k))
    .map(([, v]) => (Array.isArray(v) ? v.join(' ') : String(v ?? '')))
    .join(' ');
  const ra = bidType === 2 || bidType === 5;
  return {
    source_portal: 'gem',
    source_portal_name: 'GeM',
    portal_tender_id: bidNumber,
    reference_no: bidNumber,
    source_url: url,
    title: category,
    ministry,
    department: department || null,
    organisation: department || ministry,
    buyer: [ministry, department].filter(Boolean).join(' · '),
    ...sectorFor(ministry),
    state: guessState(`${locText} ${department}`),
    procurement_category: /service|hiring|manpower|maintenance|repair/i.test(category) ? 'services' : 'goods',
    procurement_type: ra ? 'gem_ra' : 'gem_bid',
    reverse_auction: ra,
    quantity_summary: quantity ? `${quantity} (total quantity)` : null,
    published_at: gemTimestamp(first(doc, 'final_start_date_sort')),
    bid_end_at: gemTimestamp(first(doc, 'final_end_date_sort')),
    documents: [{ kind: 'tender_document', title: 'Bid document on GeM', url, access: 'public' }],
  };
}

async function openSession(): Promise<{ cookie: string; token: string }> {
  let res: Response;
  try {
    res = await fetch(ADVANCE_SEARCH, { headers: { 'User-Agent': UA }, cache: 'no-store', signal: AbortSignal.timeout(20_000) });
  } catch (e: any) {
    throw new GemCrawlError(
      `Could not connect to GeM (${e?.cause?.code || e?.name || 'network error'}). GeM blocks most traffic from outside India — run this from an Indian server region (Vercel bom1).`
    );
  }
  if (!res.ok) throw new GemCrawlError(`GeM returned HTTP ${res.status} when opening a session.`);
  const setCookies: string[] = (res.headers as any).getSetCookie?.() ?? [res.headers.get('set-cookie') ?? ''];
  const pairs = setCookies.map((c) => c.split(';')[0]).filter((c) => c.includes('='));
  const token = pairs.find((p) => p.startsWith(`${CSRF_COOKIE}=`))?.split('=')[1];
  if (!token) throw new GemCrawlError(`GeM did not return the ${CSRF_COOKIE} cookie — its page format may have changed.`);
  return { cookie: pairs.join('; '), token };
}

async function searchPage(session: { cookie: string; token: string }, ministry: string, page: number) {
  const payload = { searchType: 'ministry-search', ministry, buyerState: '', organization: '', department: '', bidEndFromMin: '', bidEndToMin: '', page };
  const res = await fetch(SEARCH_BIDS, {
    method: 'POST',
    headers: {
      'User-Agent': UA,
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      Accept: 'application/json, text/javascript, */*; q=0.01',
      'X-Requested-With': 'XMLHttpRequest',
      Referer: ADVANCE_SEARCH,
      Origin: BASE,
      Cookie: session.cookie,
    },
    body: new URLSearchParams({ payload: JSON.stringify(payload), [CSRF_FIELD]: session.token }),
    cache: 'no-store',
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new GemCrawlError(`GeM search returned HTTP ${res.status} (${ministry}, page ${page}).`);
  const json = await res.json().catch(() => null);
  const block = json?.response?.response;
  if (!block) throw new GemCrawlError(`GeM search returned an unexpected response (${ministry}, page ${page}).`);
  return { numFound: Number(block.numFound) || 0, docs: (block.docs ?? []) as Record<string, any>[] };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Quick reachability check used by the admin "Test GeM connection" button. */
export async function probeGem() {
  const started = Date.now();
  const session = await openSession();
  const { numFound, docs } = await searchPage(session, gemMinistries()[0], 1);
  return { ok: true, ms: Date.now() - started, ministry: gemMinistries()[0], numFound, sample: docs.slice(0, 3).map((d) => gemDocToRow(d, gemMinistries()[0])) };
}

interface Cursor { ministryIndex: number; page: number; lap: number }

/**
 * One crawl run: continues from the saved cursor, reads pages until the time
 * budget is used, ingests rows (insert new, update changed, corrigenda for
 * bid-end changes) and records the run.
 */
export async function runGemCrawl(repo: Repo, { budgetMs = 45_000, maxPages = 60 } = {}) {
  const started = Date.now();
  const ministries = gemMinistries();
  const run = await repo.insert('crawl_runs', { source: 'gem', started_at: new Date().toISOString(), fetched: 0, inserted: 0, updated: 0, corrigenda: 0, detail: {} });
  const stateRow = await repo.get<{ source: string; cursor: Cursor }>('crawl_state', 'gem', 'source');
  let cursor: Cursor = { ministryIndex: 0, page: 1, lap: 0, ...(stateRow?.cursor ?? {}) };
  if (cursor.ministryIndex >= ministries.length) cursor = { ministryIndex: 0, page: 1, lap: cursor.lap + 1 };

  const ctx = adminCtx(repo);
  const totals = { fetched: 0, inserted: 0, updated: 0, corrigenda: 0, errors: 0 };
  const perMinistry: Record<string, { pages: number; fetched: number; numFound: number }> = {};
  let message = '';
  let ok = true;
  try {
    const session = await openSession();
    let pages = 0;
    while (pages < maxPages && Date.now() - started < budgetMs) {
      const ministry = ministries[cursor.ministryIndex];
      const { numFound, docs } = await searchPage(session, ministry, cursor.page);
      pages++;
      const stat = (perMinistry[ministry] ??= { pages: 0, fetched: 0, numFound });
      stat.pages++;
      stat.numFound = numFound;
      const want = ministry.toLowerCase();
      const rows = docs
        .map((d) => gemDocToRow(d, ministry))
        .filter((r): r is Record<string, any> => !!r && String(r.ministry).toLowerCase() === want);
      stat.fetched += rows.length;
      totals.fetched += rows.length;
      if (rows.length) {
        const res = await ingestTenders(ctx, rows, 'crawler');
        totals.inserted += res.inserted;
        totals.updated += res.updated;
        totals.corrigenda += res.corrigenda;
        totals.errors += res.errors.length;
      }
      const done = !docs.length || cursor.page * Math.max(docs.length, 1) >= numFound;
      if (done) {
        cursor = cursor.ministryIndex + 1 >= ministries.length
          ? { ministryIndex: 0, page: 1, lap: cursor.lap + 1 }
          : { ministryIndex: cursor.ministryIndex + 1, page: 1, lap: cursor.lap };
      } else cursor = { ...cursor, page: cursor.page + 1 };
      // Persist progress after every page so a timed-out run resumes where it stopped.
      await repo.upsert('crawl_state', { source: 'gem', cursor, updated_at: new Date().toISOString() }, ['source']);
      await sleep(PAUSE_MS);
    }
    message = `Read ${pages} page(s); next: ${ministries[cursor.ministryIndex]} page ${cursor.page}`;
  } catch (e: any) {
    ok = false;
    message = e instanceof GemCrawlError ? e.message : `GeM crawl failed: ${e?.message || e}`;
    console.error('[tenders/gem]', message);
  }

  await repo.upsert('crawl_state', { source: 'gem', cursor, updated_at: new Date().toISOString() }, ['source']);
  // Mark tenders whose bid end passed as under evaluation is computed at read time; nothing to do here.
  const summary = { ...totals, ok, message, cursor, perMinistry, ms: Date.now() - started };
  await repo.update('crawl_runs', (run as any).id, {
    finished_at: new Date().toISOString(), ok, fetched: totals.fetched, inserted: totals.inserted, updated: totals.updated,
    corrigenda: totals.corrigenda, message, detail: { perMinistry, cursor, errors: totals.errors, ms: summary.ms },
  });
  return summary;
}
