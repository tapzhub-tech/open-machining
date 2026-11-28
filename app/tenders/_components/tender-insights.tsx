'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, CircleHelp, FileSearch, Sparkles, Upload, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import type { Tender } from '../_lib/types';
import type { MatchResult } from '../_lib/match';
import { formatDate, formatDateTime, formatINR } from '../_lib/format';
import { slugify } from '../_lib/taxonomy';
import { Card, FitBadge, MatchExplainer, Pill, btn, cx } from './bits';
import { useTm } from './tm-provider';

const page = (p?: number | null) => (p ? <span className="ml-1 rounded bg-slate-100 px-1 text-[10px] font-medium text-slate-500">p.{p}</span> : null);

export function AiPanel({ tender, isOwner, onUpdated, sample }: { tender: Tender; isOwner: boolean; onUpdated: (t: Tender) => void; sample?: boolean }) {
  const tm = useTm();
  const [busy, setBusy] = useState(false);
  const s = tender.ai_summary;

  async function analyse(file?: File) {
    if (!tm.signedIn) {
      window.location.href = '/tenders/signin';
      return;
    }
    setBusy(true);
    try {
      let storagePath: string | undefined;
      if (file) {
        if (!/\.pdf$/i.test(file.name)) throw new Error('Upload the tender document as a PDF');
        const { path, url } = await tm.call<{ path: string; url: string }>('uploadUrl', { filename: file.name, purpose: 'analysis' });
        const res = await fetch(url, { method: 'PUT', body: file, headers: { 'Content-Type': 'application/pdf' } });
        if (!res.ok) throw new Error(`Upload failed (${res.status})`);
        storagePath = path;
      }
      toast.info('Reading the document — this can take up to a minute…');
      const { tender: t } = await tm.call<{ tender: Tender }>('analyseTender', { tenderId: tender.id, storagePath, documentIndex: 0 });
      onUpdated(t);
      toast.success('Analysis ready');
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function apply() {
    try {
      const r = await tm.call<{ tender: Tender; applied: string[] }>('applyAiFields', { tenderId: tender.id });
      onUpdated(r.tender);
      toast.success(r.applied.length ? `Filled ${r.applied.length} empty field(s) from the document` : 'Nothing to fill — all fields already set');
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  return (
    <Card
      id="analysis"
      title={<h2 className="flex items-center gap-2 font-semibold text-slate-900"><Sparkles className="h-4 w-4 text-violet-600" /> Document analysis</h2>}
      action={s ? <span className="text-xs text-slate-400">{s.source} · {formatDateTime(tender.ai_extracted_at)}</span> : undefined}
    >
      {s ? (
        <div className="space-y-4 text-sm">
          <p className="text-slate-800">{s.summary}</p>
          {s.eligibility.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Eligibility</p>
              <ul className="space-y-1">{s.eligibility.map((e, i) => <li key={i}><span className="font-medium">{e.criterion}:</span> {e.text}{page(e.page)}</li>)}</ul>
            </div>
          )}
          {s.required_documents.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Documents to submit</p>
              <ul className="list-disc space-y-0.5 pl-5">{s.required_documents.map((d, i) => <li key={i}>{d.text}{page(d.page)}</li>)}</ul>
            </div>
          )}
          {s.financials.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Money & terms</p>
              <ul className="space-y-0.5">{s.financials.map((f, i) => <li key={i}><span className="font-medium">{f.label}:</span> {f.text}{page(f.page)}</li>)}</ul>
            </div>
          )}
          {s.risks.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Risks</p>
              <ul className="space-y-1">
                {s.risks.map((r, i) => (
                  <li key={i} className="flex items-start gap-1.5"><AlertTriangle className={cx('mt-0.5 h-4 w-4 flex-shrink-0', r.severity === 'high' ? 'text-red-600' : r.severity === 'medium' ? 'text-amber-600' : 'text-slate-400')} /><span>{r.text}{page(r.page)}</span></li>
                ))}
              </ul>
            </div>
          )}
          {s.scope.length > 0 && (
            <details>
              <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-slate-500">Scope & dates</summary>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">{s.scope.map((x, i) => <li key={i}>{x.text}{page(x.page)}</li>)}{s.key_dates.map((d, i) => <li key={`d${i}`}>{d.label}: {d.date ? formatDateTime(d.date) : d.text}{page(d.page)}</li>)}</ul>
            </details>
          )}
          {s.approved_makes.length > 0 && <p className="text-xs text-slate-600">Approved makes: {s.approved_makes.map((m) => <Link key={m} href={`/tenders/makes?q=${encodeURIComponent(m)}`} className="mr-2 underline">{m}</Link>)}</p>}
          <p className="text-xs text-slate-400">AI-extracted from the tender document with page references — always verify against the official document before bidding.</p>
          <div className="flex flex-wrap gap-2">
            {isOwner && <button type="button" onClick={apply} className={btn.secondary}>Fill empty fields from document</button>}
            {!sample && <label className={cx(btn.ghost, 'cursor-pointer')}><Upload className="h-4 w-4" /> Re-analyse with another PDF<input type="file" accept="application/pdf" className="hidden" onChange={(e) => e.target.files?.[0] && analyse(e.target.files[0])} /></label>}
          </div>
        </div>
      ) : (
        <div className="text-sm text-slate-600">
          <p>Let Claude read the tender PDF: eligibility, documents to submit, EMD and payment terms, risks and approved makes — each with the page it came from. Takes about a minute.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <label className={cx(btn.primary, 'cursor-pointer', busy && 'pointer-events-none opacity-50')}>
              <Upload className="h-4 w-4" /> {busy ? 'Analysing…' : 'Upload tender PDF & analyse'}
              <input type="file" accept="application/pdf" className="hidden" disabled={busy} onChange={(e) => e.target.files?.[0] && analyse(e.target.files[0])} />
            </label>
            {tender.documents.some((d) => d.storage_path || d.url) && (
              <button type="button" onClick={() => analyse()} disabled={busy} className={btn.secondary}><FileSearch className="h-4 w-4" /> Analyse attached document</button>
            )}
          </div>
          <p className="mt-2 text-xs text-slate-400">Portal documents often need a CAPTCHA to download — if the attached link fails, download the PDF yourself and upload it. 10 analyses per day.</p>
        </div>
      )}
    </Card>
  );
}

