// Small presentational pieces shared across /tenders (server- and client-safe).

import Link from 'next/link';
import { AlertTriangle, CheckCircle2, CircleHelp, ExternalLink, Info, ShieldCheck, XCircle } from 'lucide-react';
import type { Tender } from '../_lib/types';
import type { MatchResult } from '../_lib/match';
import { VERDICT_LABELS } from '../_lib/match';
import { countdown, formatDateTime } from '../_lib/format';
import { CATEGORIES, LIFECYCLES, PORTALS, SYSTEM_TAG_LABELS, labelOf } from '../_lib/taxonomy';
import { effectiveLifecycle } from '../_lib/filters';

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ');
}

export function Pill({ children, tone = 'slate', title }: { children: React.ReactNode; tone?: 'slate' | 'blue' | 'green' | 'amber' | 'red' | 'violet' | 'sky'; title?: string }) {
  const tones: Record<string, string> = {
    slate: 'bg-slate-100 text-slate-700 ring-slate-200',
    blue: 'bg-blue-50 text-blue-700 ring-blue-200',
    green: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    amber: 'bg-amber-50 text-amber-800 ring-amber-200',
    red: 'bg-red-50 text-red-700 ring-red-200',
    violet: 'bg-violet-50 text-violet-700 ring-violet-200',
    sky: 'bg-sky-50 text-sky-700 ring-sky-200',
  };
  return (
    <span title={title} className={cx('inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium ring-1 whitespace-nowrap', tones[tone])}>
      {children}
    </span>
  );
}

export function SourceChip({ t }: { t: Pick<Tender, 'source_portal' | 'source_portal_name'> }) {
  const tone = t.source_portal === 'gem' ? 'sky' : t.source_portal === 'private' ? 'green' : t.source_portal === 'defproc' ? 'slate' : 'violet';
  return <Pill tone={tone}>{t.source_portal_name || labelOf(PORTALS, t.source_portal)}</Pill>;
}

export function LifecyclePill({ t }: { t: Pick<Tender, 'lifecycle' | 'bid_end_at'> }) {
  const l = effectiveLifecycle(t);
  const tone = l === 'open' ? 'green' : l === 'awarded' ? 'blue' : l === 'cancelled' ? 'red' : l === 'draft' ? 'amber' : 'slate';
  return <Pill tone={tone}>{labelOf(LIFECYCLES, l)}</Pill>;
}

export function Countdown({ iso, className }: { iso?: string | null; className?: string }) {
  const c = countdown(iso);
  const tone = { none: 'text-slate-400', past: 'text-slate-400', urgent: 'text-red-600 font-semibold', soon: 'text-amber-700 font-semibold', ok: 'text-slate-600' }[c.tone];
  return <span className={cx('tabular-nums', tone, className)}>{c.text}</span>;
}

export function CategoryPill({ v }: { v?: string | null }) {
  if (!v) return null;
  return <Pill>{labelOf(CATEGORIES, v)}</Pill>;
}

export function TagPills({ tags, max = 3 }: { tags: string[]; max?: number }) {
  const shown = tags.filter((t) => SYSTEM_TAG_LABELS[t]).slice(0, max);
  return (
    <>
      {shown.map((t) => (
        <Pill key={t} tone={t === 'om-prime' ? 'blue' : t.startsWith('mse') || t === 'startup-relaxation' ? 'green' : 'slate'}>
          {SYSTEM_TAG_LABELS[t]}
        </Pill>
      ))}
    </>
  );
}

const verdictTone: Record<string, string> = {
  eligible: 'bg-emerald-600 text-white',
  eligible_with_partner: 'bg-amber-500 text-white',
  not_eligible: 'bg-red-600 text-white',
  unknown: 'bg-slate-500 text-white',
};

export function FitBadge({ m, compact = false }: { m: MatchResult; compact?: boolean }) {
  const ring = m.score >= 70 ? 'ring-emerald-500 text-emerald-700' : m.score >= 45 ? 'ring-amber-500 text-amber-700' : 'ring-slate-300 text-slate-500';
  return (
    <span className="inline-flex items-center gap-2" title={`Fit score ${m.score}/100 — ${VERDICT_LABELS[m.verdict]}`}>
      <span className={cx('inline-flex h-9 w-9 items-center justify-center rounded-full bg-white text-sm font-bold ring-2 tabular-nums', ring)}>{m.score}</span>
      {!compact && <span className={cx('rounded px-2 py-0.5 text-xs font-semibold', verdictTone[m.verdict])}>{VERDICT_LABELS[m.verdict]}</span>}
    </span>
  );
}

