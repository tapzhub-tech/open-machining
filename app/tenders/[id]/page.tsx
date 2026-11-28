import type { Metadata } from 'next';
import { getPublicTender, networkCapacityFor } from '../_lib/server/public-data';
import { TenderDetailView } from '../_components/tender-detail';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const d = await getPublicTender(id).catch(() => null);
  if (!d) return { title: 'Tender | Open Machining', robots: { index: false } };
  return { title: `${d.tender.title} | Tenders | Open Machining`, description: `${d.tender.buyer} — ${d.tender.portal_tender_id ?? ''}` };
}

export default async function TenderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string }> }) {
  const { id } = await params;
  const { from } = await searchParams;
  const d = await getPublicTender(id).catch(() => null);
  const capacity = d ? await networkCapacityFor(id) : null;
  // Non-public tenders (invite-only, drafts, pending) are loaded client-side with the caller's token.
  return <TenderDetailView id={id} initial={d ? { tender: d.tender, corrigenda: d.corrigenda } : null} isSample={d?.isSample} capacity={capacity} from={from} />;
}