type GoNoGoRes = {
  decision: 'go' | 'go_with_partner' | 'review' | 'no_go';
  match: MatchResult;
  documents: { text: string; page: number | null; type: string | null; status: 'ready' | 'missing' | 'expired' | 'check'; vaultTitle: string | null }[];
  highRisks: { text: string; page?: number | null }[];
  usedAi: boolean;
};

const DECISION: Record<GoNoGoRes['decision'], { label: string; tone: string }> = {
  go: { label: 'Go', tone: 'bg-emerald-600' },
  go_with_partner: { label: 'Go with a partner', tone: 'bg-amber-500' },
  review: { label: 'Review before bidding', tone: 'bg-slate-600' },
  no_go: { label: 'No-go', tone: 'bg-red-600' },
};

export function GoNoGo({ tender }: { tender: Tender }) {
  const tm = useTm();
  const [r, setR] = useState<GoNoGoRes | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    tm.call<GoNoGoRes>('goNoGo', { tenderId: tender.id }).then((x) => alive && setR(x)).catch((e) => alive && setErr(e.message));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tender.id, tender.ai_extracted_at, tm.capability?.updated_at]);
  if (err) return null;
  if (!r) return <Card title="Go / no-go"><p className="text-sm text-slate-500">Checking…</p></Card>;
  const d = DECISION[r.decision];
  return (
    <Card title="Go / no-go">
      <div className="mb-3 flex items-center gap-3">
        <span className={cx('rounded px-2.5 py-1 text-sm font-bold text-white', d.tone)}>{d.label}</span>
        <FitBadge m={r.match} compact />
      </div>
      <MatchExplainer m={r.match} />
      {r.documents.length > 0 && (
        <div className="mt-4">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Documents vs your vault</p>
          <ul className="space-y-1 text-sm">
            {r.documents.map((x, i) => (
              <li key={i} className="flex items-start gap-1.5">
                {x.status === 'ready' ? <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-600" /> : x.status === 'check' ? <CircleHelp className="mt-0.5 h-4 w-4 flex-shrink-0 text-slate-400" /> : <XCircle className="mt-0.5 h-4 w-4 flex-shrink-0 text-red-600" />}
                <span>{x.text}{x.status === 'expired' && <span className="text-red-600"> — expires before bid end</span>}{x.status === 'missing' && <span className="text-red-600"> — not in vault</span>}</span>
              </li>
            ))}
          </ul>
          <Link href="/tenders/dashboard/vault" className="mt-1 inline-block text-xs font-medium text-blue-700">Open document vault →</Link>
        </div>
      )}
      {r.highRisks.length > 0 && <p className="mt-3 text-xs text-red-700">High risk: {r.highRisks.map((x) => x.text).join(' · ')}</p>}
      {!r.usedAi && <p className="mt-3 text-xs text-slate-500">Analyse the tender document for a document checklist and risks.</p>}
    </Card>
  );
}

