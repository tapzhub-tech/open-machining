// Daily alerts: saved-search digests, deadline / pre-bid reminders, corrigenda,
// EMD/BG and vault expiry → in-app notifications + one email digest per user.
// GET: Vercel Cron ("Authorization: Bearer $CRON_SECRET") or admin.
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

import { NextResponse } from 'next/server';
import { runAlerts } from '../../../_lib/service-v2';
import '../../../_lib/ops';
import { adminCtx, getLiveRepo, mailer, principalFromRequest } from '../../../_lib/server/context';

export async function GET(request: Request) {
  const secret = (process.env.CRON_SECRET || '').trim();
  const cron = !!secret && request.headers.get('authorization') === `Bearer ${secret}`;
  if (!cron && (await principalFromRequest(request)).kind !== 'admin') return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const repo = getLiveRepo();
  if (!repo) return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  const result = await runAlerts({ ...adminCtx(repo), mailer: mailer() });
  return NextResponse.json({ ok: true, ...result, email: mailer() ? 'sendgrid' : 'not configured (in-app only)' });
}
