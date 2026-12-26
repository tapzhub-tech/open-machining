'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { CheckCircle2, Download, MessageCircle, PlayCircle, Plug, RefreshCw, Upload, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import type { CrawlRun, Interest, Profile, Tender } from '../_lib/types';
import type { MatchResult } from '../_lib/match';
import type { PublicVendor } from '../_lib/service';
import { formatDateTime, formatINR, waShareUrl, downloadText } from '../_lib/format';
import { INTEREST_KINDS, PORTALS, ROLE_LABELS, labelOf } from '../_lib/taxonomy';
import { IMPORT_TEMPLATE_COLUMNS, parseImport } from '../_lib/import-parse';
import { SOURCES } from '../_lib/sources';
import { Card, Countdown, Empty, Field, FitBadge, MatchExplainer, Pill, SourceChip, Stat, btn, cx, inputCls } from './bits';
import { useOp, useTm } from './tm-provider';
import { OrdersTab } from './admin-orders';

type Overview = {
  health: { open: number; closing7: number; pendingTenders: number; pendingBuyers: number; newRequests: number; outreachWeek: number; profiles: number; bySource: Record<string, number> };
  pendingTenders: Tender[];
  pendingBuyers: Profile[];
  runs: CrawlRun[];
};

const TABS = ['Overview', 'Orders', 'Moderation', 'Matching', 'Requests', 'Import', 'Results', 'Network profiles', 'API keys', 'Database backup'] as const;

export function AdminConsole() {
  const tm = useTm();
  const [tab, setTab] = useState<(typeof TABS)[number]>('Overview');
  const ov = useOp<Overview>('adminOverview', {});

  if (ov.error) {
    const missing = /tm_|migration|schema cache|does not exist/i.test(ov.error);
    return (
      <div className="space-y-5">
        <p className="rounded-md bg-amber-50 p-4 text-sm text-amber-900">
          {missing
            ? 'The tenders database tables are not set up yet (run Supabase migrations 006 → 010). The rest of the console works after that. You can already download a backup of the current website tables below.'
            : ov.error}
        </p>
        <BackupTab />
      </div>
    );
  }
  const h = ov.data?.health;

  return (
    <div className="space-y-5">
      {h && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
          <Stat label="Open tenders" value={h.open.toLocaleString('en-IN')} />
          <Stat label="Closing ≤ 7 days" value={h.closing7} />
          <Stat label="Pending review" value={h.pendingTenders + h.pendingBuyers} hint={`${h.pendingTenders} tenders · ${h.pendingBuyers} buyers`} />
          <Stat label="New requests" value={h.newRequests} />
          <Stat label="Outreach this week" value={h.outreachWeek} />
          <Stat label="Capability profiles" value={h.profiles} />
        </div>
      )}
      <div className="flex gap-1 overflow-x-auto border-b border-slate-200">
        {TABS.map((t) => (
          <button key={t} type="button" onClick={() => setTab(t)} className={cx('whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium', tab === t ? 'border-blue-700 text-blue-700' : 'border-transparent text-slate-600 hover:text-slate-900')}>
            {t}
          </button>
        ))}
      </div>
      {tab === 'Overview' && <OverviewTab ov={ov.data} reload={ov.reload} />}
      {tab === 'Orders' && <OrdersTab />}
      {tab === 'Moderation' && <ModerationTab ov={ov.data} reload={ov.reload} />}
      {tab === 'Matching' && <MatchingTab />}
      {tab === 'Requests' && <RequestsTab />}
      {tab === 'Import' && <ImportTab onDone={ov.reload} />}
      {tab === 'Network profiles' && <NetworkTab />}
      {tab === 'Results' && <ResultsTab />}
      {tab === 'API keys' && <ApiKeysTab />}
      {tab === 'Database backup' && <BackupTab />}
      {tm.mode === 'demo' && <p className="text-xs text-slate-500">Demo: the crawler and file storage need the live backend; everything else works on sample data.</p>}
    </div>
  );
}

