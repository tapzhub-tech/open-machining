'use client';

import Link from 'next/link';
import { Bell, BellRing, CalendarClock, FileWarning, Inbox, MessageSquare, ShieldAlert, Trophy } from 'lucide-react';
import { toast } from 'sonner';
import type { Notification } from '../../_lib/types';
import { formatDateTime } from '../../_lib/format';
import { Card, Empty, btn, cx } from '../../_components/bits';
import { useOp, useTm } from '../../_components/tm-provider';

const ICONS: Record<string, any> = {
  saved_search: BellRing, deadline: CalendarClock, corrigendum: FileWarning, guarantee_expiry: ShieldAlert, vault_expiry: ShieldAlert,
  invite: Inbox, award: Trophy, clarification: MessageSquare, request_update: Bell,
};

export default function NotificationsPage() {
  const tm = useTm();
  const { data, loading, reload, setData } = useOp<{ items: Notification[]; unread: number }>('notifications', { limit: 100 });

  async function markAll() {
    await tm.call('markNotifications', { all: true });
    setData((d) => d && { unread: 0, items: d.items.map((n) => ({ ...n, read_at: n.read_at ?? new Date().toISOString() })) });
  }
  async function open(n: Notification) {
    if (!n.read_at) await tm.call('markNotifications', { ids: [n.id] }).catch(() => undefined);
  }
  async function check() {
    try {
      const r = await tm.call<{ created: number }>('runMyAlerts', {});
      toast.success(r.created ? `${r.created} new alert${r.created > 1 ? 's' : ''}` : 'No new alerts right now');
      reload();
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_300px]">
      <Card
        title={`Notifications${data?.unread ? ` · ${data.unread} unread` : ''}`}
        action={<div className="flex gap-2"><button type="button" onClick={check} className={btn.ghost}>Check now</button>{!!data?.unread && <button type="button" onClick={markAll} className={btn.ghost}>Mark all read</button>}</div>}
      >
        {loading && !data ? (
          <p className="text-sm text-slate-500">Loading…</p>
        ) : data?.items.length ? (
          <ul className="-m-5 divide-y divide-slate-100">
            {data.items.map((n) => {
              const Icon = ICONS[n.kind] ?? Bell;
              const body = (
                <div className={cx('flex gap-3 px-5 py-3', !n.read_at && 'bg-blue-50/50')}>
                  <Icon className={cx('mt-0.5 h-5 w-5 flex-shrink-0', n.read_at ? 'text-slate-400' : 'text-blue-700')} />
                  <div className="min-w-0 flex-1">
                    <p className={cx('text-sm', n.read_at ? 'text-slate-700' : 'font-semibold text-slate-900')}>{n.title}</p>
                    {n.body && <p className="mt-0.5 whitespace-pre-line text-xs text-slate-500">{n.body}</p>}
                    <p className="mt-1 text-xs text-slate-400">{formatDateTime(n.created_at)}{n.emailed_at ? ' · emailed' : ''}</p>
                  </div>
                </div>
              );
              return <li key={n.id}>{n.link ? <Link href={n.link} onClick={() => open(n)} className="block hover:bg-slate-50">{body}</Link> : body}</li>;
            })}
          </ul>
        ) : (
          <Empty>No notifications yet. Save a search or add tenders to your pipeline to get alerts.</Empty>
        )}
      </Card>
      <Card title="What you get alerted about">
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
          <li>New tenders for each saved search (daily or instant)</li>
          <li>Bid end in 3 days and 24 hours, pre-bid meetings</li>
          <li>Corrigenda on tenders in your pipeline</li>
          <li>Invites, clarifications and award decisions on RFQs</li>
          <li>EMD / bank guarantee and certificate expiry (30 and 7 days)</li>
          <li>Status changes on your bid-help and teaming requests</li>
        </ul>
        <p className="mt-3 text-xs text-slate-500">Alerts are also emailed once a day to {tm.email ?? 'your email'}. Set frequency per search in <Link href="/tenders/dashboard/alerts" className="underline">Saved searches</Link>.</p>
      </Card>
    </div>
  );
}
