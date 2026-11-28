'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { Guarantee } from '../../_lib/types';
import { GUARANTEE_KINDS, INSTRUMENTS, labelOf } from '../../_lib/taxonomy';
import { daysLeft, downloadText, formatDate, formatINR, toCsv } from '../../_lib/format';
import { Card, Empty, Field, Pill, Stat, btn, cx, inputCls } from '../../_components/bits';
import { Modal } from '../../_components/modal';
import { useOp, useTm } from '../../_components/tm-provider';

type Res = { items: Guarantee[]; exposure: number; expiring30: number };
const BLANK: Partial<Guarantee> = { kind: 'emd', instrument: 'bg', amount: 0, status: 'active' };

export default function GuaranteesPage() {
  const tm = useTm();
  const { data, reload } = useOp<Res>('guarantees', {});
  const [edit, setEdit] = useState<Partial<Guarantee> | null>(null);

  if (tm.role !== 'manufacturer' && tm.role !== 'contractor') return <Empty>The EMD & guarantee register is for manufacturers and contractors.</Empty>;

  async function save() {
    try {
      await tm.call('guaranteeSave', edit);
      toast.success('Saved');
      setEdit(null);
      reload();
    } catch (e: any) {
      toast.error(e.message);
    }
  }
  async function remove(g: Guarantee) {
    if (!window.confirm('Delete this entry?')) return;
    await tm.call('guaranteeDelete', { id: g.id });
    reload();
  }
  const set = (k: keyof Guarantee, v: any) => setEdit((e) => ({ ...e!, [k]: v }));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Active instruments" value={data?.items.filter((g) => g.status === 'active').length ?? '—'} />
        <Stat label="Money locked" value={formatINR(data?.exposure ?? 0)} hint="Active EMD, PBG, surety" />
        <Stat label="Expiring ≤ 30 days" value={data?.expiring30 ?? '—'} />
        <Stat label="Released / forfeited" value={data?.items.filter((g) => g.status !== 'active').length ?? '—'} />
      </div>
      <Card
        title="EMD, bank guarantee & surety register"
        action={
          <div className="flex gap-2">
            {data?.items.length ? <button type="button" onClick={() => downloadText('guarantees.csv', toCsv(data.items.map(({ id, user_id, tender_id, ...g }) => g)))} className={btn.ghost}>Export CSV</button> : null}
            <button type="button" onClick={() => setEdit({ ...BLANK })} className={btn.primary}><Plus className="h-4 w-4" /> Add</button>
          </div>
        }
      >
        {data?.items.length ? (
          <div className="-m-5 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr><th className="px-4 py-2">Tender</th><th className="px-4 py-2">Type</th><th className="px-4 py-2 text-right">Amount</th><th className="px-4 py-2">Issuer / no.</th><th className="px-4 py-2">Expires</th><th className="px-4 py-2">Status</th><th /></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((g) => {
                  const left = daysLeft(g.expires_on ? `${g.expires_on}T23:59:00+05:30` : null);
                  return (
                    <tr key={g.id}>
                      <td className="px-4 py-2">{g.tender_id ? <Link href={`/tenders/${g.tender_id}`} className="font-medium text-slate-900 hover:text-blue-700">{g.tender_label ?? 'Tender'}</Link> : g.tender_label ?? '—'}{g.notes && <span className="block text-xs text-slate-500">{g.notes}</span>}</td>
                      <td className="px-4 py-2">{labelOf(GUARANTEE_KINDS, g.kind)}<span className="block text-xs text-slate-500">{labelOf(INSTRUMENTS, g.instrument)}</span></td>
                      <td className="px-4 py-2 text-right tabular-nums">{formatINR(g.amount)}</td>
                      <td className="px-4 py-2 text-xs">{g.issuer ?? '—'}<span className="block font-mono">{g.number}</span></td>
                      <td className="px-4 py-2">{formatDate(g.expires_on, '—')}{g.status === 'active' && !Number.isNaN(left) && <span className={cx('block text-xs', left <= 7 ? 'font-semibold text-red-600' : left <= 30 ? 'text-amber-700' : 'text-slate-500')}>{left < 0 ? 'expired' : `${left} days left`}</span>}</td>
                      <td className="px-4 py-2"><Pill tone={g.status === 'active' ? 'green' : g.status === 'forfeited' ? 'red' : 'slate'}>{g.status}</Pill></td>
                      <td className="px-4 py-2 text-right"><button type="button" onClick={() => setEdit(g)} className={btn.ghost}>Edit</button><button type="button" onClick={() => remove(g)} className={btn.ghost} aria-label="Delete"><Trash2 className="h-4 w-4" /></button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>Track every EMD, PBG and surety bond you submit — we remind you 30 and 7 days before expiry so you can claim release or extend in time.</Empty>
        )}
      </Card>
      {edit && (
        <Modal open onClose={() => setEdit(null)} title={edit.id ? 'Edit instrument' : 'Add instrument'}>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2"><Field label="Tender"><input value={edit.tender_label ?? ''} onChange={(e) => set('tender_label', e.target.value)} placeholder="Tender title or ID" className={inputCls} /></Field></div>
            <Field label="Type"><select value={edit.kind} onChange={(e) => set('kind', e.target.value)} className={inputCls}>{GUARANTEE_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}</select></Field>
            <Field label="Instrument"><select value={edit.instrument ?? ''} onChange={(e) => set('instrument', e.target.value)} className={inputCls}>{INSTRUMENTS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}</select></Field>
            <Field label="Amount (₹)"><input type="number" min={0} value={edit.amount ?? 0} onChange={(e) => set('amount', Number(e.target.value))} className={inputCls} /></Field>
            <Field label="Number"><input value={edit.number ?? ''} onChange={(e) => set('number', e.target.value)} className={inputCls} /></Field>
            <div className="col-span-2"><Field label="Issuing bank / insurer"><input value={edit.issuer ?? ''} onChange={(e) => set('issuer', e.target.value)} className={inputCls} /></Field></div>
            <Field label="Issued on"><input type="date" value={edit.issued_on ?? ''} onChange={(e) => set('issued_on', e.target.value)} className={inputCls} /></Field>
            <Field label="Expires on"><input type="date" value={edit.expires_on ?? ''} onChange={(e) => set('expires_on', e.target.value)} className={inputCls} /></Field>
            <Field label="Claim period until"><input type="date" value={edit.claim_until ?? ''} onChange={(e) => set('claim_until', e.target.value)} className={inputCls} /></Field>
            <Field label="Status"><select value={edit.status} onChange={(e) => set('status', e.target.value)} className={inputCls}>{['active', 'released', 'forfeited', 'expired'].map((s) => <option key={s} value={s}>{s}</option>)}</select></Field>
            <div className="col-span-2"><Field label="Notes"><input value={edit.notes ?? ''} onChange={(e) => set('notes', e.target.value)} className={inputCls} /></Field></div>
            <div className="col-span-2 flex justify-end gap-2"><button type="button" onClick={() => setEdit(null)} className={btn.secondary}>Cancel</button><button type="button" onClick={save} className={btn.primary}>Save</button></div>
          </div>
        </Modal>
      )}
    </div>
  );
}
