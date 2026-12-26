// Supabase implementation of Repo (server only; uses the service-role client).

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Tender } from '../types';
import { type Query, type Repo, RepoError, type SearchScope, type Table } from '../repo';
import { type TenderFilters, applyFiltersToQuery, applySortToQuery } from '../filters';

const TABLES: Record<Table, string> = {
  tenders: 'tm_tenders', profiles: 'tm_profiles', capabilities: 'tm_capabilities', pipeline: 'tm_pipeline',
  saved_searches: 'tm_saved_searches', matches: 'tm_matches', invites: 'tm_invites', bids: 'tm_bids', questions: 'tm_questions',
  interests: 'tm_interests', outreach: 'tm_outreach', corrigenda: 'tm_corrigenda', private: 'tm_private', audit: 'tm_audit',
  crawl_runs: 'tm_crawl_runs', crawl_state: 'tm_crawl_state', vendors: 'tm_vendors', machines: 'tm_machines',
  notifications: 'tm_notifications', guarantees: 'tm_guarantees', vault: 'tm_vault', api_keys: 'tm_api_keys',
  orders_received: 'tm_orders_received', orders_placed: 'tm_orders_placed',
};
// Vendor registrations are maintained outside the app for now (seeded by migration 009).
const READ_ONLY: Table[] = ['vendors', 'machines'];

// Columns returned for listings (avoid shipping tsvector).
const TENDER_COLS = '*';

function fail(error: { message: string; code?: string } | null, what: string): never {
  const msg = error?.message ?? 'unknown error';
  if (error?.code === '42P01' || /relation .* does not exist/i.test(msg))
    throw new RepoError(`Database table missing for ${what}. Run supabase/migrations/006_tender_management.sql.`);
  if (error?.code === '23505') throw new RepoError('This record already exists');
  throw new RepoError(`${what}: ${msg}`);
}

function strip<T extends Record<string, any>>(row: T): T {
  const { search_tsv, search_codes, ...rest } = row as any;
  return rest as T;
}

export class SupabaseRepo implements Repo {
  kind = 'supabase' as const;
  constructor(private db: SupabaseClient) {}

  private t(table: Table, write = false) {
    if (write && READ_ONLY.includes(table)) throw new RepoError(`${table} is read-only from /tenders`);
    return this.db.from(TABLES[table]);
  }

  async list<T = any>(table: Table, q: Query = {}): Promise<T[]> {
    let query: any = this.t(table).select(table === 'tenders' ? TENDER_COLS : '*');
    for (const [k, v] of Object.entries(q.eq ?? {})) query = v === null ? query.is(k, null) : query.eq(k, v);
    for (const [k, v] of Object.entries(q.in ?? {})) query = query.in(k, v);
    if (q.order) query = query.order(q.order.col, { ascending: q.order.asc ?? true, nullsFirst: false });
    query = query.limit(q.limit ?? 5000);
    const { data, error } = await query;
    if (error) fail(error, `list ${table}`);
    return (data ?? []).map(strip) as T[];
  }

  async get<T = any>(table: Table, id: string, idCol = 'id'): Promise<T | null> {
    if (idCol === 'id' && !/^[0-9a-f-]{36}$/i.test(id)) return null;
    const { data, error } = await this.t(table).select('*').eq(idCol, id).maybeSingle();
    if (error) fail(error, `get ${table}`);
    return data ? (strip(data) as T) : null;
  }

  async insert<T = any>(table: Table, row: Record<string, unknown>): Promise<T> {
    const { data, error } = await this.t(table, true).insert(row).select('*').single();
    if (error) fail(error, `insert ${table}`);
    return strip(data) as T;
  }

  async update<T = any>(table: Table, id: string, patch: Record<string, unknown>, idCol = 'id'): Promise<T> {
    const clean = { ...patch };
    delete (clean as any).id;
    delete (clean as any).created_at;
    delete (clean as any).search_tsv;
    delete (clean as any).search_codes;
    const { data, error } = await this.t(table, true).update(clean).eq(idCol, id).select('*').single();
    if (error) fail(error, `update ${table}`);
    return strip(data) as T;
  }

  async upsert<T = any>(table: Table, row: Record<string, unknown>, conflict: string[]): Promise<T> {
    const { data, error } = await this.t(table, true).upsert(row, { onConflict: conflict.join(',') }).select('*').single();
    if (error) fail(error, `upsert ${table}`);
    return strip(data) as T;
  }

  async remove(table: Table, id: string, idCol = 'id') {
    const { error } = await this.t(table, true).delete().eq(idCol, id);
    if (error) fail(error, `delete ${table}`);
  }

  async searchTenders(f: TenderFilters, scope: SearchScope): Promise<{ items: Tender[]; total: number }> {
    let query: any = this.t('tenders').select(TENDER_COLS, { count: 'exact' });
    if (scope.publicOnly) query = query.eq('visibility', 'public').eq('moderation_status', 'approved').neq('lifecycle', 'draft');
    if (f.q) {
      const code = f.q.toUpperCase().replace(/[^A-Z0-9]/g, '');
      const text = f.q.replace(/"/g, ' ').trim();
      if (code.length >= 5 && /\d/.test(code)) query = query.or(`search_tsv.wfts(simple)."${text}",search_codes.ilike."%${code}%"`);
      else query = query.textSearch('search_tsv', f.q, { type: 'websearch', config: 'simple' });
    }
    for (const term of f.ex ?? []) query = query.not('search_tsv', 'plfts(simple)', term);
    query = applyFiltersToQuery(query, f);
    query = applySortToQuery(query, f.sort === 'relevance' ? 'closing' : f.sort);
    query = query.range(scope.offset, scope.offset + scope.limit - 1);
    const { data, error, count } = await query;
    if (error) fail(error, 'search tenders');
    return { items: (data ?? []).map(strip) as Tender[], total: count ?? 0 };
  }
}
