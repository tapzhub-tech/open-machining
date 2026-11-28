// GET /tenders/api/v1/tenders/<id> — one public tender with its corrigenda. Requires x-api-key.
export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { isPublicTender } from '../../../../_lib/repo';
import type { Corrigendum, Tender } from '../../../../_lib/types';
import { getLiveRepo } from '../../../../_lib/server/context';
import { publicTender, requireApiKey } from '../../../../_lib/server/api-auth';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireApiKey(request);
  if (denied) return denied;
  const repo = getLiveRepo();
  if (!repo) return NextResponse.json({ error: 'API is not configured' }, { status: 503 });
  const { id } = await params;
  const t = await repo.get<Tender>('tenders', id);
  if (!t || !isPublicTender(t)) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const corrigenda = await repo.list<Corrigendum>('corrigenda', { eq: { tender_id: id }, order: { col: 'seq', asc: true } });
  return NextResponse.json({ tender: publicTender(t), corrigenda });
}
