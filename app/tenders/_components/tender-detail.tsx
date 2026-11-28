'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowLeft, Download, ExternalLink, Factory, Megaphone } from 'lucide-react';
import { toast } from 'sonner';
import type { Bid, Corrigendum, PipelineItem, Question, Tender } from '../_lib/types';
import type { MatchResult } from '../_lib/match';
import { formatDate, formatDateTime, formatINR, notStated, yesNo } from '../_lib/format';
import {
  BID_SYSTEMS, BIDDER_TYPES, CERTIFICATIONS, DRAWINGS, INDUSTRIES, MATERIALS, MII_OPTIONS, PROCUREMENT_TYPES, REGISTRATIONS,
  labelOf, processLabel, stateName,
} from '../_lib/taxonomy';
import { Card, CategoryPill, Countdown, FitBadge, KV, LifecyclePill, MatchExplainer, OfficialPortalBanner, Pill, SampleNotice, SourceAttribution, SourceChip, TagPills, btn } from './bits';
import { TenderActions } from './tender-actions';
import { Clarifications, QuotePanel } from './quote-panel';
import { useTm } from './tm-provider';
import { AiPanel, BidderTable, GoNoGo, SimilarResults } from './tender-insights';
import { slugify } from '../_lib/taxonomy';

interface Detail {
  tender: Tender;
  corrigenda: Corrigendum[];
  questions: Question[];
  myBid: Bid | null;
  myPipeline: PipelineItem | null;
  fit: MatchResult | null;
  canQuote: boolean;
  isOwner: boolean;
  invited: boolean;
  hasCapability: boolean;
}

const ns = (v: React.ReactNode) => (v === null || v === undefined || v === '' ? <span className="text-slate-400">{notStated}</span> : v);

