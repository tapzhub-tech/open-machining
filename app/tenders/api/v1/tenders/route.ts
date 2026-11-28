// GET /tenders/api/v1/tenders?<filters>&page=N — public read-only tender search.
// Same filter keys as the /tenders URL (see /tenders/api-docs). Requires x-api-key.
export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { PAGE_SIZE, parseFilters } from '../../../_lib/filters';
import { getLiveRepo } from '../../../_lib/server/context';
import { publicTender, requireApiKey } from '../../../_lib/server/api-auth';

export async function GET(request: Request) {
  const denied = await requireApiKey(request);
  if (denied) return denied;
  const repo = getLiveRepo();
  if (!repo) return NextResponse.json({ error: 'API is not configured' }, { status: 503 });
  const url = new URL(request.url);
  const f = parseFilters(url.searchParams, { life: ['open'] });
  const page = Math.max(1, f.page ?? 1);
  const { items, total } = await repo.searchTenders(f, { publicOnly: true, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE });
  return NextResponse.json({ page, page_size: PAGE_SIZE, total, items: items.map(publicTender) });
}
