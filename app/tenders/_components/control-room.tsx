'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Download, Lock, Printer, Trophy, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import type { AuditRow, Bid, Corrigendum, Invite, Outreach, PrivateInfo, Question, Tender } from '../_lib/types';
import type { MatchResult } from '../_lib/match';
import type { PublicVendor } from '../_lib/service';
import { downloadText, formatDateTime, formatINR, toCsv } from '../_lib/format';
import { INTEREST_KINDS, labelOf } from '../_lib/taxonomy';
import { Card, Countdown, Empty, Field, FitBadge, LifecyclePill, MatchExplainer, Pill, Stat, btn, cx, inputCls } from './bits';
import { Modal } from './modal';
import { TenderForm } from './tender-form';
import { useOp, useTm } from './tm-provider';

interface Room {
  tender: Tender;
  private: PrivateInfo | null;
  corrigenda: Corrigendum[];
  isClosed: boolean;
  reach: { matched: number; network: number; mse: number; women: number; sc_st: number; startups: number; byState: Record<string, number>; byKind: Record<string, number> };
  stats: { views: number; saves: number; interested: number };
  interests: { kind: string; created_at: string }[];
  questions: Question[];
  invites: (Invite & { vendor: PublicVendor | null })[];
  recommended: { vendor: PublicVendor; match: MatchResult; invited: boolean }[];
  quotes: { sealed: true; count: number } | { sealed: false; items: (Bid & { rank: string; vendor: PublicVendor | null })[] };
  outreach: (Outreach & { vendor: string | null })[];
  audit: AuditRow[];
}

