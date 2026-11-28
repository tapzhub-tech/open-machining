'use client';

import Link from 'next/link';
import { useState } from 'react';
import { CalendarPlus, Flag, Handshake, LifeBuoy, MessageCircle, Search, ShieldCheck, Users, Wrench } from 'lucide-react';
import { toast } from 'sonner';
import type { PipelineItem, Tender } from '../_lib/types';
import { PIPELINE_STAGES, REASON_CODES } from '../_lib/taxonomy';
import { downloadText, waShareUrl } from '../_lib/format';
import { buildIcs } from '../_lib/ics';
import { btn, cx, Field, inputCls } from './bits';
import { Modal } from './modal';
import { shareText } from './tender-card';
import { useTm } from './tm-provider';

type Kind = 'bid_assistance' | 'teaming_partner' | 'subcontract_offer' | 'subcontractor_needed' | 'data_correction' | 'surety_bond';

const KIND_COPY: Record<Kind, { title: string; intro: string; placeholder: string }> = {
  bid_assistance: {
    title: 'Get bid help',
    intro: 'The Open Machining bid desk can read the tender, check eligibility, prepare documents, help with GeM / DPSU / RDSO vendor registration and costing. We quote a fee before you commit. We never submit bids with your DSC — you submit.',
    placeholder: 'What do you need help with? e.g. eligibility check and technical bid documents',
  },
  teaming_partner: {
    title: 'Find a teaming / JV partner',
    intro: 'Tell us the gap. We introduce suitable partners from the network — contact details are shared only when both sides agree.',
    placeholder: 'e.g. Need a lead bidder with ₹20 Cr turnover; we will make all machined parts',
  },
  subcontract_offer: {
    title: 'Offer to subcontract / offer capacity',
    intro: 'Let Open Machining know you can make part of this scope for whoever bids. We pass it to bidders and teams working on this tender.',
    placeholder: 'e.g. Can machine line items 1–3; 5-axis free 40% next quarter',
  },
  subcontractor_needed: {
    title: 'Request back-to-back quotes from network shops',
    intro: 'We contact the shops you choose (or suggest some) and collect quotes for the part of the scope you need. Your identity can stay masked.',
    placeholder: 'e.g. 40 machined base plates, IS 2062, drawings available',
  },
  surety_bond: {
    title: 'Surety bond / bank guarantee help',
    intro: 'Need an insurance surety bond or BG for the EMD or performance security? Open Machining introduces IRDAI-licensed insurers and banks we work with. Accepted instruments depend on the tender — check the money section.',
    placeholder: 'e.g. Surety bond for EMD of ₹9.8 L, valid 180 days',
  },
  data_correction: {
    title: 'Report an error',
    intro: 'Something wrong or out of date? We fix it against the official document.',
    placeholder: 'What is wrong? e.g. bid end was extended to 12 Dec on the portal',
  },
};

export function RequestDialog({ tender, kind, open, onClose }: { tender: Tender; kind: Kind; open: boolean; onClose: () => void }) {
  const { call } = useTm();
  const [message, setMessage] = useState('');
  const [gap, setGap] = useState('');
  const [role, setRole] = useState('lead');
  const [neededBy, setNeededBy] = useState('');
  const [masked, setMasked] = useState(true);
  const [busy, setBusy] = useState(false);
  const copy = KIND_COPY[kind];

  async function submit() {
    setBusy(true);
    try {
      await call('createInterest', {
        tenderId: tender.id,
        kind,
        message,
        details: { gap: gap || undefined, role: kind === 'teaming_partner' ? role : undefined, needed_by: neededBy || undefined, masked_identity: masked },
      });
      toast.success('Request sent to the Open Machining desk', { description: 'We respond within 1 working day. Track it under Dashboard → My requests.' });
      setMessage('');
      onClose();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={copy.title}>
      <p className="mb-4 text-sm text-slate-600">{copy.intro}</p>
      <div className="space-y-3">
        {kind === 'teaming_partner' && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Gap to fill">
              <select value={gap} onChange={(e) => setGap(e.target.value)} className={inputCls}>
                <option value="">Choose…</option>
                <option value="turnover">Turnover</option>
                <option value="similar_work">Similar work experience</option>
                <option value="class">Contractor class / registration</option>
                <option value="process">Process / machine capability</option>
                <option value="oem">OEM authorisation</option>
                <option value="certification">Certification</option>
              </select>
            </Field>
            <Field label="Your preferred role">
              <select value={role} onChange={(e) => setRole(e.target.value)} className={inputCls}>
                <option value="lead">Lead bidder</option>
                <option value="member">Member</option>
              </select>
            </Field>
          </div>
        )}
        {kind === 'subcontractor_needed' && (
          <>
            <Field label="Quotes needed by" hint="At least 2 days before bid end">
              <input type="date" value={neededBy} onChange={(e) => setNeededBy(e.target.value)} className={inputCls} />
            </Field>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={masked} onChange={(e) => setMasked(e.target.checked)} className="h-4 w-4 rounded border-slate-300" />
              Keep my company name hidden from the shops
            </label>
          </>
        )}
        <Field label="Details">
          <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={4} placeholder={copy.placeholder} className={inputCls} />
        </Field>
        <p className="text-xs text-slate-500">Your contact details are shared only with your consent.</p>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={btn.secondary}>Cancel</button>
          <button type="button" onClick={submit} disabled={busy} className={btn.primary}>{busy ? 'Sending…' : 'Send request'}</button>
        </div>
      </div>
    </Modal>
  );
}