type Similar = { id: string; title: string; buyer: string; award_date: string | null; value: number | null; winning: number | null; winner: string | null; bidders: number | null; vsEstimate: number | null };

export function SimilarResults({ tender, sample }: { tender: Tender; sample?: boolean }) {
  const tm = useTm();
  const [items, setItems] = useState<Similar[] | null>(null);
  useEffect(() => {
    if (sample && tm.mode === 'live') return;
    let alive = true;
    tm.call<{ items: Similar[] }>('similarResults', { id: tender.id }).then((r) => alive && setItems(r.items)).catch(() => alive && setItems([]));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tender.id, tm.mode, tm.ready]);
  if (!items?.length) return null;
  return (
    <Card title="Past results for similar work">
      <ul className="space-y-3 text-sm">
        {items.map((s) => (
          <li key={s.id}>
            <Link href={`/tenders/${s.id}`} className="font-medium text-slate-900 hover:text-blue-700">{s.title}</Link>
            <p className="text-xs text-slate-500">
              {s.buyer} · {formatDate(s.award_date, '—')} · won at {formatINR(s.winning)}
              {s.vsEstimate != null && <span className={s.vsEstimate < 0 ? 'text-emerald-700' : ''}> ({s.vsEstimate.toFixed(1)}% vs est.)</span>}
              {s.bidders ? ` · ${s.bidders} bidders` : ''}
            </p>
            {s.winner && <Link href={`/tenders/companies/${slugify(s.winner)}`} className="text-xs text-blue-700">{s.winner}</Link>}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-slate-400">Public award data. Use it to sanity-check your price, not to copy one.</p>
    </Card>
  );
}

export function BidderTable({ tender }: { tender: Tender }) {
  const rows = tender.result_bidders ?? [];
  if (!rows.length) return null;
  return (
    <table className="mt-4 w-full text-left text-sm">
      <thead className="border-b border-slate-200 text-xs uppercase text-slate-500"><tr><th className="py-1.5">Rank</th><th>Bidder</th><th className="text-right">Quoted</th><th className="text-right">Result</th></tr></thead>
      <tbody className="divide-y divide-slate-100">
        {[...rows].sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99)).map((b, i) => (
          <tr key={i}>
            <td className="py-1.5">{b.rank ? `L${b.rank}` : '—'}</td>
            <td><Link href={`/tenders/companies/${slugify(b.name)}`} className="text-slate-900 hover:text-blue-700">{b.name}</Link></td>
            <td className="text-right tabular-nums">{formatINR(b.quoted_value ?? null)}</td>
            <td className="text-right"><Pill tone={b.outcome === 'won' ? 'green' : b.outcome === 'disqualified' ? 'red' : 'slate'}>{b.outcome ?? '—'}</Pill></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
