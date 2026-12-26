// Storage abstraction. The service layer talks only to `Repo`, so the same
// business rules run against Supabase (server) and an in-memory store (demo
// mode in the browser, sample data on the server).

import type { Tender } from './types';
import { type TenderFilters, filterTendersInMemory, sortTenders } from './filters';

export type Table =
  | 'tenders' | 'profiles' | 'capabilities' | 'pipeline' | 'saved_searches' | 'matches' | 'invites' | 'bids'
  | 'questions' | 'interests' | 'outreach' | 'corrigenda' | 'private' | 'audit' | 'crawl_runs' | 'crawl_state'
  | 'notifications' | 'guarantees' | 'vault' | 'api_keys'
  // vendor registrations and their machines (tm_vendors / tm_machines)
  | 'vendors' | 'machines'
  // admin order book (tm_orders_received / tm_orders_placed)
  | 'orders_received' | 'orders_placed';

export interface Query {
  eq?: Record<string, unknown>;
  in?: Record<string, unknown[]>;
  order?: { col: string; asc?: boolean };
  limit?: number;
}

export interface SearchScope {
  publicOnly: boolean;
  limit: number;
  offset: number;
}

export interface Repo {
  kind: 'memory' | 'supabase';
  list<T = any>(table: Table, q?: Query): Promise<T[]>;
  get<T = any>(table: Table, id: string, idCol?: string): Promise<T | null>;
  insert<T = any>(table: Table, row: Record<string, unknown>): Promise<T>;
  update<T = any>(table: Table, id: string, patch: Record<string, unknown>, idCol?: string): Promise<T>;
  upsert<T = any>(table: Table, row: Record<string, unknown>, conflict: string[]): Promise<T>;
  remove(table: Table, id: string, idCol?: string): Promise<void>;
  searchTenders(f: TenderFilters, scope: SearchScope): Promise<{ items: Tender[]; total: number }>;
}

export class RepoError extends Error {}

export function newId() {
  const c: any = typeof globalThis !== 'undefined' ? (globalThis as any).crypto : undefined;
  if (c?.randomUUID) return c.randomUUID() as string;
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export type MemoryData = Partial<Record<Table, any[]>>;

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

export function isPublicTender(t: Pick<Tender, 'visibility' | 'moderation_status' | 'lifecycle'>) {
  return t.visibility === 'public' && t.moderation_status === 'approved' && t.lifecycle !== 'draft';
}

export class MemoryRepo implements Repo {
  kind = 'memory' as const;
  constructor(public data: MemoryData, private onChange?: (data: MemoryData) => void) {}

  private rows(table: Table) {
    return (this.data[table] ??= []);
  }
  private changed() {
    this.onChange?.(this.data);
  }

  async list<T = any>(table: Table, q: Query = {}): Promise<T[]> {
    let out = this.rows(table).filter((r) => {
      for (const [k, v] of Object.entries(q.eq ?? {})) if ((r[k] ?? null) !== (v ?? null)) return false;
      for (const [k, v] of Object.entries(q.in ?? {})) if (!v.includes(r[k])) return false;
      return true;
    });
    if (q.order) {
      const { col, asc = true } = q.order;
      out = [...out].sort((a, b) => {
        const x = a[col], y = b[col];
        if (x === y) return 0;
        if (x === null || x === undefined) return 1;
        if (y === null || y === undefined) return -1;
        return (x < y ? -1 : 1) * (asc ? 1 : -1);
      });
    }
    if (q.limit) out = out.slice(0, q.limit);
    return clone(out) as T[];
  }

  async get<T = any>(table: Table, id: string, idCol = 'id'): Promise<T | null> {
    const r = this.rows(table).find((x) => x[idCol] === id);
    return r ? (clone(r) as T) : null;
  }

  async insert<T = any>(table: Table, row: Record<string, unknown>): Promise<T> {
    const now = new Date().toISOString();
    const r: Record<string, any> = { created_at: now, ...row };
    if (!r.id && table !== 'private' && table !== 'crawl_state') r.id = newId();
    if (table === 'tenders' && r.portal_tender_id) {
      const dup = this.rows(table).find((x) => x.source_portal === r.source_portal && x.portal_tender_id === r.portal_tender_id);
      if (dup) throw new RepoError('A tender with this portal tender ID already exists');
    }
    this.rows(table).push(r);
    this.changed();
    return clone(r) as T;
  }

  async update<T = any>(table: Table, id: string, patch: Record<string, unknown>, idCol = 'id'): Promise<T> {
    const r = this.rows(table).find((x) => x[idCol] === id);
    if (!r) throw new RepoError('Not found');
    Object.assign(r, patch, { updated_at: new Date().toISOString() });
    this.changed();
    return clone(r) as T;
  }

  async upsert<T = any>(table: Table, row: Record<string, unknown>, conflict: string[]): Promise<T> {
    const r = this.rows(table).find((x) => conflict.every((c) => x[c] === row[c]));
    if (r) {
      Object.assign(r, row, { updated_at: new Date().toISOString() });
      this.changed();
      return clone(r) as T;
    }
    return this.insert<T>(table, row);
  }

  async remove(table: Table, id: string, idCol = 'id') {
    this.data[table] = this.rows(table).filter((x) => x[idCol] !== id);
    this.changed();
  }

  async searchTenders(f: TenderFilters, scope: SearchScope) {
    let items = this.rows('tenders') as Tender[];
    if (scope.publicOnly) items = items.filter(isPublicTender);
    items = sortTenders(filterTendersInMemory(items, f), f.sort ?? (f.q ? 'relevance' : 'closing'), f.q);
    return { items: clone(items.slice(scope.offset, scope.offset + scope.limit)), total: items.length };
  }
}