export function TenderDetailView({ initial, id, isSample, capacity, from }: { initial: { tender: Tender; corrigenda: Corrigendum[] } | null; id: string; isSample?: boolean; capacity?: { matched: number; network: number; mse: number } | null; from?: string }) {
  const tm = useTm();
  const [d, setD] = useState<Detail | null>(initial ? { ...initial, questions: [], myBid: null, myPipeline: null, fit: null, canQuote: false, isOwner: false, invited: false, hasCapability: false } : null);
  const [loading, setLoading] = useState(!initial);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!tm.ready) return;
    if (isSample && tm.mode === 'live') {
      setLoading(false);
      return;
    }
    let alive = true;
    tm.call<Detail>('getTender', { id })
      .then((res) => alive && setD(res))
      .catch((e) => alive && !initial && setError(e.message))
      .finally(() => alive && setLoading(false));
    if (initial) tm.call('trackView', { id }).catch(() => undefined);
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tm.ready, tm.mode, tm.demoRole, tm.email, id]);

  if (loading && !d) return <div className="mx-auto max-w-7xl px-4 py-16 text-center text-slate-500">Loading tender…</div>;
  if (!d) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-xl font-semibold text-slate-900">Tender not found</h1>
        <p className="mt-2 text-sm text-slate-600">{error ?? 'It may be invite-only, still under review, or removed.'} {!tm.signedIn && 'If you were invited, sign in to view it.'}</p>
        <Link href="/tenders/all" className={`${btn.primary} mt-6`}>Browse tenders</Link>
      </div>
    );
  }

  const t = d.tender;
  const official = t.bid_mode === 'official_portal';
  const teamHref = '#actions';

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <Link href={from ? `/tenders/all?${from}` : '/tenders/all'} className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-blue-700">
        <ArrowLeft className="h-4 w-4" /> Back to results
      </Link>
      {isSample && <div className="mb-4"><SampleNotice what="tender" /></div>}

      <header className="mb-5">
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          <SourceChip t={t} />
          <CategoryPill v={t.procurement_category} />
          {t.procurement_type && <Pill>{labelOf(PROCUREMENT_TYPES, t.procurement_type)}</Pill>}
          <LifecyclePill t={t} />
          {t.visibility === 'invite_only' && <Pill tone="amber">Invite only{d.invited ? ' — you are invited' : ''}</Pill>}
          {t.moderation_status !== 'approved' && <Pill tone="amber">{t.moderation_status === 'pending' ? 'Under review' : 'Rejected'}</Pill>}
          {t.verified_buyer && <Pill tone="green">Verified buyer</Pill>}
          <TagPills tags={t.system_tags} max={6} />
        </div>
        <h1 className="text-2xl font-bold leading-tight tracking-tight text-slate-900 md:text-3xl">{t.title}</h1>
        <p className="mt-1 text-slate-600">
          <Link href={`/tenders/organisations/${slugify(t.organisation || t.buyer)}`} className="hover:text-blue-700 hover:underline">{t.buyer}</Link>
          {t.department && t.department !== t.buyer ? ` · ${t.department}` : ''}
        </p>
        <p className="mt-1 flex flex-wrap gap-x-4 text-sm text-slate-500">
          {t.portal_tender_id && <span>Tender ID <span className="font-mono text-slate-700">{t.portal_tender_id}</span></span>}
          {t.reference_no && t.reference_no !== t.portal_tender_id && <span>Ref. <span className="font-mono text-slate-700">{t.reference_no}</span></span>}
          <Countdown iso={t.bid_end_at} />
        </p>
        {d.isOwner && (
          <Link href={`/tenders/dashboard/tenders/${t.id}`} className={`${btn.primary} mt-3`}>Open control room</Link>
        )}
      </header>

      <div className="space-y-3">
        {official && <OfficialPortalBanner t={t} />}
        {t.admin_tags.includes('om-prime') && (
          <div className="flex items-start gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
            <Megaphone className="mt-0.5 h-5 w-5 flex-shrink-0" />
            <p>
              <strong>Open Machining is assembling a team for this tender.</strong> Manufacturers who can make part of the scope can join — use “Offer to subcontract”.
              Open Machining declares when it bids as prime and never uses your quote data to compete against you.
            </p>
          </div>
        )}
        {d.corrigenda.length > 0 && (
          <a href="#corrigenda" className="block rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">
            {d.corrigenda.length} corrigendum{d.corrigenda.length > 1 ? 'a' : ''} issued — latest {formatDate(d.corrigenda[0].published_at)}: {d.corrigenda[0].summary}
          </a>
        )}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <Card title="Key facts">
            <dl className="divide-y divide-slate-100">
              <KV label="Estimated value">{t.value ? formatINR(t.value) : ns(null)}</KV>
              <KV label="Organisation">{ns(t.organisation ?? t.buyer)}</KV>
              {t.ministry && <KV label="Ministry">{t.ministry}</KV>}
              <KV label="Location">
                {ns([t.city, stateName(t.state)].filter(Boolean).join(', ') || null)}
                {t.site_state && t.site_state !== t.state && <span className="block text-slate-500">Work site: {[t.site_location, stateName(t.site_state)].filter(Boolean).join(', ')}</span>}
              </KV>
              <KV label="Bid system">{ns(labelOf(BID_SYSTEMS, t.bid_system) || null)}{t.reverse_auction ? ' · Reverse auction' : ''}</KV>
              <KV label="Evaluation">{ns(t.evaluation_method ? t.evaluation_method.toUpperCase() : null)}</KV>
              <KV label="Industry">{ns(labelOf(INDUSTRIES, t.industry) || null)}</KV>
              <KV label="Quantity">{ns(t.quantity_summary)}</KV>
              <KV label="Delivery / completion">{ns(t.delivery_period_days ? `${t.delivery_period_days} days` : null)}</KV>
            </dl>
          </Card>

          <Card title="Key dates (IST)">
            <ol className="relative ml-2 border-l border-slate-200 text-sm">
              {([
                ['Published', t.published_at],
                ['Pre-bid meeting', t.prebid_at],
                ['Bid submission closes', t.bid_end_at],
                ['Bid opening', t.bid_opening_at],
              ] as const).map(([label, at]) => (
                <li key={label} className="mb-3 ml-4">
                  <span className={`absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full border-2 border-white ${at ? 'bg-blue-600' : 'bg-slate-300'}`} />
                  <p className="font-medium text-slate-900">{label}</p>
                  <p className="text-slate-600">{at ? formatDateTime(at) : <span className="text-slate-400">Not stated</span>}</p>
                </li>
              ))}
            </ol>
          </Card>

          <Card title="Money & MSE benefits">
            <dl className="divide-y divide-slate-100">
              <KV label="EMD / bid security">
                {t.emd_amount === null || t.emd_amount === undefined ? ns(null) : formatINR(t.emd_amount)}
                {t.emd_exempt_mse === true && <Pill tone="green">MSE exempt per tender</Pill>}
                {t.emd_exempt_mse == null && <span className="block text-xs text-slate-500">MSE exemption not stated</span>}
              </KV>
              <KV label="Tender fee">{t.tender_fee == null ? ns(null) : formatINR(t.tender_fee)}{t.tender_fee_exempt_mse ? ' · waived for MSEs' : ''}</KV>
              <KV label="Performance security">{ns(t.pbg_pct != null ? `${t.pbg_pct}% of contract value` : null)}</KV>
              <KV label="MSE turnover/experience relaxation">{yesNo(t.mse_relaxation)}</KV>
              <KV label="Startup relaxation">{yesNo(t.startup_relaxation)}</KV>
              <KV label="MSE purchase preference">{yesNo(t.mse_purchase_preference)}</KV>
              <KV label="Make in India (PPP-MII)">{ns(labelOf(MII_OPTIONS, t.ppp_mii) || null)}</KV>
            </dl>
          </Card>

          <Card title="Eligibility">
            <dl className="divide-y divide-slate-100">
              <KV label="Min. average turnover">{t.elig_min_avg_turnover ? formatINR(t.elig_min_avg_turnover) : ns(null)}</KV>
              <KV label="Min. experience">{ns(t.elig_min_experience_years ? `${t.elig_min_experience_years} years` : null)}</KV>
              <KV label="Similar work">{ns(t.elig_similar_work)}{t.elig_similar_work_min_value ? <span className="block text-slate-500">Largest single work ≥ {formatINR(t.elig_similar_work_min_value)}</span> : null}</KV>
              <KV label="Certifications">{t.required_certifications.length ? t.required_certifications.map((c) => labelOf(CERTIFICATIONS, c)).join(', ') : ns(null)}</KV>
              <KV label="Vendor registration">{t.required_registrations.length ? t.required_registrations.map((r) => labelOf(REGISTRATIONS, r)).join(', ') : ns(null)}</KV>
              {t.contractor_class_required && <KV label="Contractor class">{t.contractor_class_required}</KV>}
              <KV label="Who may bid">{ns(labelOf(BIDDER_TYPES, t.bidder_type) || null)}</KV>
              <KV label="JV / consortium">{yesNo(t.jv_allowed)}</KV>
            </dl>
          </Card>

          <Card title="Scope & items">
            <div className="mb-3 flex flex-wrap gap-1.5">
              {t.process_tags.map((p) => <Pill key={p} tone="blue">{processLabel(p)}</Pill>)}
              {t.materials.map((m) => <Pill key={m}>{labelOf(MATERIALS, m)}</Pill>)}
              {t.drawings_availability && <Pill tone="amber">{labelOf(DRAWINGS, t.drawings_availability)}</Pill>}
            </div>
            {(t.approved_makes ?? []).length > 0 && <p className="mb-3 text-sm text-slate-600">Approved makes: {t.approved_makes!.join(', ')}</p>}
            {t.description && <p className="mb-3 whitespace-pre-line text-sm text-slate-700">{t.description}</p>}
            {t.items.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr><th className="py-2 pr-3">#</th><th className="py-2 pr-3">Item</th><th className="py-2 pr-3">Part / drawing</th><th className="py-2 pr-3">Material</th><th className="py-2 text-right">Qty</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {t.items.map((i, idx) => (
                      <tr key={idx}>
                        <td className="py-2 pr-3 text-slate-400">{i.line_no ?? idx + 1}</td>
                        <td className="py-2 pr-3 text-slate-900">{i.description}</td>
                        <td className="py-2 pr-3 font-mono text-xs text-slate-600">{[i.part_no, i.drawing_no].filter(Boolean).join(' · ') || '—'}</td>
                        <td className="py-2 pr-3 text-slate-600">{i.material ?? '—'}</td>
                        <td className="py-2 text-right tabular-nums">{i.qty != null ? `${i.qty.toLocaleString('en-IN')} ${i.unit ?? ''}` : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-slate-500">Item list not captured — see the official document.</p>
            )}
          </Card>

          <AiPanel tender={t} isOwner={d.isOwner} sample={isSample && tm.mode === 'live'} onUpdated={(nt) => setD({ ...d, tender: nt })} />

          <Card title="Documents">
            {t.documents.length ? (
              <ul className="space-y-2 text-sm">
                {t.documents.map((doc, i) => (
                  <li key={i}>
                    {doc.url ? (
                      <a href={doc.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:underline">
                        <ExternalLink className="h-4 w-4" /> {doc.title}
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const { url } = await tm.call<{ url: string }>('documentUrl', { tenderId: t.id, index: i });
                            window.open(url, '_blank', 'noopener');
                          } catch (e: any) {
                            toast.error(e.message);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:underline"
                      >
                        <Download className="h-4 w-4" /> {doc.title} <span className="text-xs text-slate-500">(access logged)</span>
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">{official ? 'Download the tender documents from the official portal.' : 'No documents attached.'}</p>
            )}
          </Card>

          {d.corrigenda.length > 0 && (
            <Card id="corrigenda" title="Corrigenda">
              <ol className="space-y-4">
                {d.corrigenda.map((c) => (
                  <li key={c.id} className="text-sm">
                    <p className="font-medium text-slate-900">#{c.seq} · {formatDateTime(c.published_at)} — {c.summary}</p>
                    <table className="mt-2 w-full text-left text-xs">
                      <tbody className="divide-y divide-slate-100">
                        {c.changes.map((ch, i) => (
                          <tr key={i} className={ch.critical ? 'text-red-700' : 'text-slate-700'}>
                            <td className="py-1 pr-3 font-medium">{ch.label}{ch.critical ? ' (critical)' : ''}</td>
                            <td className="py-1 pr-3 line-through opacity-60">{String(ch.old ?? '—')}</td>
                            <td className="py-1">{String(ch.new ?? '—')}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </li>
                ))}
              </ol>
            </Card>
          )}

          {(t.lifecycle === 'awarded' || t.awarded_to) && (
            <Card title="Result">
              <dl className="divide-y divide-slate-100">
                <KV label="Awarded to">{ns(t.awarded_to)}</KV>
                <KV label="Awarded value">{t.awarded_value ? formatINR(t.awarded_value) : ns(null)}</KV>
                <KV label="L1">{ns(t.l1_bidder)}{t.l1_value ? ` · ${formatINR(t.l1_value)}` : ''}</KV>
                <KV label="Bidders">{ns(t.bidder_count)}</KV>
                <KV label="Award date">{ns(t.award_date ? formatDate(t.award_date) : null)}</KV>
                {t.value && t.awarded_value ? <KV label="vs estimate">{(((t.awarded_value - t.value) / t.value) * 100).toFixed(1)}%</KV> : null}
              </dl>
              <BidderTable tender={t} />
              {t.result_source_url && <a href={t.result_source_url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-sm text-blue-700 hover:underline">Source <ExternalLink className="h-3 w-3" /></a>}
            </Card>
          )}

          {!official && (
            <>
              <QuotePanel tender={t} myBid={d.myBid} canQuote={d.canQuote} hasCapability={d.hasCapability} onSaved={(b) => setD({ ...d, myBid: b })} />
              <Clarifications tender={t} questions={d.questions} onAsked={(q) => setD({ ...d, questions: [...d.questions, q] })} />
            </>
          )}

          <SourceAttribution t={t} />
        </div>

        <aside className="space-y-4 lg:sticky lg:top-40 lg:self-start">
          {d.fit ? (
            <Card title="Your fit">
              <div className="mb-3"><FitBadge m={d.fit} /></div>
              <MatchExplainer m={d.fit} full teamHref={teamHref} />
              <p className="mt-3 text-xs text-slate-400">Score from your capability profile and this tender&apos;s stated fields only. No paid or hidden factors.</p>
            </Card>
          ) : (tm.role === 'manufacturer' || tm.role === 'contractor') && !d.hasCapability ? (
            <Card title="Your fit">
              <p className="text-sm text-slate-600">Create your capability profile to see a fit score, reasons and blockers for every tender.</p>
              <Link href="/tenders/dashboard/profile" className={`${btn.primary} mt-3 w-full`}>Create profile (2 min)</Link>
            </Card>
          ) : null}
          {(tm.role === 'manufacturer' || tm.role === 'contractor') && d.hasCapability && !(isSample && tm.mode === 'live') && <GoNoGo tender={t} />}
          <Card title="Actions" id="actions">
            <TenderActions tender={t} pipeline={d.myPipeline} onPipeline={(p) => setD({ ...d, myPipeline: p })} sample={isSample} />
          </Card>
          <SimilarResults tender={t} sample={isSample} />
          {capacity && (
            <Card title={<h2 className="flex items-center gap-2 font-semibold text-slate-900"><Factory className="h-4 w-4" /> Network capacity</h2>}>
              <p className="text-sm text-slate-700">
                <strong className="text-2xl text-slate-900">{capacity.matched}</strong> of {capacity.network} network units match this tender&apos;s processes and eligibility ({capacity.mse} MSEs).
              </p>
              <Link href={`/tenders/vendors?for=${t.id}`} className="mt-2 inline-block text-sm font-medium text-blue-700">See matching capacity →</Link>
            </Card>
          )}
        </aside>
      </div>
    </main>
  );
}