function BackupTab() {
  const tm = useTm();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  async function download() {
    if (tm.mode === 'demo') {
      toast.info('This is the demo console. Choose Visitor in the demo bar, then unlock /tenders/admin with the admin password to download the live backup.');
      return;
    }
    setBusy(true);
    setDone(null);
    try {
      const token = tm.adminToken ?? (await tm.accessToken());
      const res = await fetch('/tenders/api/admin/backup', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error ?? `Backup failed (${res.status})`);
      }
      const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? 'openmachining-backup.zip';
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setDone(`${name} — ${res.headers.get('x-backup-tables') ?? '?'} tables`);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Download database backup">
      <p className="text-sm text-slate-600">
        Downloads a .zip of every table of the <strong>current website</strong> (vendors, machines, tenders, RFQs, lookups and so on). The new <code>tm_*</code> tables of this tenders
        module are not included. It only reads data, nothing is changed. Each table comes as JSON (exact copy, for restoring) and CSV (for Excel). A README lists the row count per table.
      </p>
      <p className="mt-2 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">Contains personal data (Aadhaar, PAN, phone numbers). Keep the file private. Uploaded files in Storage are not included.</p>
      <button type="button" onClick={download} disabled={busy} className={cx(btn.primary, 'mt-4')}>
        <Download className="h-4 w-4" /> {busy ? 'Preparing backup…' : 'Download database backup'}
      </button>
      {done && <p className="mt-3 text-sm text-emerald-700">Downloaded {done}. Open README.txt inside to check the row counts.</p>}
    </Card>
  );
}

