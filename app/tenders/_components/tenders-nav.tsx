'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bell, ChevronDown, FlaskConical, LogOut, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Role } from '../_lib/types';
import { ROLE_LABELS } from '../_lib/taxonomy';
import { cx } from './bits';
import { useTm } from './tm-provider';
import { DASHBOARD_LINKS, MAIN_LINKS, inDashboardArea, isActive } from './menus';

const PERSONAS: Role[] = ['govt_buyer', 'private_buyer', 'manufacturer', 'contractor', 'admin'];

const topItem = (on: boolean) =>
  cx('inline-flex items-center gap-1 whitespace-nowrap border-b-2 px-3 py-3 text-sm font-medium', on ? 'border-blue-700 text-blue-700' : 'border-transparent text-slate-600 hover:text-slate-900');

export function TendersNav() {
  const path = usePathname();
  const tm = useTm();
  const [unread, setUnread] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!tm.ready || !tm.signedIn || !tm.profile) { setUnread(0); return; }
    let alive = true;
    const load = () => tm.call<{ unread: number }>('notifications', { limit: 50 }).then((r) => alive && setUnread(r.unread)).catch(() => undefined);
    load();
    const t = setInterval(load, 120_000);
    return () => { alive = false; clearInterval(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tm.ready, tm.signedIn, tm.profile?.id, tm.mode, tm.demoRole, path]);

  useEffect(() => setMenuOpen(false), [path]);
  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [menuOpen]);

  const signedIn = tm.ready && tm.signedIn && !!tm.role;
  const dashLinks = signedIn && tm.role ? DASHBOARD_LINKS[tm.role] : [];
  const inDash = signedIn && inDashboardArea(path, tm.role);

  return (
    <div className="sticky top-14 z-40 md:top-16">
      {tm.mode === 'demo' && tm.ready && (
        <div className="border-b border-amber-300 bg-amber-100 text-amber-950">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-1.5 text-xs sm:px-6 lg:px-8">
            <span className="inline-flex items-center gap-1 font-semibold">
              <FlaskConical className="h-3.5 w-3.5" /> Demo mode — sample data, saved only in this browser
            </span>
            <span className="hidden sm:inline text-amber-800">View as:</span>
            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                onClick={tm.exitDemo}
                className={cx('rounded-full px-2.5 py-0.5 font-medium', !tm.demoRole ? 'bg-amber-900 text-white' : 'bg-white/70 hover:bg-white')}
              >
                Visitor (not signed in)
              </button>
              {PERSONAS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => tm.startDemo(r)}
                  className={cx('rounded-full px-2.5 py-0.5 font-medium', tm.demoRole === r ? 'bg-amber-900 text-white' : 'bg-white/70 hover:bg-white')}
                >
                  {ROLE_LABELS[r]}
                </button>
              ))}
            </div>
            <span className="ml-auto flex gap-2">
              <button type="button" onClick={tm.resetDemo} className="inline-flex items-center gap-1 underline">
                <RotateCcw className="h-3 w-3" /> Reset
              </button>
            </span>
          </div>
        </div>
      )}
      <nav className="border-b border-slate-200 bg-white/95 backdrop-blur" aria-label="Tenders">
        <div className="mx-auto flex max-w-7xl items-center gap-1 px-4 sm:px-6 lg:px-8">
          <Link href={signedIn ? '/tenders/dashboard' : '/tenders'} className="mr-3 whitespace-nowrap py-3 text-sm font-bold tracking-tight text-slate-900">
            Tenders<span className="text-blue-700">.</span>
          </Link>
          <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto md:overflow-visible">
            {signedIn ? (
              <div ref={menuRef} className="relative">
                <span className="flex items-center">
                  <Link href="/tenders/dashboard" className={topItem(inDash)}>Dashboard</Link>
                  <button
                    type="button"
                    onClick={() => setMenuOpen((o) => !o)}
                    aria-expanded={menuOpen}
                    aria-label="Dashboard menu"
                    className="-ml-2 p-1.5 text-slate-500 hover:text-slate-900"
                  >
                    <ChevronDown className={cx('h-4 w-4 transition', menuOpen && 'rotate-180')} />
                  </button>
                </span>
                {menuOpen && (
                  <div className="absolute left-0 top-full z-50 mt-px w-56 rounded-b-lg border border-slate-200 bg-white py-1 shadow-lg">
                    {dashLinks.map((l) => (
                      <Link key={l.href} href={l.href} className={cx('block px-4 py-2 text-sm', isActive(path, l) ? 'bg-blue-50 font-medium text-blue-700' : 'text-slate-700 hover:bg-slate-50')}>
                        {l.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <Link href="/tenders" className={topItem(path === '/tenders')}>Home</Link>
            )}
            {MAIN_LINKS.map((l) => (
              <Link key={l.href} href={l.href} className={topItem(isActive(path, l))}>
                {l.label}
              </Link>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-2 pl-4">
            {signedIn ? (
              <>
                {tm.profile && (
                  <Link href="/tenders/dashboard/notifications" className="relative p-1.5 text-slate-600 hover:text-slate-900" aria-label={`Notifications${unread ? ` (${unread} unread)` : ''}`}>
                    <Bell className="h-5 w-5" />
                    {unread > 0 && <span className="absolute -right-0.5 -top-0.5 rounded-full bg-red-600 px-1.5 text-[10px] font-bold text-white">{unread > 9 ? '9+' : unread}</span>}
                  </Link>
                )}
                {tm.role && <span className="hidden whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 lg:inline">{ROLE_LABELS[tm.role]}</span>}
                <button type="button" onClick={tm.signOut} className="p-1.5 text-slate-500 hover:text-slate-900" title="Sign out" aria-label="Sign out">
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            ) : (
              <>
                <Link href="/tenders/signin" className="hidden whitespace-nowrap px-2 py-1.5 text-sm font-medium text-slate-700 hover:text-slate-900 sm:inline">Sign in</Link>
                <Link href="/tenders/signin?register=1" className="whitespace-nowrap rounded-md bg-blue-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-blue-800">
                  Register free
                </Link>
              </>
            )}
          </div>
        </div>
      </nav>
      {inDash && dashLinks.length > 1 && (
        <nav className="border-b border-slate-200 bg-slate-50" aria-label="Dashboard">
          <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 sm:px-6 lg:px-8">
            {dashLinks.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className={cx('whitespace-nowrap border-b-2 px-3 py-2 text-xs font-medium sm:text-sm', isActive(path, l) ? 'border-blue-700 text-blue-700' : 'border-transparent text-slate-600 hover:text-slate-900')}
              >
                {l.label}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}
