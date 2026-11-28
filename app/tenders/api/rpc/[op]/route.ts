// POST /tenders/api/rpc/<op> — every /tenders operation. Auth: Supabase access
// token or the existing ADMIN_PASSWORD as a Bearer token. Each operation
// enforces its own permissions (app/tenders/_lib/service.ts).
export const dynamic = 'force-dynamic';
export const maxDuration = 60; // document AI can take up to a minute

import { NextResponse } from 'next/server';
import { HttpError, ops, runOp } from '../../../_lib/ops';
import { aiAdapter, getLiveRepo, govtDomains, mailer, principalFromRequest, storageAdapter } from '../../../_lib/server/context';

// Read-only operations that anonymous visitors may call.
const PUBLIC_OPS = new Set(['search', 'getTender', 'trackView', 'networkCapacity', 'searchVendors', 'getVendor', 'me', 'companies', 'company', 'organisations', 'organisation', 'analytics', 'similarResults', 'makes', 'lookup']);

// One counted view per client per tender per 6 hours (best effort, per instance).
const seenViews = new Map<string, number>();
function firstView(request: Request, id: unknown) {
  const ip = (request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'local').split(',')[0].trim();
  const key = `${ip}|${String(id)}`;
  const now = Date.now();
  if ((seenViews.get(key) ?? 0) > now - 6 * 3_600_000) return false;
  seenViews.set(key, now);
  if (seenViews.size > 50_000) seenViews.clear();
  return true;
}

export async function POST(request: Request, { params }: { params: Promise<{ op: string }> }) {
  const { op } = await params;
  if (!(op in ops)) return NextResponse.json({ error: 'Unknown operation' }, { status: 404 });

  const repo = getLiveRepo();
  if (!repo) {
    return NextResponse.json(
      { error: 'Tenders backend is not configured (set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY). Use demo mode meanwhile.', demo: true },
      { status: 503 }
    );
  }

  const input = await request.json().catch(() => ({}));
  if (op === 'trackView' && !firstView(request, (input as any)?.id)) return NextResponse.json({ ok: true, counted: false });
  try {
    const principal = await principalFromRequest(request);
    if (principal.kind === 'anon' && !PUBLIC_OPS.has(op)) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
    const result = await runOp({ repo, principal, now: Date.now(), govtDomains: govtDomains(), storage: storageAdapter(), ai: aiAdapter(), mailer: mailer() }, op, input);
    return NextResponse.json(result ?? {});
  } catch (e: any) {
    if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error(`[tenders/rpc/${op}]`, e);
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
  }
}
