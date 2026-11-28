'use client';

import { useRouter } from 'next/navigation';
import { BellRing, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { SavedSearch } from '../../_lib/types';
import { formatDateTime } from '../../_lib/format';
import { Card, Empty, Pill, btn, cx, inputCls } from '../../_components/bits';
import { useOp, useTm } from '../../_components/tm-provider';

type Row = SavedSearch & { total: number; newCount: number };

export default function AlertsPage() {
  const tm = useTm();
  const router = useRouter();
  const { data, loading, setData } = useOp<{ items: Row[] }>('savedSearches', {});

  async function open(s: Row) {
    await tm.call('touchSearch', { id: s.id }).catch(() => undefined);
    router.push(`/tenders/all${s.query ? `?${s.query}` : ''}`);
  }
  async function update(s: Row, patch: Partial<SavedSearch>) {
    try {
      const { item } = await tm.call<{ item: SavedSearch }>('saveSearch', { id: s.id, name: s.name, query: s.query, frequency: s.frequency, ...patch });
      setData((d) => d && { items: d.items.map((x) => (x.id === s.id ? { ...x, ...item } : x)) });
    } catch (e: any) {
      toast.error(e.message);
    }
  }
  async function remove(s: Row) {
    if (!window.confirm(`Delete “${s.name}”?`)) return;
    await tm.call('deleteSearch', { id: s.id });
    setData((d) => d && { items: d.items.filter((x) => x.id !== s.id) });
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_300px]">
      <Card title={<h2 className="flex items-center gap-2 font-semibold"><BellRing className="h-4 w-4" /> Saved searches</h2>}>
        {loading && !data ? (
          <p className="text-sm text-slate-500">Loading…</p>
        ) : data?.items.length ? (
          <ul className="-m-5 divide-y divide-slate-100">
            {data.items.map((s) => (
              <li key={s.id} className="flex flex-col gap-3 px-5 py-4 md:flex-row md:items-center">
                <div className="min-w-0 flex-1">
                  <button type="button" onClick={() => open(s)} className="font-semibold text-slate-900 hover:text-blue-700">{s.name}</button>
                  <p className="truncate font-mono text-xs text-slate-400">{s.query || 'all open tenders'}</p>
                  <p className="mt-1 text-xs text-slate-500">{s.total} open match{s.total === 1 ? '' : 'es'} · last opened {formatDateTime(s.last_opened_at)}</p>
                </div>
                <div className="flex items-center gap-2">
                  {s.newCount > 0 && <Pill tone="blue">{s.newCount} new</Pill>}
                  <select value={s.frequency} onChange={(e) => update(s, { frequency: e.target.value as any })} className={cx(inputCls, 'w-auto py-1 text-xs')} aria-label="Alert frequency">
                    <option value="daily">Daily digest</option>
                    <option value="instant">Instant</option>
                    <option value="off">Off</option>
                  </select>
                  <button type="button" onClick={() => open(s)} className={btn.secondary}>Open</button>
                  <button type="button" onClick={() => remove(s)} className={btn.ghost} aria-label="Delete"><Trash2 className="h-4 w-4" /></button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>Save any search on the Find tenders page to track new matches here.</Empty>
        )}
      </Card>
      <Card title="Delivery">
        <p className="text-sm text-slate-600">
          New results show here and in your dashboard. Automated WhatsApp and email digests are coming next; your frequency choice is stored so they start without setup.
        </p>
        <p className="mt-3 text-sm text-slate-600">
          WhatsApp opt-in: <strong>{tm.capability?.whatsapp_opt_in || tm.profile?.whatsapp_opt_in ? 'On' : 'Off'}</strong> — change it in your profile.
        </p>
      </Card>
    </div>
  );
}
