// GET /tenders/api/ics/<id> — calendar file for a public tender's key dates.
export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { getPublicRepo } from '../../../_lib/server/context';
import { isPublicTender } from '../../../_lib/repo';
import { isSampleId } from '../../../_lib/sample-data';
import { MemoryRepo } from '../../../_lib/repo';
import { makeSampleDb } from '../../../_lib/sample-data';
import { buildIcs } from '../../../_lib/ics';
import type { Tender } from '../../../_lib/types';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { repo } = await getPublicRepo();
  let t = await repo.get<Tender>('tenders', id);
  if (!t && isSampleId(id)) t = await new MemoryRepo(makeSampleDb()).get<Tender>('tenders', id);
  if (!t || !isPublicTender(t)) return NextResponse.json({ error: 'Tender not found' }, { status: 404 });
  const url = new URL(`/tenders/${t.id}`, request.url).toString();
  return new NextResponse(buildIcs(t, url), {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="tender-${(t.portal_tender_id ?? t.id).replace(/[^A-Za-z0-9-]/g, '_')}.ics"`,
    },
  });
}