export function TenderActions({ tender, pipeline, onPipeline, sample }: { tender: Tender; pipeline: PipelineItem | null; onPipeline: (p: PipelineItem | null) => void; sample?: boolean }) {
  const tm = useTm();
  const [dialog, setDialog] = useState<Kind | null>(null);
  const isVendor = tm.role === 'manufacturer' || tm.role === 'contractor';
  const blocked = sample && tm.mode === 'live';

  async function setStage(stage: string) {
    let reason: string | undefined;
    if (stage === 'lost' || stage === 'no_bid') {
      reason = window.prompt(`Reason (${REASON_CODES.map((r) => r.value).join(', ')})`, 'price') ?? undefined;
      if (!reason) return;
    }
    try {
      const { item } = await tm.call<{ item: PipelineItem }>('pipelineSave', { tenderId: tender.id, stage, reason_code: reason, markSeen: true });
      onPipeline(item);
      toast.success(pipeline ? 'Pipeline updated' : 'Saved to your pipeline');
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  function calendar() {
    if (tender.visibility === 'public' && !sample && tm.mode === 'live') {
      window.location.href = `/tenders/api/ics/${tender.id}`;
      return;
    }
    downloadText(`tender-${tender.portal_tender_id ?? tender.id}.ics`, buildIcs(tender, window.location.href), 'text/calendar');
  }

  const open = (k: Kind) => {
    if (!tm.signedIn) {
      window.location.href = '/tenders/signin';
      return;
    }
    if (blocked) {
      toast.info('This is a sample tender. Actions work on live tenders or in demo mode.');
      return;
    }
    setDialog(k);
  };

  return (
    <div className="space-y-3">
      {isVendor ? (
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">My pipeline</label>
          <select value={pipeline?.stage ?? ''} onChange={(e) => e.target.value && setStage(e.target.value)} disabled={blocked} className={inputCls}>
            <option value="">{pipeline ? '' : 'Save to pipeline…'}</option>
            {PIPELINE_STAGES.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
        </div>
      ) : !tm.signedIn ? (
        <Link href="/tenders/signin" className={cx(btn.primary, 'w-full')}>Sign in to save & get matched</Link>
      ) : null}
      <div className="grid grid-cols-1 gap-1.5">
        {(isVendor || !tm.signedIn) && (
          <>
            <button type="button" onClick={() => open('bid_assistance')} className={cx(btn.secondary, 'justify-start')}>
              <LifeBuoy className="h-4 w-4 text-blue-700" /> Get bid help
            </button>
            <button type="button" onClick={() => open('teaming_partner')} className={cx(btn.secondary, 'justify-start')}>
              <Handshake className="h-4 w-4 text-blue-700" /> Team up / find JV partner
            </button>
            {tm.role === 'contractor' ? (
              <button type="button" onClick={() => open('subcontractor_needed')} className={cx(btn.secondary, 'justify-start')}>
                <Users className="h-4 w-4 text-blue-700" /> Need a subcontractor
              </button>
            ) : (
              <button type="button" onClick={() => open('subcontract_offer')} className={cx(btn.secondary, 'justify-start')}>
                <Wrench className="h-4 w-4 text-blue-700" /> Offer to subcontract
              </button>
            )}
            <button type="button" onClick={() => open('surety_bond')} className={cx(btn.secondary, 'justify-start')}>
              <ShieldCheck className="h-4 w-4 text-blue-700" /> Surety bond / BG help
            </button>
            <Link href={`/tenders/vendors?for=${tender.id}`} className={cx(btn.secondary, 'justify-start')}>
              <Search className="h-4 w-4 text-blue-700" /> Find subcontractors in the network
            </Link>
          </>
        )}
        <button type="button" onClick={calendar} className={cx(btn.secondary, 'justify-start')}>
          <CalendarPlus className="h-4 w-4 text-slate-600" /> Add dates to calendar
        </button>
        <button type="button" onClick={() => window.open(waShareUrl(shareText(tender)), '_blank', 'noopener')} className={cx(btn.secondary, 'justify-start')}>
          <MessageCircle className="h-4 w-4 text-emerald-600" /> Share on WhatsApp
        </button>
        {tm.signedIn && (
          <button type="button" onClick={() => open('data_correction')} className={cx(btn.ghost, 'justify-start text-slate-500')}>
            <Flag className="h-4 w-4" /> Report an error
          </button>
        )}
      </div>
      {dialog && <RequestDialog tender={tender} kind={dialog} open onClose={() => setDialog(null)} />}
    </div>
  );
}
