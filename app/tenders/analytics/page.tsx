import Link from 'next/link';
import { insightPublic } from '../_lib/server/public-data';
import type { marketAnalytics } from '../_lib/insights';
import { formatINR } from '../_lib/format';
import { CATEGORIES, labelOf, processLabel } from '../_lib/taxonomy';
import { Card, SampleNotice, Stat } from '../_components/bits';
import { HBar, MonthlyChart } from '../_components/charts';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Indian tender market analytics | Open Machining' };

export default async function AnalyticsPage() {
  const { data, isSample } = await insightPublic<ReturnType<typeof marketAnalytics>>('analytics');
  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Tender Market</h1>
      <p className="mb-4 mt-1 text-sm text-slate-600">
        What&apos;s being floated and awarded across the tenders Open Machining tracks.{' '}
        <Link href="/tenders/companies" className="font-medium text-blue-700">Companies</Link> ·{' '}
        <Link href="/tenders/organisations" className="font-medium text-blue-700">Buyer organisations</Link> ·{' '}
        <Link href="/tenders/makes" className="font-medium text-blue-700">Approved makes</Link> ·{' '}
        <Link href="/tenders/results" className="font-medium text-blue-700">Results</Link>
      </p>
      {isSample && <div className="mb-4"><SampleNotice what="analytics" /></div>}
      {!data ? (
        <p className="text-slate-500">Analytics are temporarily unavailable.</p>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <Stat label="Tenders tracked" value={data.totals.tenders.toLocaleString('en-IN')} />
            <Stat label="Open now" value={data.totals.open.toLocaleString('en-IN')} />
            <Stat label="Open value (disclosed)" value={formatINR(data.totals.openValue)} />
            <Stat label="Awarded" value={data.totals.awarded.toLocaleString('en-IN')} />
            <Stat label="Avg award vs estimate" value={data.totals.avgVsEstimate == null ? '—' : `${data.totals.avgVsEstimate.toFixed(1)}%`} hint="Negative = below estimate" />
          </div>
          <Card title="Floated vs awarded, by month"><MonthlyChart data={data.monthly} /></Card>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card title="By source portal"><HBar data={data.bySource.map((r) => ({ name: r.key, value: r.n }))} /></Card>
            <Card title="By category"><HBar data={data.byCategory.map((r) => ({ name: labelOf(CATEGORIES, r.key), value: r.n }))} /></Card>
            <Card title="Open tenders by process"><HBar data={data.byProcess.map((r) => ({ name: processLabel(r.key), value: r.n }))} /></Card>
            <Card title="By state (top 15)"><HBar data={data.byState.map((r) => ({ name: r.key, value: r.n }))} /></Card>
            <Card title="By buyer sector"><HBar data={data.bySector.map((r) => ({ name: r.key, value: r.n }))} /></Card>
            <Card title="By value band"><HBar data={data.byValueBand.map((r) => ({ name: r.key, value: r.n }))} /></Card>
          </div>
        </div>
      )}
    </main>
  );
}
