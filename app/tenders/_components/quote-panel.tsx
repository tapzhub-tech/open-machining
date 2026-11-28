'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Lock, MessageSquare } from 'lucide-react';
import { toast } from 'sonner';
import type { Bid, Question, Tender } from '../_lib/types';
import { formatDateTime, formatINR, isPast } from '../_lib/format';
import { Card, Field, Pill, btn, inputCls } from './bits';
import { useTm } from './tm-provider';

export function QuotePanel({ tender, myBid, canQuote, hasCapability, onSaved }: { tender: Tender; myBid: Bid | null; canQuote: boolean; hasCapability: boolean; onSaved: (b: Bid | null) => void }) {
  const tm = useTm();
  const [f, setF] = useState({
    total_amount: myBid?.total_amount ?? '',
    gst_pct: myBid?.gst_pct ?? 18,
    price_basis: myBid?.price_basis ?? 'ex_works',
    lead_time_days: myBid?.lead_time_days ?? '',
    validity_days: myBid?.validity_days ?? 90,
    deviations: myBid?.deviations ?? '',
    notes: myBid?.notes ?? '',
  });
  const [busy, setBusy] = useState(false);
  const closed = isPast(tender.bid_end_at);
  const set = (k: string, v: any) => setF((x) => ({ ...x, [k]: v }));

  async function submit() {
    setBusy(true);
    try {
      const { item } = await tm.call<{ item: Bid }>('submitQuote', { tenderId: tender.id, ...f });
      onSaved(item);
      toast.success(myBid ? `Quote revised (revision ${item.revision})` : 'Quote submitted', { description: 'Sealed until bid end — the buyer cannot see it before then.' });
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function withdraw() {
    if (!window.confirm('Withdraw your quote?')) return;
    try {
      await tm.call('withdrawQuote', { tenderId: tender.id });
      onSaved(myBid ? { ...myBid, status: 'withdrawn' } : null);
      toast.success('Quote withdrawn');
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  return (
    <Card id="quote" title={<h2 className="flex items-center gap-2 font-semibold text-slate-900"><Lock className="h-4 w-4 text-emerald-700" /> Quote on Open Machining</h2>}>
      <p className="mb-4 text-sm text-slate-600">
        This private RFQ takes quotes here. Quotes are <strong>sealed until {formatDateTime(tender.bid_end_at)}</strong> — the buyer cannot open them earlier, and other vendors never see your price.
      </p>
      {myBid && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm">
          Your quote: <strong>{formatINR(myBid.total_amount)}</strong> + GST {myBid.gst_pct ?? 18}% · {myBid.lead_time_days} days · revision {myBid.revision}
          <Pill tone={myBid.status === 'awarded' ? 'green' : myBid.status === 'not_awarded' || myBid.status === 'withdrawn' ? 'slate' : 'blue'}>
            {myBid.status === 'not_awarded' ? 'Not awarded' : myBid.status[0].toUpperCase() + myBid.status.slice(1)}
          </Pill>
          {tender.corrigendum_count > 0 && !closed && <span className="text-amber-700">Tender amended — review your quote.</span>}
        </div>
      )}
      {!tm.signedIn ? (
        <Link href="/tenders/signin" className={btn.primary}>Sign in as a manufacturer or contractor to quote</Link>
      ) : !hasCapability && (tm.role === 'manufacturer' || tm.role === 'contractor') ? (
        <Link href="/tenders/dashboard/profile" className={btn.primary}>Create your capability profile to quote</Link>
      ) : canQuote ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Total amount (₹, excl. GST)" required>
            <input type="number" min={1} value={f.total_amount} onChange={(e) => set('total_amount', e.target.value)} className={inputCls} />
          </Field>
          <Field label="GST %">
            <select value={f.gst_pct} onChange={(e) => set('gst_pct', Number(e.target.value))} className={inputCls}>
              {[0, 5, 12, 18, 28].map((g) => <option key={g} value={g}>{g}%</option>)}
            </select>
          </Field>
          <Field label="Price basis">
            <select value={f.price_basis} onChange={(e) => set('price_basis', e.target.value)} className={inputCls}>
              <option value="ex_works">Ex-works</option>
              <option value="for_destination">FOR destination</option>
            </select>
          </Field>
          <Field label="Lead time (days)" required>
            <input type="number" min={1} value={f.lead_time_days} onChange={(e) => set('lead_time_days', e.target.value)} className={inputCls} />
          </Field>
          <Field label="Quote validity (days)">
            <input type="number" min={1} value={f.validity_days} onChange={(e) => set('validity_days', e.target.value)} className={inputCls} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Deviations from specification">
              <textarea rows={2} value={f.deviations} onChange={(e) => set('deviations', e.target.value)} className={inputCls} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Notes to buyer">
              <textarea rows={2} value={f.notes} onChange={(e) => set('notes', e.target.value)} className={inputCls} />
            </Field>
          </div>
          <div className="flex gap-2 sm:col-span-2">
            <button type="button" onClick={submit} disabled={busy} className={btn.primary}>{busy ? 'Saving…' : myBid ? 'Revise quote' : 'Submit sealed quote'}</button>
            {myBid && myBid.status === 'submitted' && <button type="button" onClick={withdraw} className={btn.danger}>Withdraw</button>}
          </div>
        </div>
      ) : (
        <p className="text-sm text-slate-500">{closed ? 'Bid end has passed — quoting is closed.' : 'Quoting is open to manufacturers and contractors (and, for invite-only RFQs, invited vendors).'}</p>
      )}
    </Card>
  );
}

export function Clarifications({ tender, questions, onAsked }: { tender: Tender; questions: Question[]; onAsked: (q: Question) => void }) {
  const tm = useTm();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const closed = isPast(tender.bid_end_at);
  const isVendor = tm.role === 'manufacturer' || tm.role === 'contractor';

  async function ask() {
    setBusy(true);
    try {
      const { item } = await tm.call<{ item: Question }>('askQuestion', { tenderId: tender.id, question: text });
      onAsked({ ...item, asked_by: 'you' });
      setText('');
      toast.success('Question sent', { description: 'The buyer answers once for all bidders; your name is not shown.' });
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card id="clarifications" title={<h2 className="flex items-center gap-2 font-semibold text-slate-900"><MessageSquare className="h-4 w-4" /> Clarifications</h2>}>
      {questions.length ? (
        <ul className="space-y-3">
          {questions.map((q) => (
            <li key={q.id} className="rounded-lg border border-slate-100 p-3 text-sm">
              <p className="text-slate-900"><span className="font-semibold">Q:</span> {q.question}</p>
              <p className="mt-0.5 text-xs text-slate-400">{q.asked_by === 'you' ? 'You' : 'A bidder'} · {formatDateTime(q.created_at)}</p>
              {q.answer ? (
                <p className="mt-2 rounded bg-emerald-50 p-2 text-emerald-900"><span className="font-semibold">A:</span> {q.answer}</p>
              ) : (
                <p className="mt-2 text-xs text-amber-700">Awaiting buyer&apos;s answer</p>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-slate-500">No clarifications published yet.</p>
      )}
      {isVendor && !closed && (
        <div className="mt-4 space-y-2">
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} placeholder="Ask the buyer a question (answered for all bidders, your name hidden)" className={inputCls} />
          <button type="button" onClick={ask} disabled={busy || text.trim().length < 5} className={btn.secondary}>Ask question</button>
        </div>
      )}
    </Card>
  );
}
