'use client';

// Session + demo-mode context for /tenders.
// - Live: Supabase Auth session; operations go to /tenders/api/rpc/<op> with the access token.
// - Demo: the same service operations run in the browser against sample data
//   (saved in localStorage), so every persona's screens work without a backend.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import type { Capability, Principal, Profile, Role } from '../_lib/types';
import { MemoryRepo, type MemoryData } from '../_lib/repo';
import { DEMO_USERS, makeSampleDb } from '../_lib/sample-data';
import { HttpError, runOp } from '../_lib/ops';

const DEMO_KEY = 'om_tm_demo_role';
const DEMO_DB_KEY = 'om_tm_demo_db_v1';
const ADMIN_KEY = 'om_tm_admin_token';

export const liveConfigured = !!(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
// User accounts (sign-up / sign-in) for /tenders. Off unless NEXT_PUBLIC_TENDERS_ACCOUNTS=on.
// While off, everyone explores the dashboards in demo mode; only the admin password unlocks live admin.
export const accountsEnabled = liveConfigured && process.env.NEXT_PUBLIC_TENDERS_ACCOUNTS === 'on';

type DemoRole = Role;

interface TmState {
  ready: boolean;
  mode: 'live' | 'demo';
  demoRole: DemoRole | null;
  liveAvailable: boolean;
  email: string | null;
  signedIn: boolean;
  profile: Profile | null;
  capability: Capability | null;
  role: Role | null;
  isAdmin: boolean;
  call: <T = any>(op: string, input?: unknown) => Promise<T>;
  refresh: () => Promise<void>;
  startDemo: (role: DemoRole) => void;
  exitDemo: () => void;
  resetDemo: () => void;
  signOut: () => Promise<void>;
  setAdminToken: (token: string | null) => void;
  adminToken: string | null;
  accessToken: () => Promise<string | null>;
}

const Ctx = createContext<TmState | null>(null);

export function useTm() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useTm must be used inside <TmProvider>');
  return v;
}

function readLocal(key: string) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writeLocal(key: string, value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    /* storage disabled */
  }
}

