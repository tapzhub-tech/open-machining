// Server context: repository selection (Supabase or sample), caller identity
// (Supabase JWT or the existing ADMIN_PASSWORD), and file storage.

import { timingSafeEqual } from 'crypto';
import { supabaseAdmin } from '@/lib/supabase';
import type { Principal, Profile } from '../types';
import { MemoryRepo, type Repo } from '../repo';
import { makeSampleDb } from '../sample-data';
import type { Ctx, Mailer } from '../service';
import { createAiAdapter } from './ai';
import { SupabaseRepo } from './supabase-repo';

export const BUCKET = 'tm-tender-files';

export function isLive() {
  return !!(process.env.NEXT_PUBLIC_SUPABASE_URL && supabaseAdmin);
}

let sampleRepo: MemoryRepo | null = null;
function getSampleRepo() {
  // Rebuilt every 10 minutes so relative sample dates stay fresh.
  if (!sampleRepo || Date.now() - sampleBuiltAt > 600_000) {
    sampleRepo = new MemoryRepo(makeSampleDb());
    sampleBuiltAt = Date.now();
  }
  return sampleRepo;
}
let sampleBuiltAt = 0;

let hasRowsCache: { at: number; value: boolean } | null = null;
async function liveHasTenders(): Promise<boolean> {
  if (hasRowsCache && Date.now() - hasRowsCache.at < 60_000) return hasRowsCache.value;
  const { count, error } = await supabaseAdmin!.from('tm_tenders').select('id', { count: 'exact', head: true });
  const value = !error && (count ?? 0) > 0;
  if (error) console.warn('[tenders] tm_tenders not readable (has migration 006 run?):', error.message);
  hasRowsCache = { at: Date.now(), value };
  return value;
}

/**
 * Repo for public pages. Falls back to sample data when Supabase is not
 * configured or the tenders table is still empty.
 */
export async function getPublicRepo(): Promise<{ repo: Repo; isSample: boolean }> {
  if (isLive() && (await liveHasTenders())) return { repo: new SupabaseRepo(supabaseAdmin!), isSample: false };
  return { repo: getSampleRepo(), isSample: true };
}

/** Repo for authenticated operations (never sample when live). */
export function getLiveRepo(): Repo | null {
  return isLive() ? new SupabaseRepo(supabaseAdmin!) : null;
}

function isAdminPassword(token: string) {
  const pw = (process.env.ADMIN_PASSWORD || '').trim();
  if (!pw || !token) return false;
  const a = Buffer.from(token);
  const b = Buffer.from(pw);
  return a.length === b.length && timingSafeEqual(a, b);
}

const failures = new Map<string, number[]>();
function clientKey(request: Request) {
  return (request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'local').split(',')[0].trim();
}

export async function principalFromRequest(request: Request): Promise<Principal> {
  const header = request.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) return { kind: 'anon' };
  const key = clientKey(request);
  const recent = (failures.get(key) ?? []).filter((t) => Date.now() - t < 15 * 60_000);
  // Shared admin password: throttle guessing (10 wrong tries per 15 minutes per client).
  if (recent.length >= 10 && !token.includes('.')) return { kind: 'anon' };
  if (isAdminPassword(token)) return { kind: 'admin', userId: null, label: 'admin (shared password)' };
  if (!token.includes('.')) {
    // Not a JWT and not the admin password → count as a failed admin attempt.
    recent.push(Date.now());
    failures.set(key, recent);
    return { kind: 'anon' };
  }
  if (!supabaseAdmin || process.env.NEXT_PUBLIC_TENDERS_ACCOUNTS !== 'on') return { kind: 'anon' }; // accounts switched off
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data.user) return { kind: 'anon' };
  const { data: profile } = await supabaseAdmin.from('tm_profiles').select('*').eq('id', data.user.id).maybeSingle();
  if (profile?.role === 'admin') return { kind: 'admin', userId: null, label: `admin:${data.user.email}` };
  return { kind: 'user', userId: data.user.id, email: data.user.email ?? '', profile: (profile as Profile) ?? null };
}

export function storageAdapter(): Ctx['storage'] {
  if (!supabaseAdmin) return undefined;
  const bucket = supabaseAdmin.storage.from(BUCKET);
  return {
    async uploadUrl(path) {
      const { data, error } = await bucket.createSignedUploadUrl(path);
      if (error || !data) throw new Error(`Could not prepare upload: ${error?.message}`);
      return { url: data.signedUrl, token: data.token };
    },
    async downloadUrl(path) {
      const { data, error } = await bucket.createSignedUrl(path, 600);
      if (error || !data) throw new Error(`Could not sign download: ${error?.message}`);
      return data.signedUrl;
    },
    async download(path) {
      const { data, error } = await bucket.download(path);
      if (error || !data) throw new Error(`Could not read file: ${error?.message}`);
      return data.arrayBuffer();
    },
  };
}

let ai: ReturnType<typeof createAiAdapter> | null = null;
export function aiAdapter() {
  if (ai === null) ai = createAiAdapter();
  return ai;
}

/** SendGrid mailer (same env vars the existing RFQ notifications use). */
export function mailer(): Mailer | undefined {
  const key = process.env.SENDGRID_API_KEY;
  if (!key || !key.startsWith('SG.')) return undefined;
  const fromEmail = process.env.FROM_EMAIL || 'no-reply@openmachining.com';
  const fromName = process.env.FROM_NAME || 'Open Machining Tenders';
  return {
    async send(to, subject, text) {
      try {
        const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
          body: JSON.stringify({ personalizations: [{ to: [{ email: to }], subject: subject.slice(0, 180) }], from: { email: fromEmail, name: fromName }, content: [{ type: 'text/plain', value: text }] }),
        });
        return res.status === 202;
      } catch (e) {
        console.warn('[tenders] email failed', e);
        return false;
      }
    },
  };
}

export function govtDomains() {
  const extra = (process.env.TENDERS_GOVT_DOMAINS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  return ['gov.in', 'nic.in', ...extra];
}

export function adminCtx(repo: Repo): Ctx {
  return { repo, principal: { kind: 'admin', userId: null, label: 'crawler' }, now: Date.now(), govtDomains: govtDomains() };
}
