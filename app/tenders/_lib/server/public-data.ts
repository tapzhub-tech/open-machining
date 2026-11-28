// Server-side reads for public /tenders pages (anonymous caller rules).

import type { CrawlRun, Corrigendum, Tender } from '../types';
import { type TenderFilters, PAGE_SIZE } from '../filters';
import { MemoryRepo, isPublicTender } from '../repo';
import { isSampleId, makeSampleDb } from '../sample-data';
import { type PublicVendor } from '../service';
import { ops, type Ctx } from '../ops';
import { getPublicRepo } from './context';

const anon = (repo: Ctx['repo']): Ctx => ({ repo, principal: { kind: 'anon' }, now: Date.now() });

export async function searchPublic(f: TenderFilters) {
  const { repo, isSample } = await getPublicRepo();
  const page = Math.max(1, f.page ?? 1);
  try {
    const res = await repo.searchTenders(f, { publicOnly: true, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE });
    return { ...res, isSample, page, error: null as string | null };
  } catch (e: any) {
    console.error('[tenders] search failed', e);
    return { items: [] as Tender[], total: 0, isSample, page, error: 'Search is temporarily unavailable.' };
  }
}

/** Public tender + corrigenda, or null (invite-only/draft tenders load client-side). */
export async function getPublicTender(id: string): Promise<{ tender: Tender; corrigenda: Corrigendum[]; isSample: boolean } | null> {
  const { repo, isSample } = await getPublicRepo();
  let r = repo;
  let sample = isSample;
  let t = await repo.get<Tender>('tenders', id).catch(() => null);
  if (!t && isSampleId(id)) {
    r = new MemoryRepo(makeSampleDb());
    t = await r.get<Tender>('tenders', id);
    sample = true;
  }
  if (!t || !isPublicTender(t)) return null;
  const corrigenda = await r.list<Corrigendum>('corrigenda', { eq: { tender_id: t.id }, order: { col: 'seq', asc: false } });
  return { tender: t, corrigenda, isSample: sample };
}

export async function networkCapacityFor(id: string) {
  const { repo } = await getPublicRepo();
  try {
    return await ops.networkCapacity(anon(repo), { id });
  } catch {
    return null;
  }
}

export async function lastCrawl(): Promise<CrawlRun | null> {
  const { repo } = await getPublicRepo();
  try {
    return (await repo.list<CrawlRun>('crawl_runs', { eq: { source: 'gem' }, order: { col: 'started_at', asc: false }, limit: 1 }))[0] ?? null;
  } catch {
    return null;
  }
}

export async function openCountsBySource(): Promise<Record<string, number>> {
  const { repo } = await getPublicRepo();
  const out: Record<string, number> = {};
  for (const src of ['gem', 'cppp', 'defproc', 'ireps', 'state_eproc', 'psu', 'private']) {
    try {
      out[src] = (await repo.searchTenders({ src: [src], life: ['open'] }, { publicOnly: true, limit: 1, offset: 0 })).total;
    } catch {
      out[src] = 0;
    }
  }
  return out;
}

export async function vendorsPublic(f: Record<string, any>) {
  const { repo, isSample } = await getPublicRepo();
  // Vendor profiles: use the same repo; when sample tenders are shown, sample vendors are too.
  const res = await ops.searchVendors(anon(repo), f);
  return { ...res, isSample };
}

export async function vendorPublic(id: string): Promise<PublicVendor | null> {
  const { repo } = await getPublicRepo();
  try {
    return (await ops.getVendor(anon(repo), { id })).vendor;
  } catch {
    if (isSampleId(id)) return (await ops.getVendor(anon(new MemoryRepo(makeSampleDb())), { id }).catch(() => null))?.vendor ?? null;
    return null;
  }
}

/** Run a public read-only insight op (companies, analytics, …) with sample fallback. */
export async function insightPublic<T = any>(op: string, input: Record<string, unknown> = {}): Promise<{ data: T | null; isSample: boolean }> {
  const { repo, isSample } = await getPublicRepo();
  try {
    return { data: (await ops[op](anon(repo), input)) as T, isSample };
  } catch {
    return { data: null, isSample };
  }
}
