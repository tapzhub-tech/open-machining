'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { AdminConsole } from '../_components/admin-console';
import { Field, btn, inputCls } from '../_components/bits';
import { liveConfigured, useTm } from '../_components/tm-provider';

export default function TendersAdminPage() {
  const tm = useTm();
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);

  async function login() {
    setBusy(true);
    try {
      // `me` needs no database tables, so the password can be checked before migrations run.
      const res = await fetch('/tenders/api/rpc/me', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${pw.trim()}` }, body: '{}' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? 'Could not check the password');
      if (!json.admin) throw new Error('Wrong admin password');
      if (tm.demoRole) tm.exitDemo();
      tm.setAdminToken(pw.trim());
      setPw('');
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-5 flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Matchmaking console</h1>
          <p className="text-sm text-slate-600">Ingest, moderate, match and broker — Open Machining staff only.</p>
        </div>
        {tm.adminToken && <button type="button" onClick={() => tm.setAdminToken(null)} className={btn.secondary}>Lock</button>}
      </div>
      {!tm.ready ? (
        <p className="text-slate-500">Loading…</p>
      ) : tm.isAdmin ? (
        <>
          {tm.mode === 'demo' && <p className="mb-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">You are viewing the demo console with sample data.{liveConfigured && ' To work on the live database (e.g. download a backup), choose Visitor in the demo bar and unlock with the admin password.'}</p>}
          <AdminConsole />
        </>
      ) : tm.mode === 'demo' && !liveConfigured ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          Switch to the <button type="button" onClick={() => tm.startDemo('admin')} className="font-semibold text-blue-700 underline">Open Machining admin</button> persona to explore the console with sample data.
        </div>
      ) : (
        <div className="max-w-sm rounded-xl border border-slate-200 bg-white p-6">
          <Field label="Admin password" hint="The same ADMIN_PASSWORD used for /admin.">
            <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && login()} className={inputCls} />
          </Field>
          <button type="button" onClick={login} disabled={busy || !pw} className={`${btn.primary} mt-3 w-full`}>Unlock</button>
          <p className="mt-3 text-xs text-slate-500">
            Or <button type="button" onClick={() => tm.startDemo('admin')} className="font-medium text-blue-700 underline">explore the demo console</button> with sample data.
          </p>
        </div>
      )}
    </main>
  );
}
