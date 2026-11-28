'use client';

import Link from 'next/link';
import { useState } from 'react';
import { BellRing, CalendarClock, EyeOff, Inbox, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import type { Capability, Interest, PipelineItem, Tender } from '../_lib/types';
import type { MatchResult } from '../_lib/match';
import { completeness } from '../_lib/match';
import { formatDateTime } from '../_lib/format';
import { INTEREST_KINDS, labelOf } from '../_lib/taxonomy';
import { Card, Empty, Pill, Stat, btn, cx, inputCls } from './bits';
import { TenderCard } from './tender-card';
import { useOp, useTm } from './tm-provider';

type FeedRow = { tender: Tender; match: MatchResult; invited: boolean; state: string; isNew: boolean };
type Feed = { needsProfile: boolean; items: FeedRow[]; newCount: number; capability?: Capability };
type Dash = {
  changed: { item: PipelineItem; tender: Tender }[];
  upcoming: { tenderId: string; title: string; label: string; at: string }[];
  requests: (Interest & { tender_title: string | null })[];
  pipelineCount: number;
};

const DISMISS = [
  ['wrong_process', 'Wrong process'], ['too_big', 'Too big'], ['too_small', 'Too small'], ['material', 'Wrong material'],
  ['not_registered', 'Not registered with buyer'], ['location', 'Location'], ['other', 'Other'],
];

export function VendorHome() {
  const tm = useTm();
  const [minScore, setMinScore] = useState(40);
  const feed = useOp<Feed>('feed', { minScore, markSeen: true }, [tm.capability?.updated_at]);
  const dash = useOp<Dash>('dashboard', {});
  const [hidden, setHidden] = useState<string[]>([]);
  const [dismissFor, setDismissFor] = useState<string | null>(null);

  if (feed.loading && !feed.data) return <p className="text-slate-500">Loading your matches…</p>;
  if (feed.error) return <p className="rounded-md bg-red-50 p-4 text-sm text-red-700">{feed.error}</p>;
  if (feed.data?.needsProfile) {
    return (
      <Card>
        <div className="flex flex-col items-start gap-3 md:flex-row md:items-center">
          <Sparkles className="h-8 w-8 text-blue-700" />
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-slate-900">Tell us what your shop can do — get matched tenders</h2>
            <p className="text-sm text-slate-600">Five fields to start: processes, materials, state, order size and MSME category. Takes two minutes.</p>
          </div>
          <Link href="/tenders/dashboard/profile" className={btn.primary}>Create capability profile</Link>
        </div>
      </Card>
    );
  }

  const cap = feed.data?.capability ?? tm.capability;
  const comp = cap ? completeness(cap) : null;
  const items = (feed.data?.items ?? []).filter((r) => !hidden.includes(r.tender.id));
  const invited = items.filter((r) => r.invited);
  const matches = items.filter((r) => !r.invited);

  async function dismiss(tenderId: string, reason: string) {
    try {
      await tm.call('dismissMatch', { tenderId, reason });
      setHidden((h) => [...h, tenderId]);
      setDismissFor(null);
      toast.success('Hidden from your feed', { description: 'Tip: update processes, order range or excluded keywords in your profile to filter similar tenders.' });
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Matched open tenders" value={matches.length} hint={`score ≥ ${minScore}`} />
          <Stat label="New since last visit" value={feed.data?.newCount ?? 0} />
          <Stat label="Invited to quote" value={invited.length} />
          <Stat label="In my pipeline" value={dash.data?.pipelineCount ?? '—'} />
        </div>

        {comp && comp.pct < 80 && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
            <span className="font-semibold">Profile {comp.pct}% complete.</span>
            <span>Add {comp.missing.slice(0, 3).join(', ')} for sharper matches and eligibility checks.</span>
            <Link href="/tenders/dashboard/profile" className="ml-auto font-semibold underline">Complete profile</Link>
          </div>
        )}

        {invited.length > 0 && (
          <Card title={<h2 className="flex items-center gap-2 font-semibold"><Inbox className="h-4 w-4 text-emerald-700" /> Invited to quote</h2>} className="overflow-hidden">
            <ul className="-m-5 divide-y divide-slate-100">
              {invited.map((r) => <TenderCard key={r.tender.id} t={r.tender} match={r.match} />)}
            </ul>
          </Card>
        )}

        <Card
          title={<h2 className="flex items-center gap-2 font-semibold"><Sparkles className="h-4 w-4 text-blue-700" /> Matched tenders</h2>}
          action={
            <label className="flex items-center gap-2 text-xs text-slate-500">
              Min. fit score
              <select value={minScore} onChange={(e) => setMinScore(Number(e.target.value))} className={cx(inputCls, 'w-auto py-1 text-xs')}>
                {[20, 30, 40, 50, 60, 70].map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
          }
          className="overflow-hidden"
        >
          {matches.length ? (
            <div className="-m-5 divide-y divide-slate-100">
              {matches.map((r) => (
                <div key={r.tender.id} className="relative">
                  {r.isNew && <span className="absolute left-1 top-4 z-10 h-2 w-2 rounded-full bg-blue-600" title="New since last visit" />}
                  <TenderCard
                    t={r.tender}
                    match={r.match}
                    asDiv
                    actions={
                      <button type="button" onClick={() => setDismissFor(dismissFor === r.tender.id ? null : r.tender.id)} className={btn.ghost} title="Not relevant">
                        <EyeOff className="h-4 w-4" />
                      </button>
                    }
                  />
                  {dismissFor === r.tender.id && (
                    <div className="mx-5 mb-4 flex flex-wrap items-center gap-1.5 rounded-lg bg-slate-50 p-3 text-xs">
                      <span className="font-medium text-slate-700">Why not relevant?</span>
                      {DISMISS.map(([v, l]) => (
                        <button key={v} type="button" onClick={() => dismiss(r.tender.id, v)} className="rounded-full border border-slate-300 bg-white px-2.5 py-1 hover:border-slate-400">{l}</button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <Empty>No open tenders above a fit score of {minScore}. Lower the threshold, or add processes and states to your profile.</Empty>
          )}
        </Card>
      </div>

      <aside className="space-y-4">
        {dash.data && dash.data.changed.length > 0 && (
          <Card title={<h2 className="flex items-center gap-2 font-semibold text-amber-800"><BellRing className="h-4 w-4" /> Changed since you saved</h2>}>
            <ul className="space-y-2 text-sm">
              {dash.data.changed.map(({ tender }) => (
                <li key={tender.id}>
                  <Link href={`/tenders/${tender.id}#corrigenda`} className="font-medium text-slate-900 hover:text-blue-700">{tender.title}</Link>
                  <p className="text-xs text-amber-700">Corrigendum ×{tender.corrigendum_count}</p>
                </li>
              ))}
            </ul>
          </Card>
        )}
        <Card title={<h2 className="flex items-center gap-2 font-semibold"><CalendarClock className="h-4 w-4" /> Next 14 days</h2>}>
          {dash.data?.upcoming.length ? (
            <ul className="space-y-2 text-sm">
              {dash.data.upcoming.map((u, i) => (
                <li key={i}>
                  <p className="text-xs font-semibold text-slate-500">{u.label} · {formatDateTime(u.at)}</p>
                  <Link href={`/tenders/${u.tenderId}`} className="text-slate-900 hover:text-blue-700">{u.title}</Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">No dates in your pipeline in the next 14 days.</p>
          )}
        </Card>
        <Card title="My requests">
          {dash.data?.requests.length ? (
            <ul className="space-y-2 text-sm">
              {dash.data.requests.map((r) => (
                <li key={r.id} className="border-b border-slate-100 pb-2 last:border-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-900">{labelOf(INTEREST_KINDS, r.kind)}</span>
                    <Pill tone={r.status === 'new' ? 'amber' : r.status === 'closed' ? 'slate' : 'blue'}>{r.status.replace('_', ' ')}</Pill>
                  </div>
                  {r.tender_title && <Link href={`/tenders/${r.tender_id}`} className="text-xs text-slate-500 hover:text-blue-700">{r.tender_title}</Link>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">Bid help, teaming and subcontract requests you send appear here.</p>
          )}
        </Card>
      </aside>
    </div>
  );
}
