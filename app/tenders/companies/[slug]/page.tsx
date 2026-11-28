import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { insightPublic } from '../../_lib/server/public-data';
import type { companyProfile } from '../../_lib/insights';
import { formatDate, formatINR } from '../../_lib/format';
import { processLabel } from '../../_lib/taxonomy';
import { Card, Pill, SampleNotice, Stat } from '../../_components/bits';

export const dynamic = 'force-dynamic';
type Prof = NonNullable<ReturnType<typeof companyProfile>>;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { data } = await insightPublic<Prof>('company', { slug });
  return { title: data ? `${data.name}: government tender track record | Open Machining` : 'Company | Open Machining' };
}

export default async function CompanyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { data: c, isSample } = await insightPublic<Prof>('company', { slug });
  if (!c) notFound();
  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      <Link href="/tenders/companies" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-blue-700"><ArrowLeft className="h-4 w-4" /> Companies</Link>
      {isSample && <div className="mb-4"><SampleNotice what="results" /></div>}
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">{c.name}</h1>
      <p className="mt-1 text-sm text-slate-600">Tender track record from public results. {c.processes.length > 0 && `Bids on: ${c.processes.slice(0, 6).map(processLabel).join(', ')}.`}</p>
      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Bids" value={c.stats.bids} />
        <Stat label="Wins" value={c.stats.wins} />
        <Stat label="Win rate" value={`${Math.round(c.stats.winRate * 100)}%`} />
        <Stat label="Value won" value={formatINR(c.stats.wonValue)} />
        <Stat label="Avg quote vs estimate" value={c.stats.avgVsEstimate == null ? '—' : `${c.stats.avgVsEstimate.toFixed(1)}%`} />
      </div>
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
        <Card title="Bidding history">
          <div className="-m-5 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-2">Tender</th><th className="px-4 py-2">Date</th><th className="px-4 py-2 text-right">Quoted</th><th className="px-4 py-2">Result</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {c.bids.map((b) => (
                  <tr key={b.tenderId}>
                    <td className="px-4 py-2"><Link href={`/tenders/${b.tenderId}`} className="font-medium text-slate-900 hover:text-blue-700">{b.title}</Link><span className="block text-xs text-slate-500">{b.buyer}</span></td>
                    <td className="whitespace-nowrap px-4 py-2 text-xs text-slate-600">{formatDate(b.date, '—')}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{formatINR(b.quoted)}</td>
                    <td className="px-4 py-2"><Pill tone={b.won ? 'green' : b.outcome === 'disqualified' ? 'red' : 'slate'}>{b.won ? 'Won' : b.rank ? `L${b.rank}` : b.outcome}</Pill></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <div className="space-y-6">
          <Card title="Top competitors (head to head)">
            <ul className="space-y-2 text-sm">
              {c.competitors.map((r) => (
                <li key={r.slug} className="flex items-center justify-between gap-2">
                  <Link href={`/tenders/companies/${r.slug}`} className="truncate text-slate-900 hover:text-blue-700">{r.name}</Link>
                  <span className="whitespace-nowrap text-xs text-slate-500">met {r.met} · beat {r.beat} · lost {r.lostTo}</span>
                </li>
              ))}
              {!c.competitors.length && <li className="text-slate-500">No head-to-head data yet.</li>}
            </ul>
          </Card>
          <Card title="Buyers">
            <ul className="space-y-1.5 text-sm">
              {c.buyers.map((b) => <li key={b.slug} className="flex justify-between"><Link href={`/tenders/organisations/${b.slug}`} className="text-slate-900 hover:text-blue-700">{b.name}</Link><span className="text-slate-500">{b.n}</span></li>)}
            </ul>
          </Card>
        </div>
      </div>
      <p className="mt-6 text-xs text-slate-500">Built only from public result notices and buyer-recorded results, each linked on its tender page. Spot an error? Use “Report an error” on the tender.</p>
    </main>
  );
}
