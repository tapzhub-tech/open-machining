import { notFound } from 'next/navigation';
import { STATES, slugify } from '../../_lib/taxonomy';
import { LandingList } from '../../_components/landing';

export const dynamic = 'force-dynamic';

const find = (slug: string) => STATES.find((s) => slugify(s.label) === slug);

export async function generateMetadata({ params }: { params: Promise<{ state: string }> }) {
  const s = find((await params).state);
  return s ? { title: `${s.label} tenders — government, PSU & private | Open Machining`, description: `Open tenders in ${s.label}: GeM, state eProcurement, PSU and private RFQs, matched to manufacturing capability.` } : {};
}

export default async function StatePage({ params }: { params: Promise<{ state: string }> }) {
  const s = find((await params).state);
  if (!s) notFound();
  return (
    <LandingList
      title={`Tenders in ${s.label}`}
      intro={`Open government, PSU, defence, railway and private tenders for supply, works and services in ${s.label} — with EMD, MSE exemptions and closing dates. Includes works whose site is in ${s.label}.`}
      filters={{ site: [s.value] }}
      related={STATES.filter((x) => x.value !== s.value).slice(0, 12).map((x) => ({ href: `/tenders/in/${slugify(x.label)}`, label: x.label }))}
    />
  );
}
