'use client';

import { useState } from 'react';
import { Download, FileCheck2, Plus, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import type { VaultDoc } from '../../_lib/types';
import { VAULT_TYPES, labelOf } from '../../_lib/taxonomy';
import { daysLeft, formatDate } from '../../_lib/format';
import { Card, Empty, Field, Pill, btn, cx, inputCls } from '../../_components/bits';
import { Modal } from '../../_components/modal';
import { useOp, useTm } from '../../_components/tm-provider';

export default function VaultPage() {
  const tm = useTm();
  const { data, reload } = useOp<{ items: VaultDoc[] }>('vault', {});
  const [edit, setEdit] = useState<Partial<VaultDoc> | null>(null);
  const [uploading, setUploading] = useState(false);

  if (tm.role !== 'manufacturer' && tm.role !== 'contractor') return <Empty>The document vault is for manufacturers and contractors.</Empty>;
  const set = (k: keyof VaultDoc, v: any) => setEdit((e) => ({ ...e!, [k]: v }));
  const have = new Set((data?.items ?? []).map((d) => d.doc_type));
  const essentials = ['gst', 'pan', 'udyam', 'iso', 'ca_turnover', 'balance_sheet', 'po', 'completion_certificate'];

  async function upload(file: File) {
    setUploading(true);
    try {
      const { path, url } = await tm.call<{ path: string; url: string }>('uploadUrl', { filename: file.name, purpose: 'vault' });
      const res = await fetch(url, { method: 'PUT', body: file, headers: { 'Content-Type': file.type || 'application/octet-stream' } });
      if (!res.ok) throw new Error(`Upload failed (${res.status})`);
      set('storage_path', path);
      toast.success('File uploaded (private)');
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setUploading(false);
    }
  }
  async function save() {
    try {
      await tm.call('vaultSave', edit);
      setEdit(null);
      reload();
      toast.success('Saved to vault');
    } catch (e: any) {
      toast.error(e.message);
    }
  }
  async function download(d: VaultDoc) {
    try {
      const { url } = await tm.call<{ url: string }>('vaultFileUrl', { id: d.id });
      window.open(url, '_blank', 'noopener');
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_300px]">
      <Card title="Document vault" action={<button type="button" onClick={() => setEdit({ doc_type: 'other' })} className={btn.primary}><Plus className="h-4 w-4" /> Add document</button>}>
        {data?.items.length ? (
          <ul className="-m-5 divide-y divide-slate-100">
            {data.items.map((d) => {
              const left = daysLeft(d.valid_till ? `${d.valid_till}T23:59:00+05:30` : null);
              return (
                <li key={d.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                  <FileCheck2 className="h-5 w-5 text-emerald-600" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-slate-900">{d.title}</p>
                    <p className="text-xs text-slate-500">{labelOf(VAULT_TYPES, d.doc_type)}{d.number ? ` · ${d.number}` : ''}{d.valid_till ? ` · valid till ${formatDate(d.valid_till)}` : ''}</p>
                  </div>
                  {!Number.isNaN(left) && <Pill tone={left < 0 ? 'red' : left <= 30 ? 'amber' : 'green'}>{left < 0 ? 'Expired' : left <= 30 ? `${left} days left` : 'Valid'}</Pill>}
                  {d.storage_path && <button type="button" onClick={() => download(d)} className={btn.ghost} aria-label="Download"><Download className="h-4 w-4" /></button>}
                  <button type="button" onClick={() => setEdit(d)} className={btn.ghost}>Edit</button>
                  <button type="button" onClick={async () => { if (window.confirm('Delete?')) { await tm.call('vaultDelete', { id: d.id }); reload(); } }} className={btn.ghost} aria-label="Delete"><Trash2 className="h-4 w-4" /></button>
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty>Keep GST, PAN, Udyam, ISO, turnover certificates and past POs here. Go/no-go checks compare a tender&apos;s required documents against your vault.</Empty>
        )}
      </Card>
      <Card title="Bid-ready checklist">
        <ul className="space-y-1.5 text-sm">
          {essentials.map((e) => (
            <li key={e} className={cx('flex items-center gap-2', have.has(e) ? 'text-emerald-700' : 'text-slate-500')}>
              <span className={cx('h-2 w-2 rounded-full', have.has(e) ? 'bg-emerald-500' : 'bg-slate-300')} /> {labelOf(VAULT_TYPES, e)}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-slate-500">Files are stored privately and only you can download them. Open Machining never submits bids with your documents or DSC.</p>
      </Card>
      {edit && (
        <Modal open onClose={() => setEdit(null)} title={edit.id ? 'Edit document' : 'Add document'}>
          <div className="space-y-3">
            <Field label="Type"><select value={edit.doc_type} onChange={(e) => set('doc_type', e.target.value)} className={inputCls}>{VAULT_TYPES.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}</select></Field>
            <Field label="Title" required><input value={edit.title ?? ''} onChange={(e) => set('title', e.target.value)} className={inputCls} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Number"><input value={edit.number ?? ''} onChange={(e) => set('number', e.target.value)} className={inputCls} /></Field>
              <Field label="Valid till"><input type="date" value={edit.valid_till ?? ''} onChange={(e) => set('valid_till', e.target.value)} className={inputCls} /></Field>
            </div>
            <label className={cx(btn.secondary, 'cursor-pointer')}>
              <Upload className="h-4 w-4" /> {uploading ? 'Uploading…' : edit.storage_path ? 'Replace file' : 'Attach file (PDF/JPG)'}
              <input type="file" className="hidden" accept=".pdf,.png,.jpg,.jpeg" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
            </label>
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setEdit(null)} className={btn.secondary}>Cancel</button><button type="button" onClick={save} disabled={!edit.title} className={btn.primary}>Save</button></div>
          </div>
        </Modal>
      )}
    </div>
  );
}