export function TmProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [demoRole, setDemoRole] = useState<DemoRole | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [capability, setCapability] = useState<Capability | null>(null);
  const [adminToken, setAdminTokenState] = useState<string | null>(null);
  const [liveAdmin, setLiveAdmin] = useState(false);
  const repoRef = useRef<MemoryRepo | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const mode: 'live' | 'demo' = !demoRole && ((liveConfigured && !!adminToken) || accountsEnabled) ? 'live' : 'demo';

  const demoRepo = useCallback(() => {
    if (!repoRef.current) {
      let data: MemoryData | null = null;
      const raw = readLocal(DEMO_DB_KEY);
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          // Refresh sample data daily so relative dates stay meaningful.
          if (parsed?.savedAt && Date.now() - parsed.savedAt < 86_400_000) data = parsed.data;
        } catch {
          /* ignore */
        }
      }
      repoRef.current = new MemoryRepo(data ?? makeSampleDb(), (d) => {
        if (saveTimer.current) clearTimeout(saveTimer.current);
        saveTimer.current = setTimeout(() => writeLocal(DEMO_DB_KEY, JSON.stringify({ savedAt: Date.now(), data: d })), 300);
      });
    }
    return repoRef.current;
  }, []);

  const demoPrincipal = useCallback(
    async (role: DemoRole): Promise<Principal> => {
      if (role === 'admin') return { kind: 'admin', userId: null, label: 'admin (demo)' };
      const id = DEMO_USERS[role as keyof typeof DEMO_USERS];
      const p = await demoRepo().get<Profile>('profiles', id);
      return { kind: 'user', userId: id, email: p?.email ?? 'demo@example.in', profile: p };
    },
    [demoRepo]
  );

  const accessToken = useCallback(async () => {
    if (!accountsEnabled) return null;
    const { supabase } = await import('@/lib/supabase');
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  }, []);

  const call = useCallback(
    async <T,>(op: string, input: unknown = {}): Promise<T> => {
      if (mode === 'demo') {
        try {
          const principal: Principal = demoRole ? await demoPrincipal(demoRole) : { kind: 'anon' };
          return (await runOp({ repo: demoRepo(), principal, now: Date.now(), demo: true }, op, input)) as T;
        } catch (e: any) {
          throw new Error(e instanceof HttpError ? e.message : e?.message ?? 'Something went wrong');
        }
      }
      const token = adminToken ?? (await accessToken());
      const res = await fetch(`/tenders/api/rpc/${op}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(input ?? {}),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || `Request failed (${res.status})`);
      return json as T;
    },
    [mode, demoRole, demoRepo, demoPrincipal, adminToken, accessToken]
  );

  const refresh = useCallback(async () => {
    try {
      if (mode === 'demo') {
        const role = demoRole ?? 'manufacturer';
        const p = await demoPrincipal(role);
        setEmail(p.kind === 'user' ? p.email : 'admin@demo');
        setProfile(p.kind === 'user' ? p.profile : null);
        setCapability(p.kind === 'user' ? (await demoRepo().list<Capability>('capabilities', { eq: { owner_id: p.userId } }))[0] ?? null : null);
        setLiveAdmin(false);
        return;
      }
      const token = await accessToken();
      if (!token && !adminToken) {
        setEmail(null);
        setProfile(null);
        setCapability(null);
        setLiveAdmin(false);
        return;
      }
      const me = await call<{ profile: Profile | null; capability: Capability | null; email?: string; admin?: boolean }>('me');
      setLiveAdmin(!!me.admin);
      setProfile(me.profile);
      setCapability(me.capability);
      if (me.email) setEmail(me.email);
    } catch (e: any) {
      console.warn('[tenders] refresh failed', e);
    }
  }, [mode, demoRole, demoPrincipal, demoRepo, accessToken, adminToken, call]);

  // Initial state
  useEffect(() => {
    const stored = readLocal(DEMO_KEY) as DemoRole | null;
    const fromQuery = new URLSearchParams(window.location.search).get('demo') as DemoRole | null;
    const roles: DemoRole[] = ['govt_buyer', 'private_buyer', 'manufacturer', 'contractor', 'admin'];
    const r = fromQuery && roles.includes(fromQuery) ? fromQuery : stored && roles.includes(stored) ? stored : null;
    if (r) {
      setDemoRole(r);
      writeLocal(DEMO_KEY, r);
    }
    try {
      setAdminTokenState(window.sessionStorage.getItem(ADMIN_KEY));
    } catch {
      /* ignore */
    }
    setReady(true);
  }, []);

  // Supabase session tracking
  useEffect(() => {
    if (!accountsEnabled) return;
    let unsub: (() => void) | undefined;
    (async () => {
      const { supabase } = await import('@/lib/supabase');
      const { data } = await supabase.auth.getSession();
      setEmail(data.session?.user.email ?? null);
      const sub = supabase.auth.onAuthStateChange((_e, session) => {
        setEmail(session?.user.email ?? null);
      });
      unsub = () => sub.data.subscription.unsubscribe();
    })();
    return () => unsub?.();
  }, []);

  useEffect(() => {
    if (ready) refresh();
  }, [ready, mode, demoRole, email, adminToken, refresh]);

  const startDemo = useCallback((role: DemoRole) => {
    writeLocal(DEMO_KEY, role);
    setDemoRole(role);
    toast.success(`Demo mode: viewing as ${role.replace('_', ' ')}`, { description: 'Sample data — changes stay in this browser.' });
  }, []);

  const exitDemo = useCallback(() => {
    writeLocal(DEMO_KEY, null);
    setDemoRole(null);
  }, []);

  const resetDemo = useCallback(() => {
    writeLocal(DEMO_DB_KEY, null);
    repoRef.current = null;
    refresh();
    toast.success('Demo data reset');
  }, [refresh]);

  const signOut = useCallback(async () => {
    if (mode === 'demo') {
      exitDemo();
      return;
    }
    try {
      window.sessionStorage.removeItem(ADMIN_KEY);
    } catch {
      /* ignore */
    }
    setAdminTokenState(null);
    setLiveAdmin(false);
    if (accountsEnabled) {
      const { supabase } = await import('@/lib/supabase');
      await supabase.auth.signOut();
    }
    setProfile(null);
    setCapability(null);
    setEmail(null);
  }, [mode, exitDemo]);

  const setAdminToken = useCallback((token: string | null) => {
    try {
      if (token) window.sessionStorage.setItem(ADMIN_KEY, token);
      else window.sessionStorage.removeItem(ADMIN_KEY);
    } catch {
      /* ignore */
    }
    setAdminTokenState(token);
  }, []);

  const role: Role | null = mode === 'demo' ? demoRole : liveAdmin ? 'admin' : profile?.role ?? null;

  const value = useMemo<TmState>(
    () => ({
      ready,
      mode,
      demoRole,
      liveAvailable: accountsEnabled,
      email,
      signedIn: mode === 'demo' ? !!demoRole : !!email || !!adminToken,
      profile,
      capability,
      role,
      isAdmin: role === 'admin',
      call,
      refresh,
      startDemo,
      exitDemo,
      resetDemo,
      signOut,
      setAdminToken,
      adminToken,
      accessToken,
    }),
    [ready, mode, demoRole, email, profile, capability, role, call, refresh, startDemo, exitDemo, resetDemo, signOut, setAdminToken, adminToken, accessToken]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Small hook: run an op on mount / when deps change. */
export function useOp<T>(op: string, input: unknown, deps: unknown[] = [], enabled = true) {
  const { call, ready } = useTm();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [nonce, setNonce] = useState(0);
  const key = JSON.stringify(input);
  useEffect(() => {
    if (!ready || !enabled) return;
    let alive = true;
    setLoading(true);
    call<T>(op, input)
      .then((d) => alive && (setData(d), setError(null)))
      .catch((e) => alive && setError(e.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, enabled, op, key, call, nonce, ...deps]);
  return { data, error, loading, reload: () => setNonce((n) => n + 1), setData };
}
