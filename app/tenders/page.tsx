import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight, BarChart3, Building2, Factory, FileSearch, HardHat, Landmark, Radar, ScanSearch, Trophy, Users } from 'lucide-react';
import { searchPublic, vendorsPublic } from './_lib/server/public-data';
import { SOURCES } from './_lib/sources';
import { TenderCard } from './_components/tender-card';
import { SampleNotice } from './_components/bits';
import { HomeGate } from './_components/home-gate';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Tenders — Indian tenders matched to manufacturers & contractors | Open Machining',
  description: 'Every Indian government, PSU, defence and private tender in one place, structured and matched to manufacturers and contractors who can deliver.',
};

const EXPLORE = [
  { href: '/tenders/all', icon: FileSearch, title: 'All Tenders', text: 'Search open tenders from GeM, CPPP, defence, railways, state and PSU portals — filter by process, material, state, value and EMD.' },
  { href: '/tenders/vendors', icon: Users, title: 'All Suppliers', text: 'Browse manufacturers and contractors by process, machines, certifications and location.' },
  { href: '/tenders/results', icon: Trophy, title: 'Past Results', text: 'Who won which tender and at what price — benchmark before you bid or buy.' },
  { href: '/tenders/analytics', icon: BarChart3, title: 'Tender Market', text: 'Market trends: tender volumes and values by sector, state, buyer organisation and top winning companies.' },
];

const USERS = [
  { role: 'govt_buyer', icon: Landmark, title: 'Government buyer', text: 'Publicise your official GeM or CPPP tender to capable vendors so you get more qualified bids.', cta: 'Register as government buyer' },
  { role: 'private_buyer', icon: Building2, title: 'Private buyer', text: 'Post an RFQ, invite matched suppliers and compare sealed quotes side by side.', cta: 'Register as private buyer' },
  { role: 'manufacturer', icon: Factory, title: 'Manufacturer', text: 'Get tenders matched to your machines, processes and certifications, each with a fit score.', cta: 'Register as manufacturer' },
  { role: 'contractor', icon: HardHat, title: 'Contractor', text: 'Find works and services tenders that fit your class and experience, and track EMD and guarantees.', cta: 'Register as contractor' },
];

export default async function TendersHome({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  // Old links (/tenders?proc=…) were search URLs: send them to the search page.
  const sp = await searchParams;
  const keys = Object.keys(sp).filter((k) => k !== 'demo');
  if (keys.length) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) for (const x of Array.isArray(v) ? v : v != null ? [v] : []) qs.append(k, x);
    redirect(`/tenders/all?${qs.toString()}`);
  }

  const [open, awarded, vendors] = await Promise.all([
    searchPublic({ life: ['open'], sort: 'newest' } as any),
    searchPublic({ life: ['awarded'] } as any),
    vendorsPublic({}).catch(() => ({ total: 0 }) as { total: number }),
  ]);
  const stats = [
    { label: 'Open tenders', value: open.total },
    { label: 'Suppliers listed', value: vendors.total },
    { label: 'Past results', value: awarded.total },
    { label: 'Portals covered', value: SOURCES.length },
  ];

  return (
    <main>
      <HomeGate />
      <section className="border-b border-slate-200 bg-gradient-to-b from-blue-50 to-white">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-700">Open Machining Tenders · India</p>
          <h1 className="mt-3 max-w-4xl text-3xl font-bold tracking-tight text-slate-900 md:text-5xl">Every Indian tender in one place, matched to the people who can deliver it.</h1>
          <p className="mt-4 max-w-3xl text-lg text-slate-600">
            We collect tenders from government, PSU, defence, railway and private buyers. Each one is turned into searchable data:
            process, material, location, value, EMD and eligibility. Then we match it to manufacturers and contractors whose capabilities fit.
            Buyers get more qualified bids, and suppliers stop missing work they could have won.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/tenders/signin?register=1" className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-5 py-2.5 font-semibold text-white hover:bg-blue-800">
              Register free <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/tenders/all" className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-5 py-2.5 font-semibold text-slate-800 hover:bg-slate-50">
              Browse all tenders
            </Link>
          </div>
          <dl className="mt-10 grid max-w-3xl grid-cols-2 gap-4 sm:grid-cols-4">
            {stats.map((s) => (
              <div key={s.label}>
                <dt className="text-xs uppercase tracking-wide text-slate-500">{s.label}</dt>
                <dd className="text-2xl font-bold tabular-nums text-slate-900">{s.value.toLocaleString('en-IN')}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-14 px-4 py-12 sm:px-6 lg:px-8">
        {open.isSample && <SampleNotice />}

        <section>
          <h2 className="text-xl font-bold text-slate-900">Explore</h2>
          <p className="mt-1 text-slate-600">No account needed to look around.</p>
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {EXPLORE.map(({ href, icon: Icon, title, text }) => (
              <Link key={href} href={href} className="group rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-400 hover:shadow">
                <Icon className="h-6 w-6 text-blue-700" />
                <h3 className="mt-3 font-semibold text-slate-900 group-hover:text-blue-700">{title} →</h3>
                <p className="mt-1 text-sm text-slate-600">{text}</p>
              </Link>
            ))}
          </div>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900">Who it’s for</h2>
          <p className="mt-1 text-slate-600">Register free as one of these. Your dashboard is set up for what you do.</p>
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {USERS.map(({ role, icon: Icon, title, text, cta }) => (
              <div key={role} className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <Icon className="h-6 w-6 text-blue-700" />
                <h3 className="mt-3 font-semibold text-slate-900">{title}</h3>
                <p className="mt-1 flex-1 text-sm text-slate-600">{text}</p>
                <Link href={`/tenders/signin?register=1&role=${role}`} className="mt-4 inline-flex items-center justify-center rounded-md bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800">
                  {cta}
                </Link>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900">How it works</h2>
          <ol className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
            {[
              { icon: ScanSearch, title: '1. We source', text: `Tenders are collected from ${SOURCES.length} Indian portals and from buyers who post here directly.` },
              { icon: FileSearch, title: '2. We structure', text: 'Each tender is tagged by process, material, location, value, EMD, MSE benefits and deadline.' },
              { icon: Radar, title: '3. We match', text: 'Suppliers see tenders scored against their profile, and buyers see the suppliers who fit.' },
            ].map(({ icon: Icon, title, text }) => (
              <li key={title} className="rounded-xl border border-slate-200 bg-white p-5">
                <Icon className="h-5 w-5 text-blue-700" />
                <p className="mt-2 font-semibold text-slate-900">{title}</p>
                <p className="mt-1 text-sm text-slate-600">{text}</p>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-sm text-slate-500">
            <Link href="/tenders/sources" className="font-medium text-blue-700">See every tender source we cover →</Link>
          </p>
        </section>

        {open.items.length > 0 && (
          <section>
            <div className="flex items-end justify-between">
              <h2 className="text-xl font-bold text-slate-900">Latest open tenders</h2>
              <Link href="/tenders/all" className="text-sm font-medium text-blue-700">See all {open.total.toLocaleString('en-IN')} →</Link>
            </div>
            <ul className="mt-4 divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              {open.items.slice(0, 5).map((t) => <TenderCard key={t.id} t={t} />)}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}
