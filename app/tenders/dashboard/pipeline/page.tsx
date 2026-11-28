'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Download, KanbanSquare, Rows3, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { PipelineItem, Tender } from '../../_lib/types';
import { PIPELINE_STAGES, REASON_CODES, labelOf } from '../../_lib/taxonomy';
import { downloadText, formatDate, formatINR, toCsv } from '../../_lib/format';
import { Countdown, Empty, Field, Pill, Stat, btn, cx, inputCls } from '../../_components/bits';
import { Modal } from '../../_components/modal';
import { useOp, useTm } from '../../_components/tm-provider';

type Row = { item: PipelineItem; tender: Tender; changed: boolean };
const ACTIVE = ['watching', 'evaluating', 'preparing', 'submitted', 'tech_opened', 'price_opened'];

export default function PipelinePage() {
  const tm = useTm();
  const { data, loading, error, setData } = useOp<{ items: Row[] }>('pipelineList', {});
  const [view, setView] = useState<'kanban' | 'table'>('kanban');
  const [tag, setTag] = useState('');
  const [edit, setEdit] = useState<Row | null>(null);
  const rows = useMemo(() => (data?.items ?? []).filter((r) => !tag || r.item.user_tags.includes(tag)), [data, tag]);
  const allTags = useMemo(() => Array.from(new Set((data?.items ?? []).flatMap((r) => r.item.user_tags))).sort(), [data]);
  const exempt = (t: Tender) => !!t.emd_exempt_mse && ['micro', 'small'].includes(tm.capability?.msme_category ?? '');
  const emdExposure = rows.filter((r) => ['preparing', 'submitted', 'tech_opened', 'price_opened'].includes(r.item.stage)).reduce((s, r) => s + (exempt(r.tender) ? 0 : r.tender.emd_amount ?? 0), 0);

  if (tm.role !== 'manufacturer' && tm.role !== 'contractor') return <Empty>The pipeline is for manufacturers and contractors.</Empty>;
  if (loading && !data) return <p className="text-slate-500">Loading pipeline…</p>;
  if (error) return <p className="rounded-md bg-red-50 p-4 text-sm text-red-700">{error}</p>;

  async function save(row: Row, patch: Partial<PipelineItem> & { markSeen?: boolean }) {
    try {
      const { item } = await tm.call<{ item: PipelineItem }>('pipelineSave', { tenderId: row.tender.id, ...patch });
      setData((d) => d && { items: d.items.map((r) => (r.tender.id === row.tender.id ? { ...r, item, changed: patch.markSeen ? false : r.changed } : r)) });
      return true;
    } catch (e: any) {
      toast.error(e.message);
      return false;
    }
  }
  async function move(row: Row, stage: string) {
    let reason_code: string | undefined;
    if (stage === 'lost' || stage === 'no_bid') {
      setEdit({ ...row, item: { ...row.item, stage } });
      return;
    }
    if (await save(row, { stage, reason_code })) toast.success(`Moved to ${labelOf(PIPELINE_STAGES, stage)}`);
  }
  async function remove(row: Row) {
    if (!window.confirm('Remove from pipeline?')) return;
    await tm.call('pipelineRemove', { tenderId: row.tender.id });
    setData((d) => d && { items: d.items.filter((r) => r.tender.id !== row.tender.id) });
  }
  function exportCsv() {
    downloadText(
      'pipeline.csv',
      toCsv(rows.map((r) => ({
        tender: r.tender.title, tender_id: r.tender.portal_tender_id, buyer: r.tender.buyer, stage: labelOf(PIPELINE_STAGES, r.item.stage),
        reason: labelOf(REASON_CODES, r.item.reason_code), bid_end: formatDate(r.tender.bid_end_at), value: r.tender.value ?? '', emd: r.tender.emd_amount ?? '',
        my_quote: r.item.quote_value ?? '', tags: r.item.user_tags, notes: r.item.notes ?? '', link: `${window.location.origin}/tenders/${r.tender.id}`,
      })))
    );
  }

  const card = (r: Row) => (
    <div key={r.tender.id} className="rounded-lg border border-slate-200 bg-white p-3 text-sm shadow-sm">
      <Link href={`/tenders/${r.tender.id}`} className="font-medium leading-snug text-slate-900 hover:text-blue-700">{r.tender.title}</Link>
      <p className="mt-0.5 text-xs text-slate-500">{r.tender.buyer}</p>
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
        <Countdown iso={r.tender.bid_end_at} />
        {r.tender.value ? <span className="text-slate-600">{formatINR(r.tender.value)}</span> : null}
        <span className="text-slate-500">EMD {r.tender.emd_exempt_mse ? 'MSE exempt' : formatINR(r.tender.emd_amount, 'n/s')}</span>
        {r.changed && <Pill tone="amber">Changed</Pill>}
        {r.item.user_tags.map((t) => <Pill key={t}>#{t}</Pill>)}
      </div>
      <div className="mt-2 flex items-center gap-1">
        <select value={r.item.stage} onChange={(e) => move(r, e.target.value)} className={cx(inputCls, 'py-1 text-xs')} aria-label="Stage">
          {PIPELINE_STAGES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
        <button type="button" onClick={() => setEdit(r)} className={cx(btn.ghost, 'text-xs')}>Notes</button>
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Active" value={rows.filter((r) => ACTIVE.includes(r.item.stage)).length} />
        <Stat label="Won" value={rows.filter((r) => r.item.stage === 'won').length} />
        <Stat label="EMD exposure" value={formatINR(emdExposure)} hint="Preparing → price opened; excludes EMD you are exempt from as an MSE" />
        <Stat label="Changed tenders" value={rows.filter((r) => r.changed).length} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-md border border-slate-300 bg-white p-0.5">
          <button type="button" onClick={() => setView('kanban')} className={cx('inline-flex items-center gap-1 rounded px-2.5 py-1 text-sm', view === 'kanban' ? 'bg-slate-900 text-white' : 'text-slate-600')}><KanbanSquare className="h-4 w-4" /> Board</button>
          <button type="button" onClick={() => setView('table')} className={cx('inline-flex items-center gap-1 rounded px-2.5 py-1 text-sm', view === 'table' ? 'bg-slate-900 text-white' : 'text-slate-600')}><Rows3 className="h-4 w-4" /> Table</button>
        </div>
        {allTags.length > 0 && (
          <select value={tag} onChange={(e) => setTag(e.target.value)} className={cx(inputCls, 'w-auto py-1.5')}>
            <option value="">All tags</option>
            {allTags.map((t) => <option key={t} value={t}>#{t}</option>)}
          </select>
        )}
        <button type="button" onClick={exportCsv} className={cx(btn.secondary, 'ml-auto')}><Download className="h-4 w-4" /> Export CSV</button>
      </div>

      {!rows.length ? (
        <Empty>Nothing in your pipeline yet. Save tenders from <Link href="/tenders/all" className="text-blue-700 underline">search</Link> or your matched feed.</Empty>
      ) : view === 'kanban' ? (
        <div className="flex gap-3 overflow-x-auto pb-2">
          {PIPELINE_STAGES.map((s) => {
            const col = rows.filter((r) => r.item.stage === s.value);
            if (!col.length && !ACTIVE.includes(s.value)) return null;
            return (
              <div key={s.value} className="w-72 flex-shrink-0 rounded-xl bg-slate-100 p-2">
                <p className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{s.label} · {col.length}</p>
                <div className="space-y-2">{col.map(card)}</div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="px-4 py-2">Tender</th><th className="px-4 py-2">Stage</th><th className="px-4 py-2">Closes</th><th className="px-4 py-2 text-right">Value</th><th className="px-4 py-2 text-right">My quote</th><th className="px-4 py-2">Tags</th><th /></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.tender.id}>
                  <td className="max-w-xs px-4 py-2"><Link href={`/tenders/${r.tender.id}`} className="font-medium text-slate-900 hover:text-blue-700">{r.tender.title}</Link>{r.changed && <Pill tone="amber">Changed</Pill>}</td>
                  <td className="px-4 py-2">{labelOf(PIPELINE_STAGES, r.item.stage)}{r.item.reason_code && <span className="block text-xs text-slate-500">{labelOf(REASON_CODES, r.item.reason_code)}</span>}</td>
                  <td className="px-4 py-2"><Countdown iso={r.tender.bid_end_at} /></td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatINR(r.tender.value || null)}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatINR(r.item.quote_value)}</td>
                  <td className="px-4 py-2 text-xs">{r.item.user_tags.map((t) => `#${t}`).join(' ')}</td>
                  <td className="px-4 py-2 text-right">
                    <button type="button" onClick={() => setEdit(r)} className={btn.ghost}>Edit</button>
                    <button type="button" onClick={() => remove(r)} className={btn.ghost} aria-label="Remove"><Trash2 className="h-4 w-4" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {edit && <EditPanel row={edit} onClose={() => setEdit(null)} onSave={async (p) => (await save(edit, p)) && setEdit(null)} />}
    </div>
  );
}

function EditPanel({ row, onClose, onSave }: { row: Row; onClose: () => void; onSave: (p: any) => void }) {
  const [stage, setStage] = useState(row.item.stage);
  const [reason, setReason] = useState(row.item.reason_code ?? '');
  const [notes, setNotes] = useState(row.item.notes ?? '');
  const [tags, setTags] = useState(row.item.user_tags.join(', '));
  const [quote, setQuote] = useState(row.item.quote_value?.toString() ?? '');
  const needsReason = stage === 'lost' || stage === 'no_bid';
  return (
    <Modal open onClose={onClose} title={row.tender.title}>
      <div className="space-y-3">
        {row.changed && <p className="rounded bg-amber-50 p-2 text-sm text-amber-800">This tender changed after you saved it. <Link href={`/tenders/${row.tender.id}#corrigenda`} className="underline">Review corrigenda</Link></p>}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Stage">
            <select value={stage} onChange={(e) => setStage(e.target.value)} className={inputCls}>
              {PIPELINE_STAGES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </Field>
          <Field label="Reason" required={needsReason}>
            <select value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls}>
              <option value="">—</option>
              {REASON_CODES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </Field>
        </div>
        <Field label="My quote value (₹, private)"><input type="number" value={quote} onChange={(e) => setQuote(e.target.value)} className={inputCls} /></Field>
        <Field label="Tags" hint="Comma separated, lowercase, up to 10"><input value={tags} onChange={(e) => setTags(e.target.value)} className={inputCls} /></Field>
        <Field label="Notes (private)"><textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} className={inputCls} /></Field>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={btn.secondary}>Cancel</button>
          <button
            type="button"
            disabled={needsReason && !reason}
            onClick={() => onSave({ stage, reason_code: reason || undefined, notes, user_tags: tags.split(',').map((t) => t.trim()).filter(Boolean), quote_value: quote ? Number(quote) : null, markSeen: true })}
            className={btn.primary}
          >
            Save
          </button>
        </div>
      </div>
    </Modal>
  );
}
