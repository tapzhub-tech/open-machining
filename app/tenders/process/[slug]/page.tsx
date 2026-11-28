import { notFound } from 'next/navigation';
import { PROCESSES } from '../../_lib/taxonomy';
import { LandingList } from '../../_components/landing';

export const dynamic = 'force-dynamic';

const find = (slug: string) => PROCESSES.find((p) => p.value === slug.replace(/-/g, '_'));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const p = find((await params).slug);
  return p ? { title: `${p.label} tenders in India | Open Machining`, description: `Open Indian tenders that need ${p.label.toLowerCase()} — government, PSU, defence and private.` } : {};
}

export default async function ProcessPage({ params }: { params: Promise<{ slug: string }> }) {
  const p = find((await params).slug);
  if (!p) notFound();
  return (
    <LandingList
      title={`${p.label} tenders`}
      intro={`Open tenders across India whose scope needs ${p.label.toLowerCase()} (${p.family}). Create a capability profile to see a fit score and eligibility check on every one.`}
      filters={{ proc: [p.value] }}
      related={PROCESSES.filter((x) => x.family === p.family && x.value !== p.value).map((x) => ({ href: `/tenders/process/${x.value.replace(/_/g, '-')}`, label: x.label }))}
    />
  );
}
