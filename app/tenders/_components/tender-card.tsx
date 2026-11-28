'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Bookmark, BookmarkCheck, MapPin, MessageCircle } from 'lucide-react';
import { toast } from 'sonner';
import type { Tender } from '../_lib/types';
import { matchTender, type MatchResult } from '../_lib/match';
import { formatDate, formatINR, waShareUrl } from '../_lib/format';
import { MATERIALS, labelOf, processLabel, stateName } from '../_lib/taxonomy';
import { CategoryPill, Countdown, FitBadge, LifecyclePill, MatchExplainer, Pill, SourceChip, TagPills, btn, cx } from './bits';
import { useTm } from './tm-provider';

export function shareText(t: Tender) {
  const url = typeof window !== 'undefined' ? `${window.location.origin}/tenders/${t.id}` : `/tenders/${t.id}`;
  return `${t.title}\n${t.buyer}${t.bid_end_at ? `\nCloses ${formatDate(t.bid_end_at)}` : ''}\n${url}`;
}

export function TenderCard({ t, match, from, actions, showFit = true, asDiv = false }: { t: Tender; match?: MatchResult | null; from?: string; actions?: React.ReactNode; showFit?: boolean; asDiv?: boolean }) {
  const Tag = asDiv ? 'div' : 'li';
  const { capability, call, role } = useTm();
  const [saved, setSaved] = useState(false);
  const fit = useMemo(
    () => (match !== undefined ? match : showFit && capability ? matchTender(t, capability, { ignorePrefilters: true }) : null),
    [match, showFit, capability, t]
  );
  const href = `/tenders/${t.id}${from ? `?from=${encodeURIComponent(from)}` : ''}`;
  const where = stateName(t.site_state ?? t.state);
  const chips = [...t.process_tags.map(processLabel), ...t.materials.map((m) => labelOf(MATERIALS, m))].slice(0, 4);
  const isVendor = role === 'manufacturer' || role === 'contractor';

  async function save() {
    try {
      await call('pipelineSave', { tenderId: t.id });
      setSaved(true);
      toast.success('Saved to your pipeline');
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  return (
    <Tag className="px-5 py-4 transition hover:bg-slate-50/70">
      <div className="flex flex-col gap-3 md:flex-row md:items-start">
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
            <SourceChip t={t} />
            <CategoryPill v={t.procurement_category} />
            <LifecyclePill t={t} />
            {t.visibility === 'invite_only' && <Pill tone="amber">Invite only</Pill>}
            {t.bid_mode === 'on_platform' && <Pill tone="green">Quote on Open Machining</Pill>}
            {t.corrigendum_count > 0 && <Pill tone="amber">Corrigendum ×{t.corrigendum_count}</Pill>}
            {t.admin_tags.includes('om-prime') && <Pill tone="blue">Open Machining team bid</Pill>}
          </div>
          <Link href={href} className="block font-semibold leading-snug text-slate-900 hover:text-blue-700">
            {t.title}
          </Link>
          <p className="mt-0.5 text-sm text-slate-500">
            {t.buyer}
            {where && (
              <span className="ml-2 inline-flex items-center gap-0.5">
                <MapPin className="h-3.5 w-3.5" />
                {where}
                {t.site_state && t.site_state !== t.state ? ' (site)' : ''}
              </span>
            )}
            {t.portal_tender_id && <span className="ml-2 font-mono text-xs text-slate-400">{t.portal_tender_id}</span>}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {chips.map((c) => (
              <span key={c} className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{c}</span>
            ))}
            <TagPills tags={[...t.admin_tags, ...t.system_tags]} />
          </div>
          {fit && (
            <div className="mt-3 rounded-lg bg-slate-50 p-3">
              <MatchExplainer m={fit} />
            </div>
          )}
        </div>
        <div className="flex flex-row items-center justify-between gap-4 md:w-56 md:flex-col md:items-end md:text-right">
          <div className="space-y-0.5">
            <p className="font-semibold tabular-nums text-slate-900">{t.value ? formatINR(t.value) : <span className="text-sm font-normal text-slate-400">Value not disclosed</span>}</p>
            <p className="text-xs text-slate-500">
              EMD {t.emd_amount === null || t.emd_amount === undefined ? 'not stated' : formatINR(t.emd_amount)}
              {t.emd_exempt_mse && <span className="ml-1 font-medium text-emerald-700">· MSE exempt</span>}
            </p>
            <Countdown iso={t.bid_end_at} className="block text-sm" />
            {t.lifecycle === 'awarded' && t.awarded_value && <p className="text-xs text-blue-700">Awarded {formatINR(t.awarded_value)}</p>}
          </div>
          <div className="flex items-center gap-1">
            {fit && <FitBadge m={fit} compact />}
            {actions}
            {isVendor && (
              <button type="button" onClick={save} className={btn.ghost} title="Save to pipeline" aria-label="Save to pipeline">
                {saved ? <BookmarkCheck className="h-4 w-4 text-blue-700" /> : <Bookmark className="h-4 w-4" />}
              </button>
            )}
            <button type="button" onClick={() => window.open(waShareUrl(shareText(t)), '_blank', 'noopener')} className={cx(btn.ghost)} title="Share on WhatsApp" aria-label="Share on WhatsApp">
              <MessageCircle className="h-4 w-4 text-emerald-600" />
            </button>
          </div>
        </div>
      </div>
    </Tag>
  );
}