function OverviewTab({ ov, reload }: { ov: Overview | null; reload: () => void }) {
  const tm = useTm();
  const [busy, setBusy] = useState<string | null>(null);
  const [last, setLast] = useState<any>(null);

  async function runAlerts() {
    try {
      const r = await tm.call<{ created: number; emailed: number }>('runAlertsAll', {});
      toast.success(`Alerts: ${r.created} created, ${r.emailed} email digests sent`);
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  async function crawl(action: 'run' | 'probe') {
    if (tm.mode === 'demo') {
      toast.info('The GeM crawler runs on the live backend from an Indian server region.');
      return;
    }
    setBusy(action);
    try {
      const token = tm.adminToken ?? (await tm.accessToken());
      const res = await fetch('/tenders/api/crawl/gem', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ action }) });
      const json = await res.json();
      setLast(json);
      if (!res.ok || json.ok === false) toast.error(json.error ?? json.message ?? 'GeM request failed', { description: json.region ? `Server region: ${json.region}` : undefined });
      else toast.success(action === 'probe' ? `GeM reachable from ${json.region} — ${json.numFound} bids for ${json.ministry}` : `Crawl done: ${json.fetched} read, ${json.inserted} new, ${json.updated} updated`);
      reload();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Card title="GeM crawler" action={<Link href="/tenders/sources" className="text-sm text-blue-700">All sources →</Link>}>
        {(() => {
          const lastOk = ov?.runs.find((r) => r.ok);
          const stale = !lastOk || Date.now() - new Date(lastOk.started_at).getTime() > 36 * 3_600_000;
          return stale ? <p className="mb-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">No successful GeM crawl in the last 36 hours{lastOk ? ` (last ${formatDateTime(lastOk.started_at)})` : ''}. Check the function region (bom1) and the cron schedule.</p> : null;
        })()}
        <p className="text-sm text-slate-600">
          Reads GeM&apos;s public bid search ministry by ministry and resumes where the last run stopped. Runs daily via cron (needs <code>CRON_SECRET</code>) and on demand here.
          GeM only answers Indian IP addresses — the route is pinned to Vercel region <code>bom1</code>.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => crawl('probe')} disabled={!!busy} className={btn.secondary}><Plug className="h-4 w-4" /> {busy === 'probe' ? 'Testing…' : 'Test GeM connection'}</button>
          <button type="button" onClick={() => crawl('run')} disabled={!!busy} className={btn.primary}><PlayCircle className="h-4 w-4" /> {busy === 'run' ? 'Crawling (up to 60 s)…' : 'Run crawl now'}</button>
          <button type="button" onClick={runAlerts} className={btn.secondary}>Run alerts now</button>
        </div>
        {last && <pre className="mt-3 max-h-48 overflow-auto rounded bg-slate-900 p-3 text-xs text-slate-100">{JSON.stringify(last, null, 2)}</pre>}
        <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-slate-500">Recent runs</h3>
        {ov?.runs.length ? (
          <ul className="mt-2 space-y-1.5 text-sm">
            {ov.runs.map((r) => (
              <li key={r.id} className="flex items-start gap-2">
                {r.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-600" /> : r.ok === false ? <XCircle className="mt-0.5 h-4 w-4 text-red-600" /> : <RefreshCw className="mt-0.5 h-4 w-4 text-slate-400" />}
                <span>
                  {formatDateTime(r.started_at)} · {r.source.toUpperCase()} · {r.fetched} read · {r.inserted} new · {r.updated} updated · {r.corrigenda} date changes
                  {r.message && <span className="block text-xs text-slate-500">{r.message}</span>}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-slate-500">No runs yet.</p>
        )}
      </Card>
      <Card title="Open tenders by source">
        {ov ? (
          <ul className="space-y-1.5 text-sm">
            {Object.entries(ov.health.bySource).sort((a, b) => b[1] - a[1]).map(([s, n]) => (
              <li key={s} className="flex justify-between"><span>{labelOf(PORTALS, s)}</span><span className="font-semibold tabular-nums">{n.toLocaleString('en-IN')}</span></li>
            ))}
            {!Object.keys(ov.health.bySource).length && <li className="text-slate-500">None yet.</li>}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">Loading…</p>
        )}
        <p className="mt-4 text-xs text-slate-500">
          {SOURCES.filter((s) => s.access === 'import').length} portals are staff-imported (CAPTCHA / robots.txt). Use the Import tab with listings copied from those portals.
        </p>
      </Card>
    </div>
  );
}

function ModerationTab({ ov, reload }: { ov: Overview | null; reload: () => void }) {
  const tm = useTm();
  async function act(op: string, input: any, msg: string) {
    try {
      await tm.call(op, input);
      toast.success(msg);
      reload();
    } catch (e: any) {
      toast.error(e.message);
    }
  }
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Card title="Tenders awaiting review">
        {ov?.pendingTenders.length ? (
          <ul className="space-y-3">
            {ov.pendingTenders.map((t) => (
              <li key={t.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                <Link href={`/tenders/${t.id}`} className="font-medium text-slate-900 hover:text-blue-700">{t.title}</Link>
                <p className="text-xs text-slate-500">{t.buyer} · {t.posted_by_role ? ROLE_LABELS[t.posted_by_role] : ''} · closes {formatDateTime(t.bid_end_at)}</p>
                <div className="mt-2 flex gap-2">
                  <button type="button" onClick={() => act('moderateTender', { id: t.id, decision: 'approve' }, 'Approved — matches computed')} className={btn.primary}>Approve</button>
                  <button type="button" onClick={() => { const note = window.prompt('Reason shown to the buyer'); if (note) act('moderateTender', { id: t.id, decision: 'reject', note }, 'Rejected'); }} className={btn.danger}>Reject</button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>Nothing to review.</Empty>
        )}
      </Card>
      <Card title="Buyers awaiting verification">
        {ov?.pendingBuyers.length ? (
          <ul className="space-y-3">
            {ov.pendingBuyers.map((p) => (
              <li key={p.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                <p className="font-medium text-slate-900">{p.full_name} · {ROLE_LABELS[p.role]}</p>
                <p className="text-xs text-slate-500">{p.email} · {p.org_name} {p.designation ? `· ${p.designation}` : ''}</p>
                <div className="mt-2 flex gap-2">
                  <button type="button" onClick={() => act('verifyProfile', { id: p.id, decision: 'verify' }, 'Buyer verified')} className={btn.primary}>Verify</button>
                  <button type="button" onClick={() => act('verifyProfile', { id: p.id, decision: 'reject' }, 'Rejected')} className={btn.danger}>Reject</button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>No buyers waiting.</Empty>
        )}
      </Card>
    </div>
  );
}

type MatchItem = { vendor: PublicVendor; match: MatchResult; whatsapp: string | null; notified: { channel: string; at: string }[] };

function MatchingTab() {
  const tm = useTm();
  const [q, setQ] = useState('');
  const list = useOp<{ items: Tender[]; total: number }>('adminTenders', { q, scope: 'open' });
  const [sel, setSel] = useState<Tender | null>(null);
  const [res, setRes] = useState<MatchItem[] | null>(null);
  const [busy, setBusy] = useState(false);

  async function compute(t: Tender) {
    setSel(t);
    setBusy(true);
    try {
      const r = await tm.call<{ items: MatchItem[] }>('computeMatches', { tenderId: t.id });
      setRes(r.items);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }
  function template(t: Tender) {
    const url = `${window.location.origin}/tenders/${t.id}`;
    return `Tender notice from Open Machining\n${t.title}\n${t.buyer}${t.portal_tender_id ? ` · ${t.portal_tender_id}` : ''}\nCloses: ${formatDateTime(t.bid_end_at)}${t.value ? `\nEst. value: ${formatINR(t.value)}` : ''}\nDetails: ${url}${t.bid_mode === 'official_portal' ? '\nBids only on the official portal.' : ''}\nReply STOP to opt out.`;
  }
  async function log(t: Tender, v: PublicVendor, channel: string) {
    try {
      await tm.call('logOutreach', { tenderId: t.id, profileId: v.id, channel, message: 'tender_notice_v1' });
      setRes((r) => r && r.map((x) => (x.vendor.id === v.id ? { ...x, notified: [...x.notified, { channel, at: new Date().toISOString() }] } : x)));
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[380px_1fr]">
      <Card title="Open tenders">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" className={cx(inputCls, 'mb-3')} />
        <ul className="-mx-5 max-h-[60vh] divide-y divide-slate-100 overflow-y-auto">
          {(list.data?.items ?? []).map((t) => (
            <li key={t.id}>
              <button type="button" onClick={() => compute(t)} className={cx('block w-full px-5 py-2.5 text-left text-sm hover:bg-slate-50', sel?.id === t.id && 'bg-blue-50')}>
                <span className="font-medium text-slate-900">{t.title}</span>
                <span className="mt-0.5 flex items-center gap-2 text-xs text-slate-500"><SourceChip t={t} /> <Countdown iso={t.bid_end_at} /></span>
              </button>
            </li>
          ))}
        </ul>
      </Card>
      <Card title={sel ? `Matches — ${sel.title}` : 'Pick a tender to compute matches'}>
        {busy ? (
          <p className="text-sm text-slate-500">Computing…</p>
        ) : res && sel ? (
          res.length ? (
            <ul className="-m-5 divide-y divide-slate-100">
              {res.map(({ vendor: v, match, whatsapp, notified }) => (
                <li key={v.id} className="flex flex-col gap-3 px-5 py-4 md:flex-row md:items-start">
                  <FitBadge m={match} compact />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-900">{v.name} <span className="text-xs font-normal text-slate-500">· {v.public_alias}</span></p>
                    <div className="mt-1"><MatchExplainer m={match} /></div>
                    {notified.length > 0 && <p className="mt-1 text-xs text-emerald-700">Notified: {notified.map((n) => `${n.channel.replace('_', ' ')} ${formatDateTime(n.at)}`).join(' · ')}</p>}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {whatsapp ? (
                      <a href={waShareUrl(template(sel), whatsapp)} target="_blank" rel="noopener noreferrer" onClick={() => log(sel, v, 'whatsapp_link')} className={btn.secondary}>
                        <MessageCircle className="h-4 w-4 text-emerald-600" /> WhatsApp
                      </a>
                    ) : (
                      <span className="text-xs text-slate-400">No WhatsApp opt-in</span>
                    )}
                    <button type="button" onClick={() => log(sel, v, 'phone')} className={btn.ghost}>Mark called</button>
                    <button type="button" onClick={() => log(sel, v, 'email')} className={btn.ghost}>Mark emailed</button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No vendor scores 30 or more for this tender.</Empty>
          )
        ) : (
          <p className="text-sm text-slate-500">Matches are computed against every capability profile, including admin-managed network profiles. Messages use a neutral template with only official facts.</p>
        )}
      </Card>
    </div>
  );
}

type Req = Interest & { tender_title: string | null; requester: { name: string; email: string; role: string; org: string | null; whatsapp: string | null } | null; vendor: string | null };

function RequestsTab() {
  const tm = useTm();
  const [status, setStatus] = useState('');
  const [kind, setKind] = useState('');
  const { data, setData } = useOp<{ items: Req[] }>('adminInterests', { status: status || undefined, kind: kind || undefined });
  async function update(r: Req, patch: Record<string, any>) {
    try {
      await tm.call('updateInterest', { id: r.id, ...patch });
      setData((d) => d && { items: d.items.map((x) => (x.id === r.id ? { ...x, ...patch } : x)) });
      toast.success('Updated');
    } catch (e: any) {
      toast.error(e.message);
    }
  }
  return (
    <Card
      title="Request queue"
      action={
        <div className="flex gap-2">
          <select value={kind} onChange={(e) => setKind(e.target.value)} className={cx(inputCls, 'w-auto py-1 text-xs')}>
            <option value="">All types</option>
            {INTEREST_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={cx(inputCls, 'w-auto py-1 text-xs')}>
            <option value="">All statuses</option>
            {['new', 'in_progress', 'introduced', 'won', 'closed'].map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
          </select>
        </div>
      }
    >
      {data?.items.length ? (
        <ul className="-m-5 divide-y divide-slate-100">
          {data.items.map((r) => (
            <li key={r.id} className="grid grid-cols-1 gap-3 px-5 py-4 md:grid-cols-[1fr_260px]">
              <div className="text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Pill tone="blue">{labelOf(INTEREST_KINDS, r.kind)}</Pill>
                  <span className="text-xs text-slate-500">{formatDateTime(r.created_at)}</span>
                </div>
                {r.tender_title && <Link href={`/tenders/${r.tender_id}`} className="mt-1 block font-medium text-slate-900 hover:text-blue-700">{r.tender_title}</Link>}
                {r.message && <p className="mt-1 text-slate-700">{r.message}</p>}
                <p className="mt-1 text-xs text-slate-500">
                  {r.requester ? `${r.requester.name} (${ROLE_LABELS[r.requester.role] ?? r.requester.role}) · ${r.requester.org ?? ''} · ${r.requester.email}` : 'Unknown requester'}
                  {r.vendor && ` · profile: ${r.vendor}`}
                </p>
                {Object.entries(r.details ?? {}).filter(([, v]) => v && (!Array.isArray(v) || v.length)).length > 0 && (
                  <p className="mt-1 text-xs text-slate-500">
                    {Object.entries(r.details).filter(([, v]) => v && (!Array.isArray(v) || v.length)).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${Array.isArray(v) ? v.join(', ') : String(v)}`).join(' · ')}
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <select value={r.status} onChange={(e) => update(r, { status: e.target.value })} className={inputCls}>
                  {['new', 'in_progress', 'introduced', 'won', 'closed'].map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
                </select>
                <textarea defaultValue={r.admin_notes ?? ''} onBlur={(e) => e.target.value !== (r.admin_notes ?? '') && update(r, { admin_notes: e.target.value })} rows={2} placeholder="Private notes (consent recorded, who was introduced…)" className={cx(inputCls, 'text-xs')} />
                {r.requester?.whatsapp && <a href={waShareUrl(`Hello from Open Machining about your ${labelOf(INTEREST_KINDS, r.kind).toLowerCase()} request.`, r.requester.whatsapp)} target="_blank" rel="noopener noreferrer" className={cx(btn.ghost, 'text-emerald-700')}><MessageCircle className="h-4 w-4" /> WhatsApp requester</a>}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>No requests.</Empty>
      )}
    </Card>
  );
}

function ImportTab({ onDone }: { onDone: () => void }) {
  const tm = useTm();
  const [text, setText] = useState('');
  const [sourceId, setSourceId] = useState('cppp');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<any>(null);
  const source = SOURCES.find((s) => s.id === sourceId)!;
  const parsed = useMemo(
    () => (text.trim() ? parseImport(text, { source_portal: source.portal, source_portal_name: source.name, source_url: source.url, sector: source.group === 'Defence' ? 'Defence' : source.group === 'Railways' ? 'Railways' : source.group === 'PSU' ? 'PSU' : 'Government' }) : null),
    [text, source]
  );
  async function run() {
    if (!parsed?.rows.length) return;
    setBusy(true);
    try {
      const r = await tm.call<{ inserted: number; updated: number; corrigenda: number; errors: { row: number; error: string }[] }>('importTenders', { rows: parsed.rows });
      setResult(r);
      toast.success(`Imported: ${r.inserted} new, ${r.updated} updated, ${r.corrigenda} date changes`);
      onDone();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
      <Card title="Paste a listing or CSV">
        <div className="space-y-3">
          <Field label="Source portal" hint="Fills portal, sector and link for every row unless the paste has its own columns.">
            <select value={sourceId} onChange={(e) => setSourceId(e.target.value)} className={inputCls}>
              {SOURCES.filter((s) => s.access !== 'crawl').map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
          <a href={source.url} target="_blank" rel="noopener noreferrer" className="text-sm text-blue-700 underline">Open {source.name} ↗</a>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={12} placeholder={'Copy the tender table (including the header row) from the portal and paste here,\nor paste a CSV that uses the template columns.'} className={cx(inputCls, 'font-mono text-xs')} />
          {parsed && (
            <div className="rounded-md bg-slate-50 p-3 text-xs text-slate-600">
              <p className="font-semibold text-slate-800">{parsed.rows.length} row(s) ready</p>
              <p>Mapped: {Object.entries(parsed.mapped).filter(([, v]) => !v.startsWith('__skip')).map(([k, v]) => `${k} → ${v.replace('__gepnic_title', 'title + ref + tender ID')}`).join(' · ') || 'nothing'}</p>
              {parsed.warnings.map((w) => <p key={w} className="text-amber-700">{w}</p>)}
              {parsed.rows.slice(0, 3).map((r, i) => <p key={i} className="mt-1 truncate">• {r.portal_tender_id} — {r.title} — closes {r.bid_end_at ? formatDateTime(r.bid_end_at) : '?'}</p>)}
            </div>
          )}
          <button type="button" onClick={run} disabled={busy || !parsed?.rows.length} className={btn.primary}><Upload className="h-4 w-4" /> {busy ? 'Importing…' : `Import ${parsed?.rows.length ?? 0} tender(s)`}</button>
          {result && (
            <div className="text-xs text-slate-600">
              {result.errors.length > 0 && <p className="text-red-700">Errors: {result.errors.map((e: any) => `row ${e.row}: ${e.error}`).join('; ')}</p>}
            </div>
          )}
        </div>
      </Card>
      <Card title="How it works">
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-600">
          <li>Rows are matched on portal + tender ID: new tenders are added, existing ones get dates and values refreshed.</li>
          <li>A changed bid end or value is published as a corrigendum, and vendors who saved the tender see “Changed”.</li>
          <li>GePNIC “Title and Ref.No./Tender ID” cells are split automatically. Dates like “27-Nov-2026 05:00 PM” are read as IST.</li>
          <li>Processes, materials and tags are detected from the title; refine them later.</li>
        </ul>
        <button type="button" onClick={() => downloadText('tender-import-template.csv', IMPORT_TEMPLATE_COLUMNS.join(',') + '\n')} className={cx(btn.secondary, 'mt-4')}>Download CSV template</button>
      </Card>
    </div>
  );
}

function NetworkTab() {
  const tm = useTm();
  const { data, reload } = useOp<{ vendors: { id: string; company_name: string; state: string | null; address: string | null; machines: number | null; profileId: string | null }[]; profiles: { id: string; name: string; alias: string; kind: string; managed: boolean; completeness: number; verification: string; owner: boolean }[] }>('networkVendors', {});
  async function create(vendorId: string) {
    const checked = window.confirm('Have you checked this vendor’s documents? OK = mark “documents checked”, Cancel = self-declared');
    try {
      const r = await tm.call<{ unmapped: string[] }>('createProfileFromVendor', { vendorId, documentsChecked: checked });
      toast.success('Capability profile created', { description: r.unmapped.length ? `Map manually: ${r.unmapped.join(', ')}` : 'Processes derived from registered machines. Kept unlisted until the vendor consents.' });
      reload();
    } catch (e: any) {
      toast.error(e.message);
    }
  }
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Card title="Registered vendors">
        <p className="mb-3 text-xs text-slate-500">Vendor registrations for the tenders network (demo rows for now). Creating a capability profile does not change the registration. New profiles stay out of public search until the vendor consents.</p>
        {data?.vendors.length ? (
          <ul className="-mx-5 divide-y divide-slate-100">
            {data.vendors.map((v) => (
              <li key={v.id} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
                <span><span className="font-medium text-slate-900">{v.company_name}</span><span className="block text-xs text-slate-500">{[v.state, v.machines ? `${v.machines} machines` : null].filter(Boolean).join(' · ')}</span></span>
                {v.profileId ? <Pill tone="green">Profile exists</Pill> : <button type="button" onClick={() => create(v.id)} className={btn.secondary}>Create profile</button>}
              </li>
            ))}
          </ul>
        ) : (
          <Empty>No registered vendors found.</Empty>
        )}
      </Card>
      <Card title="Capability profiles">
        <ul className="-mx-5 max-h-[60vh] divide-y divide-slate-100 overflow-y-auto">
          {(data?.profiles ?? []).map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
              <span>
                <Link href={`/tenders/vendors/${p.id}`} className="font-medium text-slate-900 hover:text-blue-700">{p.name}</Link>
                <span className="block text-xs text-slate-500">{p.alias} · {p.kind} · {p.completeness}% complete</span>
              </span>
              <span className="flex gap-1">
                {p.managed && <Pill>Admin-managed</Pill>}
                {p.owner && <Pill tone="blue">Has login</Pill>}
                <Pill tone={p.verification === 'self_declared' ? 'slate' : 'green'}>{p.verification.replace('_', ' ')}</Pill>
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function ResultsTab() {
  const tm = useTm();
  const [q, setQ] = useState('');
  const list = useOp<{ items: Tender[] }>('adminTenders', { q, scope: 'all' });
  const [sel, setSel] = useState<Tender | null>(null);
  const [rows, setRows] = useState<{ name: string; rank: string; quoted_value: string; outcome: string }[]>([]);
  const [src, setSrc] = useState('');
  function pick(t: Tender) {
    setSel(t);
    setSrc(t.result_source_url ?? '');
    setRows((t.result_bidders ?? []).map((b) => ({ name: b.name, rank: b.rank?.toString() ?? '', quoted_value: b.quoted_value?.toString() ?? '', outcome: b.outcome ?? '' })));
  }
  async function save() {
    if (!sel) return;
    try {
      const { tender } = await tm.call<{ tender: Tender }>('recordResultBidders', {
        tenderId: sel.id, result_source_url: src,
        bidders: rows.map((r) => ({ ...r, rank: r.rank || null, quoted_value: r.quoted_value || null, outcome: r.outcome || null })),
      });
      setSel(tender);
      toast.success('Results saved. Company profiles and analytics update automatically.');
      list.reload();
    } catch (e: any) {
      toast.error(e.message);
    }
  }
  function paste(text: string) {
    // Accept tab-separated rows, or "name, rank, value, outcome" where value may use Indian grouping (1,18,00,000).
    const rowsOut = text.trim().split(/\r?\n/).filter((l) => l.trim()).map((l) => {
      if (l.includes('\t')) {
        const [name, rank, quoted, outcome] = l.split('\t').map((c) => c.trim());
        return { name, rank: rank ?? '', quoted_value: (quoted ?? '').replace(/[^0-9.]/g, ''), outcome: (outcome ?? '').toLowerCase() };
      }
      const m = l.match(/^(.*?),\s*(\d{1,3})?\s*,\s*(?:rs\.?|₹)?\s*([\d,]+(?:\.\d+)?)\s*(?:,\s*([a-z0-9]+))?\s*$/i);
      if (m) return { name: m[1].trim(), rank: m[2] ?? '', quoted_value: m[3].replace(/,/g, ''), outcome: (m[4] ?? '').toLowerCase() };
      return { name: l.trim(), rank: '', quoted_value: '', outcome: '' };
    });
    setRows(rowsOut.filter((r) => r.name));
  }
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[360px_1fr]">
      <Card title="Tenders">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search..." className={cx(inputCls, 'mb-3')} />
        <ul className="-mx-5 max-h-[60vh] divide-y divide-slate-100 overflow-y-auto">
          {(list.data?.items ?? []).map((t) => (
            <li key={t.id}>
              <button type="button" onClick={() => pick(t)} className={cx('block w-full px-5 py-2 text-left text-sm hover:bg-slate-50', sel?.id === t.id && 'bg-blue-50')}>
                <span className="font-medium text-slate-900">{t.title}</span>
                <span className="block text-xs text-slate-500">{t.portal_tender_id} · {(t.result_bidders ?? []).length} bidders recorded</span>
              </button>
            </li>
          ))}
        </ul>
      </Card>
      <Card title={sel ? `Bidders: ${sel.title}` : 'Pick a tender to record its result'}>
        {sel ? (
          <div className="space-y-3">
            <p className="text-xs text-slate-500">Enter the public result (financial bid opening sheet or award of contract). One row per bidder. Paste rows as name, rank, quoted value, outcome to fill quickly.</p>
            <textarea rows={3} onBlur={(e) => e.target.value && paste(e.target.value)} placeholder="Paste: Bidder name, 1, 3680000, won" className={cx(inputCls, 'font-mono text-xs')} />
            {rows.map((r, i) => (
              <div key={i} className="grid grid-cols-12 gap-2">
                <input value={r.name} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} placeholder="Bidder" className={cx(inputCls, 'col-span-5')} />
                <input value={r.rank} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, rank: e.target.value } : x)))} placeholder="Rank" className={cx(inputCls, 'col-span-2')} />
                <input value={r.quoted_value} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, quoted_value: e.target.value } : x)))} placeholder="Quoted Rs" className={cx(inputCls, 'col-span-3')} />
                <select value={r.outcome} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, outcome: e.target.value } : x)))} className={cx(inputCls, 'col-span-2')}>
                  <option value="">-</option>
                  {['won', 'l1', 'qualified', 'disqualified', 'lost'].map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </div>
            ))}
            <button type="button" onClick={() => setRows([...rows, { name: '', rank: '', quoted_value: '', outcome: '' }])} className={btn.ghost}>+ Add bidder</button>
            <Field label="Result notice link"><input value={src} onChange={(e) => setSrc(e.target.value)} placeholder="https://" className={inputCls} /></Field>
            <button type="button" onClick={save} className={btn.primary}>Save result</button>
          </div>
        ) : (
          <p className="text-sm text-slate-500">Bidder-level results power company track records, head-to-head competitors, buyer analytics and past-L1 pricing on every tender.</p>
        )}
      </Card>
    </div>
  );
}

function ApiKeysTab() {
  const tm = useTm();
  const { data, reload } = useOp<{ items: { id: string; name: string; prefix: string; created_at: string; last_used_at?: string | null; revoked_at?: string | null }[] }>('apiKeys', {});
  const [newKey, setNewKey] = useState<string | null>(null);
  async function create() {
    const name = window.prompt('Key name (who is it for?)');
    if (!name) return;
    try {
      const r = await tm.call<{ key: string }>('createApiKey', { name });
      setNewKey(r.key);
      reload();
    } catch (e: any) {
      toast.error(e.message);
    }
  }
  async function revoke(id: string) {
    if (!window.confirm('Revoke this key?')) return;
    await tm.call('revokeApiKey', { id });
    reload();
  }
  return (
    <Card title="Public API keys" action={<button type="button" onClick={create} className={btn.primary}>Create key</button>}>
      {newKey && (
        <div className="mb-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          Copy this key now. It is shown only once: <code className="ml-1 break-all rounded bg-white px-1.5 py-0.5">{newKey}</code>
        </div>
      )}
      {data?.items.length ? (
        <ul className="-m-5 divide-y divide-slate-100">
          {data.items.map((k) => (
            <li key={k.id} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
              <span>
                <span className="font-medium text-slate-900">{k.name}</span>
                <span className="ml-2 font-mono text-xs text-slate-500">{k.prefix}...</span>
                <span className="block text-xs text-slate-500">created {formatDateTime(k.created_at)}{k.last_used_at ? ` · last used ${formatDateTime(k.last_used_at)}` : ''}</span>
              </span>
              {k.revoked_at ? <Pill tone="red">Revoked</Pill> : <button type="button" onClick={() => revoke(k.id)} className={btn.danger}>Revoke</button>}
            </li>
          ))}
        </ul>
      ) : (
        <Empty>No keys yet. Keys give read-only access to public tenders. See <Link href="/tenders/api-docs" className="underline">API docs</Link>.</Empty>
      )}
    </Card>
  );
}
