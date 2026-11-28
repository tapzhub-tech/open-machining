'use client';

import Link from 'next/link';
import type { Profile, Tender } from '../_lib/types';
import { formatDateTime } from '../_lib/format';
import { Card, Countdown, Empty, LifecyclePill, Pill, btn } from './bits';
import { useOp, useTm } from './tm-provider';

type Row = { tender: Tender; saves: number; interested: number; openQuestions: number; quotes: number | null };

export function BuyerHome() {
  const tm = useTm();
  const { data, loading, error } = useOp<{ items: Row[]; profile: Profile }>('myTenders', {});
  const govt = tm.role === 'govt_buyer';

  return (
    <div className="space-y-6">
      {tm.profile?.verification_status === 'pending' && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Your buyer account is awaiting verification. You can create tenders now; they go live after a quick review.
        </p>
      )}
      <Card
        title={govt ? 'Tenders I have publicised' : 'My RFQs'}
        action={<Link href="/tenders/post" className={btn.secondary}>{govt ? 'Publicise a tender' : 'Post an RFQ'}</Link>}
      >
        {loading ? (
          <p className="text-sm text-slate-500">Loading…</p>
        ) : error ? (
          <p className="text-sm text-red-700">{error}</p>
        ) : data?.items.length ? (
          <div className="-m-5 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Tender</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Bid end</th>
                  <th className="px-4 py-2.5 text-right">Views</th>
                  <th className="px-4 py-2.5 text-right">Saves</th>
                  <th className="px-4 py-2.5 text-right">Interest</th>
                  {!govt && <th className="px-4 py-2.5 text-right">Open Qs</th>}
                  {!govt && <th className="px-4 py-2.5 text-right">Quotes</th>}
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map(({ tender: t, saves, interested, openQuestions, quotes }) => (
                  <tr key={t.id}>
                    <td className="max-w-xs px-4 py-3">
                      <Link href={`/tenders/${t.id}`} className="font-medium text-slate-900 hover:text-blue-700">{t.title}</Link>
                      <p className="font-mono text-xs text-slate-400">{t.portal_tender_id}</p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col items-start gap-1">
                        <LifecyclePill t={t} />
                        {t.moderation_status !== 'approved' && <Pill tone="amber">{t.moderation_status === 'pending' ? 'Pending review' : 'Rejected'}</Pill>}
                        {t.visibility === 'invite_only' && <Pill>Invite only</Pill>}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs">
                      {formatDateTime(t.bid_end_at)}
                      <Countdown iso={t.bid_end_at} className="block" />
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{t.view_count}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{saves}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{interested}</td>
                    {!govt && <td className="px-4 py-3 text-right tabular-nums">{openQuestions || '—'}</td>}
                    {!govt && <td className="px-4 py-3 text-right tabular-nums">{quotes === null ? <span className="text-xs text-slate-400">sealed</span> : quotes}</td>}
                    <td className="px-4 py-3 text-right">
                      <Link href={`/tenders/dashboard/tenders/${t.id}`} className="font-medium text-blue-700">Control room →</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>
            {govt
              ? 'Publicise an official tender to reach capable manufacturers and contractors. Bids stay on your official portal.'
              : 'Post an RFQ to get sealed quotes from capable, matched vendors.'}
          </Empty>
        )}
      </Card>
      <Card title={govt ? 'How Open Machining helps government buyers' : 'How private RFQs work'}>
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
          {govt ? (
            <>
              <li>Your tender is shown with a clear “bid only on the official portal” banner — we never take bids, payments or queries for government tenders.</li>
              <li>We match it to network vendors by process, material, location and eligibility and notify them with neutral, factual messages.</li>
              <li>The control room shows reach as aggregate counts (MSE, women-owned, startups, states) and prints an outreach report for your file.</li>
              <li>Search the network by capability to build LTE / EOI shortlists — no paid ranking.</li>
            </>
          ) : (
            <>
              <li>Choose public or invite-only. Invite-only RFQs never appear in search.</li>
              <li>Recommended vendors are ranked by an explainable fit score; invite with one click.</li>
              <li>Quotes are sealed until bid end — enforced on the server — then compared side by side with L1/L2/L3.</li>
              <li>Answer clarifications once for all bidders; every action is in the audit trail.</li>
            </>
          )}
        </ul>
      </Card>
    </div>
  );
}
