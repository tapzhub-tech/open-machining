// Public API key check (x-api-key header). Keys are stored as SHA-256 hashes.

import { createHash } from 'crypto';
import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

const hits = new Map<string, number[]>(); // best-effort per-instance rate limit
const LIMIT = 60; // requests per minute per key

export async function requireApiKey(request: Request): Promise<NextResponse | null> {
  const key = request.headers.get('x-api-key')?.trim();
  if (!key) return NextResponse.json({ error: 'Missing x-api-key header' }, { status: 401 });
  if (!supabaseAdmin) return NextResponse.json({ error: 'API is not configured' }, { status: 503 });
  const hash = createHash('sha256').update(key).digest('hex');
  const { data } = await supabaseAdmin.from('tm_api_keys').select('id, revoked_at').eq('key_hash', hash).maybeSingle();
  if (!data || data.revoked_at) return NextResponse.json({ error: 'Invalid or revoked API key' }, { status: 401 });
  const now = Date.now();
  const recent = (hits.get(data.id) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= LIMIT) return NextResponse.json({ error: 'Rate limit: 60 requests per minute' }, { status: 429 });
  recent.push(now);
  hits.set(data.id, recent);
  if (recent.length === 1) await supabaseAdmin.from('tm_api_keys').update({ last_used_at: new Date().toISOString() }).eq('id', data.id);
  return null;
}

/** Fields exposed by the public API (never internal ids of users or moderation data). */
const PUBLIC_FIELDS = [
  'id', 'source_portal', 'source_portal_name', 'portal_tender_id', 'reference_no', 'source_url', 'source_fetched_at', 'title', 'description',
  'buyer', 'ministry', 'organisation', 'department', 'sector', 'verified_buyer', 'state', 'city', 'site_state', 'site_location',
  'procurement_category', 'procurement_type', 'bid_system', 'evaluation_method', 'reverse_auction', 'process_tags', 'materials', 'industry',
  'system_tags', 'value', 'emd_amount', 'emd_exempt_mse', 'tender_fee', 'tender_fee_exempt_mse', 'pbg_pct', 'mse_relaxation',
  'startup_relaxation', 'mse_purchase_preference', 'ppp_mii', 'jv_allowed', 'elig_min_avg_turnover', 'elig_min_experience_years',
  'elig_similar_work', 'elig_similar_work_min_value', 'required_certifications', 'required_registrations', 'contractor_class_required',
  'bidder_type', 'items', 'quantity_summary', 'delivery_period_days', 'drawings_availability', 'published_at', 'prebid_at', 'bid_end_at',
  'bid_opening_at', 'lifecycle', 'bid_mode', 'corrigendum_count', 'bidder_count', 'l1_bidder', 'l1_value', 'awarded_to', 'awarded_value',
  'award_date', 'result_source_url', 'result_bidders', 'approved_makes', 'updated_at',
];

/** Allowlisted public fields only (never user ids, moderation, admin tags, AI internals or storage paths). */
export function publicTender(t: Record<string, any>) {
  const out: Record<string, any> = {};
  for (const k of PUBLIC_FIELDS) if (k in t) out[k] = t[k];
  out.documents = (t.documents ?? []).filter((d: any) => d.url && (!d.access || d.access === 'public')).map((d: any) => ({ kind: d.kind, title: d.title, url: d.url }));
  return out;
}