export function ControlRoom({ id }: { id: string }) {
  const tm = useTm();
  const { data, loading, error, reload } = useOp<Room>('controlRoom', { id });
  const [editing, setEditing] = useState(false);
  const [printing, setPrinting] = useState(false);

  if (loading && !data) return <p className="text-slate-500">Loading control room…</p>;
  if (error || !data) return <p className="rounded-md bg-red-50 p-4 text-sm text-red-700">{error ?? 'Not found'}</p>;
  const t = data.tender;
  const priv = t.bid_mode === 'on_platform';

  async function act(op: string, input: any, ok: string) {
    try {
      await tm.call(op, input);
      toast.success(ok);
      reload();
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  if (printing) return <OutreachReport room={data} onClose={() => setPrinting(false)} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="mb-1 flex flex-wrap gap-1.5">
            <LifecyclePill t={t} />
            {t.moderation_status !== 'approved' && <Pill tone="amber">{t.moderation_status === 'pending' ? 'Pending review' : `Rejected${t.moderation_note ? `: ${t.moderation_note}` : ''}`}</Pill>}
            {t.visibility === 'invite_only' && <Pill>Invite only</Pill>}
            <Pill tone={priv ? 'green' : 'amber'}>{priv ? 'Quotes on Open Machining' : 'Bids on official portal'}</Pill>
          </div>
          <h2 className="text-xl font-bold text-slate-900">{t.title}</h2>
          <p className="text-sm text-slate-500">{t.portal_tender_id} · closes {formatDateTime(t.bid_end_at)} · <Countdown iso={t.bid_end_at} /></p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/tenders/${t.id}`} className={btn.secondary}>View public page</Link>
          {!['awarded', 'cancelled'].includes(t.lifecycle) && <button type="button" onClick={() => setEditing(true)} className={btn.secondary}>{t.lifecycle === 'draft' ? 'Edit draft' : 'Edit / issue corrigendum'}</button>}
          {t.lifecycle === 'draft' && <button type="button" onClick={() => act('updateTender', { id: t.id, patch: {}, publish: true }, 'Published')} className={btn.primary}>Publish</button>}
          {!priv && <button type="button" onClick={() => setPrinting(true)} className={btn.secondary}><Printer className="h-4 w-4" /> Outreach report</button>}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Matched vendors" value={data.reach.matched} hint={`of ${data.reach.network} in network`} />
        <Stat label="MSEs among them" value={data.reach.mse} />
        <Stat label="Views" value={data.stats.views} />
        <Stat label="Saved by vendors" value={data.stats.saves} />
        <Stat label="Interest / requests" value={data.stats.interested} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="Reach (aggregate — no vendor names before bid end)">
          <div className="grid grid-cols-3 gap-3 text-sm">
            <div><p className="text-2xl font-bold">{data.reach.women}</p><p className="text-slate-500">Women-owned</p></div>
            <div><p className="text-2xl font-bold">{data.reach.sc_st}</p><p className="text-slate-500">SC/ST-owned</p></div>
            <div><p className="text-2xl font-bold">{data.reach.startups}</p><p className="text-slate-500">Startups</p></div>
          </div>
          <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-500">By state</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {Object.entries(data.reach.byState).sort((a, b) => b[1] - a[1]).map(([s, n]) => <Pill key={s}>{s} · {n}</Pill>)}
            {!Object.keys(data.reach.byState).length && <span className="text-sm text-slate-500">No matched vendors yet.</span>}
          </div>
          <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-500">Outreach by Open Machining</p>
          <p className="text-sm text-slate-700">{data.outreach.length} notification{data.outreach.length === 1 ? '' : 's'} sent{data.outreach.length ? `, last ${formatDateTime(data.outreach[data.outreach.length - 1].created_at)}` : ''}.</p>
          {data.interests.length > 0 && (
            <p className="mt-2 text-sm text-slate-700">Requests: {Object.entries(data.interests.reduce((m: Record<string, number>, i) => ({ ...m, [i.kind]: (m[i.kind] ?? 0) + 1 }), {})).map(([k, n]) => `${labelOf(INTEREST_KINDS, k)} ${n}`).join(' · ')}</p>
          )}
        </Card>

        {priv ? (
          <Card title={data.quotes.sealed ? <h2 className="flex items-center gap-2 font-semibold"><Lock className="h-4 w-4 text-emerald-700" /> Quotes (sealed)</h2> : 'Quote comparison'}>
            {data.quotes.sealed ? (
              <div className="text-sm text-slate-700">
                <p className="text-3xl font-bold text-slate-900">{data.quotes.count}</p>
                <p>quote{data.quotes.count === 1 ? '' : 's'} received. They open automatically after {formatDateTime(t.bid_end_at)} — the server refuses to reveal them earlier, to you or to Open Machining staff.</p>
              </div>
            ) : (
              <QuoteComparison room={data} onAward={(bidId) => act('award', { tenderId: t.id, bidId }, 'Awarded — other vendors are informed they were not selected')} />
            )}
          </Card>
        ) : (
          <OutcomeCard tender={t} priv={data.private} closed={data.isClosed} onSave={(v) => act('recordOutcome', { tenderId: t.id, ...v }, 'Outcome recorded')} />
        )}
      </div>

      {priv && (
        <Card title="Recommended vendors" action={<Link href={`/tenders/vendors?for=${t.id}`} className="text-sm font-medium text-blue-700">Search all capacity →</Link>}>
          {data.recommended.length ? (
            <ul className="-m-5 divide-y divide-slate-100">
              {data.recommended.map(({ vendor: v, match, invited }) => (
                <li key={v.id} className="flex flex-col gap-3 px-5 py-4 md:flex-row md:items-start">
                  <FitBadge m={match} compact />
                  <div className="min-w-0 flex-1">
                    <Link href={`/tenders/vendors/${v.id}`} className="font-semibold text-slate-900 hover:text-blue-700">{v.name}</Link>
                    <p className="text-xs text-slate-500">{[v.city, v.state].filter(Boolean).join(', ')} · {v.msme_category}</p>
                    <div className="mt-2"><MatchExplainer m={match} /></div>
                  </div>
                  {invited ? (
                    <Pill tone="green">Invited</Pill>
                  ) : (
                    <button type="button" onClick={() => act('invite', { tenderId: t.id, profileId: v.id }, `Invited ${v.name}`)} className={btn.secondary} disabled={data.isClosed}>
                      <UserPlus className="h-4 w-4" /> Invite
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No strong matches yet. Add processes and materials to the tender to improve matching.</Empty>
          )}
          {data.invites.length > 0 && (
            <p className="mt-6 text-sm text-slate-600">
              Invited: {data.invites.map((i) => `${i.vendor?.name ?? 'Vendor'} (${i.status})`).join(' · ')}
            </p>
          )}
        </Card>
      )}

      {priv && (
        <Card title={`Clarifications (${data.questions.filter((q) => !q.answer).length} open)`}>
          {data.questions.length ? (
            <ul className="space-y-4">
              {data.questions.map((q) => <AnswerRow key={q.id} q={q} onAnswer={(answer, visibility) => act('answerQuestion', { questionId: q.id, answer, visibility }, 'Answer published')} />)}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">No questions yet.</p>
          )}
        </Card>
      )}

      {!['awarded', 'cancelled'].includes(t.lifecycle) && (
        <div className="flex justify-end">
          <button type="button" onClick={() => { const r = window.prompt('Reason for cancelling (no bids / over budget / spec change / requirement dropped)'); if (r) act('cancelTender', { tenderId: t.id, reason: r }, 'Tender cancelled'); }} className={btn.danger}>
            {priv ? 'Cancel this RFQ' : 'Withdraw / mark tender cancelled'}
          </button>
        </div>
      )}

      <Card title="Audit trail">
        {data.audit.length ? (
          <ul className="max-h-72 space-y-1 overflow-y-auto font-mono text-xs text-slate-600">
            {data.audit.map((a, i) => <li key={i}>{formatDateTime(a.at)} · {a.actor_label} · {a.action}</li>)}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">No entries.</p>
        )}
      </Card>

      {editing && (
        <Modal open onClose={() => setEditing(false)} title="Edit tender" wide>
          <TenderForm
            mode={priv ? 'private' : 'official'}
            initial={t}
            editing
            submitLabel={t.lifecycle === 'draft' ? 'Save draft' : 'Save & publish corrigendum'}
            onSubmit={async (r) => {
              await tm.call('updateTender', { id: t.id, patch: r.tender });
              toast.success(t.lifecycle === 'draft' ? 'Draft saved' : 'Saved — vendors who saved this tender see the change');
              setEditing(false);
              reload();
            }}
          />
        </Modal>
      )}
    </div>
  );
}

function AnswerRow({ q, onAnswer }: { q: Question; onAnswer: (a: string, v: string) => void }) {
  const [a, setA] = useState(q.answer ?? '');
  const [vis, setVis] = useState(q.visibility);
  return (
    <li className="rounded-lg border border-slate-100 p-3 text-sm">
      <p className="font-medium text-slate-900">Q: {q.question}</p>
      <p className="text-xs text-slate-400">{formatDateTime(q.created_at)} · asked by a bidder (identity hidden from other bidders)</p>
      <textarea rows={2} value={a} onChange={(e) => setA(e.target.value)} placeholder="Your answer" className={cx(inputCls, 'mt-2')} />
      <div className="mt-2 flex items-center gap-2">
        <select value={vis} onChange={(e) => setVis(e.target.value as any)} className={cx(inputCls, 'w-auto py-1 text-xs')}>
          <option value="all_bidders">Publish to all bidders</option>
          <option value="asker_only">Reply to asker only</option>
        </select>
        <button type="button" onClick={() => onAnswer(a, vis)} disabled={!a.trim()} className={btn.secondary}>{q.answer ? 'Update answer' : 'Answer'}</button>
      </div>
    </li>
  );
}

function QuoteComparison({ room, onAward }: { room: Room; onAward: (bidId: string) => void }) {
  if (room.quotes.sealed) return null;
  const items = room.quotes.items;
  if (!items.length) return <p className="text-sm text-slate-500">No quotes were received.</p>;
  const awarded = room.tender.lifecycle === 'awarded';
  const target = room.private?.target_price ?? null;
  const mixedBasis = new Set(items.map((b) => b.price_basis)).size > 1;
  const exportCsv = () =>
    downloadText(`quotes-${room.tender.portal_tender_id}.csv`, toCsv(items.map((b) => ({
      rank: b.rank, vendor: b.vendor?.name, total_ex_gst: b.total_amount, gst_pct: b.gst_pct, total_incl_gst: Math.round(b.total_amount * (1 + (b.gst_pct ?? 0) / 100)),
      basis: b.price_basis, lead_time_days: b.lead_time_days, validity_days: b.validity_days, deviations: b.deviations, revision: b.revision, submitted: b.submitted_at, status: b.status,
    }))));
  return (
    <div>
      <div className="-mx-5 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
            <tr><th className="px-5 py-2">Rank</th><th className="px-2 py-2">Vendor</th><th className="px-2 py-2 text-right">Total (ex GST)</th>{target ? <th className="px-2 py-2 text-right">vs target</th> : null}<th className="px-2 py-2">Basis</th><th className="px-2 py-2 text-right">Lead time</th><th className="px-5 py-2" /></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((b) => (
              <tr key={b.id} className={b.rank === 'L1' ? 'bg-emerald-50/60' : ''}>
                <td className="px-5 py-2 font-semibold">{b.rank}</td>
                <td className="px-2 py-2">{b.vendor?.name ?? 'Vendor'}{b.deviations && <span className="block text-xs text-amber-700">Deviation: {b.deviations}</span>}</td>
                <td className="px-2 py-2 text-right font-semibold tabular-nums">{formatINR(b.total_amount)}</td>
                {target ? <td className={cx('px-2 py-2 text-right text-xs tabular-nums', b.total_amount <= target ? 'text-emerald-700' : 'text-red-700')}>{(((b.total_amount - target) / target) * 100).toFixed(1)}%</td> : null}
                <td className="px-2 py-2 text-xs">{b.price_basis === 'ex_works' ? 'Ex-works' : 'FOR dest.'} · GST {b.gst_pct}%</td>
                <td className="px-2 py-2 text-right tabular-nums">{b.lead_time_days} d</td>
                <td className="px-5 py-2 text-right">
                  {b.status === 'awarded' ? <Pill tone="green"><Trophy className="h-3 w-3" /> Awarded</Pill> : !awarded && <button type="button" onClick={() => window.confirm(`Award to ${b.vendor?.name}?`) && onAward(b.id)} className={btn.secondary}>Award</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {mixedBasis && <p className="mt-3 text-xs text-amber-700">Quotes use different price bases (ex-works and FOR destination). Add freight to ex-works quotes before comparing landed cost.</p>}
      {target ? <p className="mt-1 text-xs text-slate-500">Target price (private): {formatINR(target)}</p> : null}
      <button type="button" onClick={exportCsv} className={cx(btn.ghost, 'mt-3')}><Download className="h-4 w-4" /> Export comparison CSV</button>
    </div>
  );
}

function OutcomeCard({ tender: t, priv, closed, onSave }: { tender: Tender; priv: PrivateInfo | null; closed: boolean; onSave: (v: Record<string, any>) => void }) {
  const [v, setV] = useState({
    bids_received: priv?.outcome?.bids_received ?? '', technically_qualified: priv?.outcome?.technically_qualified ?? '',
    awarded_to: t.awarded_to ?? '', awarded_value: t.awarded_value ?? '', award_date: t.award_date ?? '', bidder_count: t.bidder_count ?? '', result_source_url: t.result_source_url ?? '',
  });
  const set = (k: string, val: any) => setV((x) => ({ ...x, [k]: val }));
  return (
    <Card title="Outcome">
      {!closed ? (
        <p className="text-sm text-slate-500">Record the outcome after bid opening. Bids received and technically qualified stay private to your organisation; award details (when public) appear in tender results.</p>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Bids received (private)"><input type="number" value={v.bids_received} onChange={(e) => set('bids_received', e.target.value)} className={inputCls} /></Field>
          <Field label="Technically qualified (private)"><input type="number" value={v.technically_qualified} onChange={(e) => set('technically_qualified', e.target.value)} className={inputCls} /></Field>
          <Field label="Awarded to (public)"><input value={v.awarded_to} onChange={(e) => set('awarded_to', e.target.value)} className={inputCls} /></Field>
          <Field label="Awarded value (₹)"><input type="number" value={v.awarded_value} onChange={(e) => set('awarded_value', e.target.value)} className={inputCls} /></Field>
          <Field label="Award date"><input type="date" value={v.award_date} onChange={(e) => set('award_date', e.target.value)} className={inputCls} /></Field>
          <Field label="Number of bidders (public)"><input type="number" value={v.bidder_count} onChange={(e) => set('bidder_count', e.target.value)} className={inputCls} /></Field>
          <div className="col-span-2"><Field label="Result notice link"><input type="url" value={v.result_source_url} onChange={(e) => set('result_source_url', e.target.value)} className={inputCls} /></Field></div>
          <div className="col-span-2"><button type="button" onClick={() => onSave(v)} className={btn.primary}>Save outcome</button></div>
        </div>
      )}
    </Card>
  );
}

function OutreachReport({ room, onClose }: { room: Room; onClose: () => void }) {
  const tm = useTm();
  const t = room.tender;
  const { data: snap } = useOp<{ reportId: string; generatedAt: string; hash: string; notifiedVendors: number; notifications: number; matched: number }>('outreachReport', { id: t.id });
  return (
    <div className="mx-auto max-w-3xl rounded-xl bg-white p-8 shadow print:shadow-none">
      <div className="mb-6 flex justify-between print:hidden">
        <button type="button" onClick={onClose} className={btn.secondary}>← Back</button>
        <button type="button" onClick={() => window.print()} className={btn.primary}><Printer className="h-4 w-4" /> Print / Save as PDF</button>
      </div>
      <h1 className="text-xl font-bold text-slate-900">Additional publicity & outreach report</h1>
      <p className="text-sm text-slate-500">
        Report {snap?.reportId ?? '…'} · generated {snap ? formatDateTime(snap.generatedAt) : '…'} by Open Machining (server time){tm.mode === 'demo' ? ' · demo data' : ''}
      </p>
      <table className="mt-6 w-full text-sm">
        <tbody className="divide-y divide-slate-100">
          <tr><td className="py-1.5 pr-4 text-slate-500">Tender</td><td>{t.title}</td></tr>
          <tr><td className="py-1.5 pr-4 text-slate-500">Official tender ID</td><td>{t.portal_tender_id} ({t.source_portal_name ?? t.source_portal})</td></tr>
          <tr><td className="py-1.5 pr-4 text-slate-500">Organisation</td><td>{t.organisation ?? t.buyer}</td></tr>
          <tr><td className="py-1.5 pr-4 text-slate-500">Listed on Open Machining</td><td>{formatDateTime(t.created_at ?? t.published_at)}</td></tr>
          <tr><td className="py-1.5 pr-4 text-slate-500">Bid end</td><td>{formatDateTime(t.bid_end_at)}</td></tr>
          <tr><td className="py-1.5 pr-4 text-slate-500">Match criteria</td><td>Processes, materials, location, value band, certifications, registrations and eligibility as stated in the tender (algorithm m1.0, no paid ranking)</td></tr>
          <tr><td className="py-1.5 pr-4 text-slate-500">Vendors actually notified</td><td>{snap ? `${snap.notifiedVendors} vendor(s), ${snap.notifications} notification(s)` : '…'}</td></tr>
          <tr><td className="py-1.5 pr-4 text-slate-500">Vendors whose capability matches (not all notified)</td><td>{room.reach.matched} of {room.reach.network} (MSE {room.reach.mse}, women-owned {room.reach.women}, SC/ST-owned {room.reach.sc_st}, startups {room.reach.startups})</td></tr>
          <tr><td className="py-1.5 pr-4 text-slate-500">Engagement</td><td>{room.stats.views} page views (approximate) · {room.stats.saves} saved · {room.stats.interested} requests</td></tr>
        </tbody>
      </table>
      <h2 className="mt-6 font-semibold text-slate-900">Outreach log</h2>
      <table className="mt-2 w-full text-sm">
        <thead className="border-b text-left text-xs uppercase text-slate-500"><tr><th className="py-1.5">Date</th><th>Channel</th><th>Recipient</th></tr></thead>
        <tbody className="divide-y divide-slate-100">
          {room.outreach.map((o) => <tr key={o.id}><td className="py-1.5">{formatDateTime(o.created_at)}</td><td>{o.channel.replace('_', ' ')}</td><td>{room.isClosed ? o.vendor ?? 'Network vendor' : 'Network vendor'}</td></tr>)}
          {!room.outreach.length && <tr><td colSpan={3} className="py-2 text-slate-500">No outreach logged yet.</td></tr>}
        </tbody>
      </table>
      <p className="mt-8 border-t pt-4 text-xs text-slate-500">
        Supplementary evidence of additional publicity; not a procurement record. Bids for this tender are accepted only on the official portal. Vendor identities are withheld until after bid end.
        {snap && <span className="mt-1 block font-mono">Integrity hash (SHA-256): {snap.hash}</span>}
      </p>
    </div>
  );
}
