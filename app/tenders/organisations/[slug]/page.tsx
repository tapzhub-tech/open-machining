import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { insightPublic } from '../../_lib/server/public-data';
import type { organisationProfile } from '../../_lib/insights';
import { formatDate, formatINR } from '../../_lib/format';
import { stateName } from '../../_lib/taxonomy';
import { Card, Countdown, SampleNotice, Stat } from '../../_components/bits';

export const dynamic = 'force-dynamic';
type Prof = NonNullable<ReturnType<typeof organisationProfile>>;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { data } = await insightPublic<Prof>('organisation', { slug });
  return { title: data ? `${data.name} tenders, results and winners | Open Machining` : 'Organisation | Open Machining' };
}

export default async function OrganisationPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { data: o, isSample } = await insightPublic<Prof>('organisation', { slug });
  if (!o) notFound();
  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      <Link href="/tenders/organisations" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-blue-700"><ArrowLeft className="h-4 w-4" /> Organisations</Link>
      {isSample && <div className="mb-4"><SampleNotice /></div>}
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">{o.name}</h1>
      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Tenders" value={o.stats.total} />
        <Stat label="Open now" value={o.open.length} />
        <Stat label="Awarded value" value={formatINR(o.stats.awardedValue)} />
        <Stat label="Avg bidders" value={o.stats.avgBidders == null ? '—' : o.stats.avgBidders.toFixed(1)} />
        <Stat label="Award vs estimate" value={o.stats.avgVsEstimate == null ? '—' : `${o.stats.avgVsEstimate.toFixed(1)}%`} />
      </div>
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <Card title={`Open tenders (${o.open.length})`}>
            {o.open.length ? (
              <ul className="space-y-2 text-sm">
                {o.open.map((t) => <li key={t.id} className="flex items-start justify-between gap-3"><Link href={`/tenders/${t.id}`} className="font-medium text-slate-900 hover:text-blue-700">{t.title}</Link><Countdown iso={t.bid_end_at} className="whitespace-nowrap text-xs" /></li>)}
              </ul>
            ) : <p className="text-sm text-slate-500">No open tenders right now.</p>}
          </Card>
          <Card title={`Recent awards (${o.awarded.length})`}>
            <div className="-m-5 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-2">Tender</th><th className="px-4 py-2">Awarded</th><th className="px-4 py-2 text-right">Value</th><th className="px-4 py-2">Winner</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {o.awarded.map((t) => (
                    <tr key={t.id}>
                      <td className="px-4 py-2"><Link href={`/tenders/${t.id}`} className="text-slate-900 hover:text-blue-700">{t.title}</Link></td>
                      <td className="whitespace-nowrap px-4 py-2 text-xs">{formatDate(t.award_date, '—')}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{formatINR(t.awarded_value ?? t.l1_value ?? null)}</td>
                      <td className="px-4 py-2 text-xs">{t.awarded_to ?? t.l1_bidder ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
        <div className="space-y-6">
          <Card title="Who wins here">
            <ul className="space-y-2 text-sm">
              {o.winners.map((w) => <li key={w.slug} className="flex justify-between gap-2"><Link href={`/tenders/companies/${w.slug}`} className="truncate text-slate-900 hover:text-blue-700">{w.name}</Link><span className="whitespace-nowrap text-xs text-slate-500">{w.wins} win{w.wins > 1 ? 's' : ''} · {formatINR(w.value)}</span></li>)}
              {!o.winners.length && <li className="text-slate-500">No published awards yet.</li>}
            </ul>
            <p className="mt-3 text-xs text-slate-500">{o.participants} distinct bidders on record.</p>
          </Card>
          <Card title="Locations">
            <ul className="space-y-1 text-sm">{o.states.map(([s, n]) => <li key={s} className="flex justify-between"><span>{stateName(s)}</span><span className="text-slate-500">{n}</span></li>)}</ul>
          </Card>
        </div>
      </div>
    </main>
  );
}