export function MatchExplainer({ m, full = false, profileHref = '/tenders/dashboard/profile', teamHref }: { m: MatchResult; full?: boolean; profileHref?: string; teamHref?: string }) {
  const reasons = full ? m.reasons : m.reasons.slice(0, 3);
  return (
    <div className="space-y-1.5 text-sm">
      {reasons.map((r) => (
        <p key={r.code + r.text} className="flex items-start gap-1.5 text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0" /> {r.text}
        </p>
      ))}
      {m.blockers.map((b) => (
        <p key={b.code} className="flex items-start gap-1.5 text-red-700">
          <XCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
          <span>
            {b.text}
            {b.remedy && (
              <>
                {' — '}
                {teamHref && /team|jv|partner/i.test(b.remedy) ? (
                  <a href={teamHref} className="font-medium underline">{b.remedy}</a>
                ) : (
                  <span className="text-red-600/80">{b.remedy}</span>
                )}
              </>
            )}
          </span>
        </p>
      ))}
      {full &&
        m.unknowns.map((u) => (
          <p key={u.code} className="flex items-start gap-1.5 text-slate-500">
            <CircleHelp className="mt-0.5 h-4 w-4 flex-shrink-0" />
            <span>
              {u.text}
              {/profile|add/i.test(u.text) && (
                <>
                  {' · '}
                  <Link href={profileHref} className="underline">Update profile</Link>
                </>
              )}
            </span>
          </p>
        ))}
      {full &&
        m.benefits.map((b) => (
          <p key={b} className="flex items-start gap-1.5 text-blue-800">
            <ShieldCheck className="mt-0.5 h-4 w-4 flex-shrink-0" /> {b}
          </p>
        ))}
      {!full && m.unknowns.length >= 4 && <p className="text-xs text-slate-500">Several details are not stated — score capped at 60.</p>}
    </div>
  );
}

export function OfficialPortalBanner({ t }: { t: Tender }) {
  const name = t.source_portal_name || labelOf(PORTALS, t.source_portal);
  return (
    <div className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <AlertTriangle className="mt-0.5 h-5 w-5 flex-shrink-0" />
      <div>
        <p className="font-semibold">
          Bids are accepted only on {name}
          {t.source_url && (
            <>
              {' — '}
              <a href={t.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline">
                open official tender <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </>
          )}
        </p>
        <p className="mt-0.5 text-amber-800">
          Open Machining helps you find, qualify and team for this tender. We never accept bids or payments for government tenders, and never ask for your DSC.
        </p>
      </div>
    </div>
  );
}

export function SourceAttribution({ t }: { t: Tender }) {
  const listed = t.ingest_channel === 'buyer';
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
      <span>
        {listed ? (t.verified_buyer ? 'Listed by buyer (verified)' : 'Listed by buyer') : `Aggregated from ${t.source_portal_name || labelOf(PORTALS, t.source_portal)}. Not listed by the buyer.`}
      </span>
      {t.source_fetched_at && <span>Updated {formatDateTime(t.source_fetched_at)}</span>}
      {t.source_url && (
        <a href={t.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-blue-700 hover:underline">
          Verify on official portal <ExternalLink className="h-3 w-3" />
        </a>
      )}
    </p>
  );
}

export function SampleNotice({ what = 'tenders' }: { what?: string }) {
  return (
    <p className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
      <Info className="mt-0.5 h-4 w-4 flex-shrink-0" />
      Sample {what} shown for illustration (no real organisations). Live tenders appear here once the GeM crawler and imports run.
    </p>
  );
}

export function Card({ title, action, children, className, id }: { title?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={cx('rounded-xl border border-slate-200 bg-white shadow-sm', className)}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3">
          {typeof title === 'string' ? <h2 className="font-semibold text-slate-900">{title}</h2> : title}
          {action}
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{value}</p>
      {hint && <p className="text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-lg border border-dashed border-slate-300 px-5 py-10 text-center text-sm text-slate-500">{children}</div>;
}

export function KV({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-5 gap-3 py-2 text-sm">
      <dt className="col-span-2 text-slate-500">{label}</dt>
      <dd className="col-span-3 text-slate-900">{children}</dd>
    </div>
  );
}

export const inputCls = 'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-50';
export const btn = {
  primary: 'inline-flex items-center justify-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50',
  secondary: 'inline-flex items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50',
  ghost: 'inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50',
  danger: 'inline-flex items-center justify-center gap-2 rounded-md border border-red-300 bg-white px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50',
};

export function Field({ label, hint, children, required }: { label: string; hint?: string; children: React.ReactNode; required?: boolean }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-slate-800">
        {label}
        {required && <span className="text-red-600"> *</span>}
      </span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}
