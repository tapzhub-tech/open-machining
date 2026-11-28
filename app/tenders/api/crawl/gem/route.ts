// GeM crawl for /tenders.
//   GET  — scheduled run (Vercel Cron sends "Authorization: Bearer $CRON_SECRET").
//   POST — admin: {"action":"run"} or {"action":"probe"} (connection test).
// GeM blocks foreign traffic, so this must execute in India.
export const dynamic = 'force-dynamic';
export const preferredRegion = 'bom1';
export const maxDuration = 60;

import { NextResponse } from 'next/server';
import { getLiveRepo, principalFromRequest } from '../../../_lib/server/context';
import { GemCrawlError, probeGem, runGemCrawl } from '../../../_lib/server/gem-crawler';

function cronAuthorised(request: Request) {
  const secret = (process.env.CRON_SECRET || '').trim();
  const header = request.headers.get('authorization') || '';
  return !!secret && header === `Bearer ${secret}`;
}

export async function GET(request: Request) {
  if (!cronAuthorised(request)) {
    const p = await principalFromRequest(request);
    if (p.kind !== 'admin') return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const repo = getLiveRepo();
  if (!repo) return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  const summary = await runGemCrawl(repo);
  return NextResponse.json(summary, { status: summary.ok ? 200 : 502 });
}

export async function POST(request: Request) {
  const p = await principalFromRequest(request);
  if (p.kind !== 'admin') return NextResponse.json({ error: 'Admin only' }, { status: 403 });
  const body = await request.json().catch(() => ({}));
  if (body?.action === 'probe') {
    try {
      return NextResponse.json({ ...(await probeGem()), region: process.env.VERCEL_REGION ?? 'local' });
    } catch (e: any) {
      const message = e instanceof GemCrawlError ? e.message : `GeM probe failed: ${e?.message || e}`;
      return NextResponse.json({ ok: false, error: message, region: process.env.VERCEL_REGION ?? 'local' }, { status: 502 });
    }
  }
  const repo = getLiveRepo();
  if (!repo) return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  const summary = await runGemCrawl(repo);
  return NextResponse.json({ ...summary, region: process.env.VERCEL_REGION ?? 'local' }, { status: summary.ok ? 200 : 502 });
}
