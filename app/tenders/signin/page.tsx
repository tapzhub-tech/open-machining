'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Building2, Factory, HardHat, Landmark, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import type { Role } from '../_lib/types';
import { ROLE_LABELS } from '../_lib/taxonomy';
import { Field, btn, cx, inputCls } from '../_components/bits';
import { useTm } from '../_components/tm-provider';

const ROLE_CARDS: { role: Role; icon: any; blurb: string }[] = [
  { role: 'manufacturer', icon: Factory, blurb: 'Find tenders your machines can make, with a fit score, pipeline and bid help.' },
  { role: 'contractor', icon: HardHat, blurb: 'Works & services tenders at sites you can reach, eligibility checks, subcontractors.' },
  { role: 'govt_buyer', icon: Landmark, blurb: 'Publicise an official tender to capable vendors; outreach evidence for your file.' },
  { role: 'private_buyer', icon: Building2, blurb: 'Post an RFQ, invite capable vendors, compare sealed quotes and award.' },
];

export default function SignInPage() {
  const tm = useTm();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [usePassword, setUsePassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [ob, setOb] = useState({ role: '' as Role | '', full_name: '', org_name: '', designation: '', phone: '', whatsapp_number: '', whatsapp_opt_in: false, consent: false });

  // /tenders/signin?register=1&role=manufacturer — arriving from a "Register as …" button.
  const [wanted, setWanted] = useState<Role | null>(null);
  const [register, setRegister] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const r = q.get('role') as Role | null;
    setRegister(q.has('register') || !!r);
    if (r && ROLE_CARDS.some((c) => c.role === r)) {
      setWanted(r);
      setOb((o) => ({ ...o, role: r }));
    }
  }, []);

  const needsOnboarding = tm.mode === 'live' && tm.signedIn && !tm.adminToken && !tm.profile && !!tm.email;

  useEffect(() => {
    if (tm.mode === 'live' && tm.profile) router.replace('/tenders/dashboard');
  }, [tm.mode, tm.profile, router]);

  async function magicLink() {
    setBusy(true);
    try {
      const { supabase } = await import('@/lib/supabase');
      const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: `${window.location.origin}/tenders/signin` } });
      if (error) throw error;
      setSent(true);
    } catch (e: any) {
      toast.error(e.message ?? 'Could not send the link');
    } finally {
      setBusy(false);
    }
  }

  async function passwordSignIn(create: boolean) {
    setBusy(true);
    try {
      const { supabase } = await import('@/lib/supabase');
      const { error, data } = create
        ? await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/tenders/signin` } })
        : await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (create && !data.session) {
        setSent(true);
        return;
      }
      await tm.refresh();
    } catch (e: any) {
      toast.error(e.message ?? 'Sign-in failed');
    } finally {
      setBusy(false);
    }
  }

  async function saveProfile() {
    setBusy(true);
    try {
      await tm.call('saveProfile', ob);
      await tm.refresh();
      toast.success('Welcome to Open Machining Tenders');
      router.replace(ob.role === 'manufacturer' || ob.role === 'contractor' ? '/tenders/dashboard/profile' : '/tenders/dashboard');
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }

  function demo(role: Role) {
    tm.startDemo(role);
    router.push(role === 'admin' ? '/tenders/admin' : '/tenders/dashboard');
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          {needsOnboarding ? (
            <>
              <h1 className="text-xl font-bold text-slate-900">Set up your account</h1>
              <p className="mt-1 text-sm text-slate-600">Signed in as {tm.email}. Your role is set once; contact us to change it.</p>
              <div className="mt-5 grid grid-cols-2 gap-2">
                {ROLE_CARDS.map(({ role, icon: Icon }) => (
                  <button key={role} type="button" onClick={() => setOb({ ...ob, role })} className={cx('flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-sm font-medium', ob.role === role ? 'border-blue-600 bg-blue-50 text-blue-800' : 'border-slate-200 text-slate-700 hover:border-slate-300')}>
                    <Icon className="h-4 w-4" /> {ROLE_LABELS[role]}
                  </button>
                ))}
              </div>
              <div className="mt-4 space-y-3">
                <Field label="Your name" required><input value={ob.full_name} onChange={(e) => setOb({ ...ob, full_name: e.target.value })} className={inputCls} /></Field>
                <Field label={ob.role === 'govt_buyer' ? 'Organisation / unit' : 'Company'}><input value={ob.org_name} onChange={(e) => setOb({ ...ob, org_name: e.target.value })} className={inputCls} /></Field>
                {(ob.role === 'govt_buyer' || ob.role === 'private_buyer') && (
                  <Field label="Designation"><input value={ob.designation} onChange={(e) => setOb({ ...ob, designation: e.target.value })} className={inputCls} /></Field>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Phone"><input value={ob.phone} onChange={(e) => setOb({ ...ob, phone: e.target.value })} className={inputCls} /></Field>
                  <Field label="WhatsApp number" hint="With country code, e.g. 9198…"><input value={ob.whatsapp_number} onChange={(e) => setOb({ ...ob, whatsapp_number: e.target.value })} className={inputCls} /></Field>
                </div>
                <label className="flex items-start gap-2 text-sm text-slate-700">
                  <input type="checkbox" checked={ob.whatsapp_opt_in} onChange={(e) => setOb({ ...ob, whatsapp_opt_in: e.target.checked })} className="mt-0.5 h-4 w-4" />
                  Send me matching tenders and updates on WhatsApp (you can stop any time)
                </label>
                <label className="flex items-start gap-2 text-sm text-slate-700">
                  <input type="checkbox" checked={ob.consent} onChange={(e) => setOb({ ...ob, consent: e.target.checked })} className="mt-0.5 h-4 w-4" />
                  <span>
                    I agree that Open Machining processes the details I provide to match tenders and broker introductions. Contact details are shared with other parties only with my consent,
                    pricing and turnover data stay private, and I can ask for deletion at any time (DPDP Act, 2023).
                  </span>
                </label>
                {ob.role === 'govt_buyer' && (
                  <p className="flex items-start gap-2 rounded-md bg-slate-50 p-3 text-xs text-slate-600">
                    <ShieldCheck className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-600" /> Government emails (gov.in / nic.in) are verified automatically. Others are verified by our team.
                  </p>
                )}
                <button type="button" onClick={saveProfile} disabled={busy || !ob.role || !ob.full_name || !ob.consent} className={cx(btn.primary, 'w-full')}>
                  Continue
                </button>
              </div>
            </>
          ) : tm.mode === 'live' ? (
            <>
              <h1 className="text-xl font-bold text-slate-900">{register ? `Register${wanted ? ` as ${ROLE_LABELS[wanted].toLowerCase()}` : ''}` : 'Sign in to Tenders'}</h1>
              <p className="mt-1 text-sm text-slate-600">
                {register ? 'Enter your work email — we\'ll send a link, then ask a few questions about your organisation. Free.' : 'One account for manufacturers, contractors and buyers. Free.'}
              </p>
              {sent ? (
                <p className="mt-6 rounded-md bg-emerald-50 p-4 text-sm text-emerald-800">Check {email} for a sign-in link. You can close this tab.</p>
              ) : (
                <div className="mt-5 space-y-3">
                  <Field label="Work email"><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.in" className={inputCls} /></Field>
                  {usePassword ? (
                    <>
                      <Field label="Password"><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} /></Field>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => passwordSignIn(false)} disabled={busy || !email || !password} className={cx(btn.primary, 'flex-1')}>Sign in</button>
                        <button type="button" onClick={() => passwordSignIn(true)} disabled={busy || !email || password.length < 8} className={cx(btn.secondary, 'flex-1')}>Create account</button>
                      </div>
                    </>
                  ) : (
                    <button type="button" onClick={magicLink} disabled={busy || !/^\S+@\S+\.\S+$/.test(email)} className={cx(btn.primary, 'w-full')}>Email me a sign-in link</button>
                  )}
                  <button type="button" onClick={() => setUsePassword(!usePassword)} className="text-sm font-medium text-blue-700">
                    {usePassword ? 'Use an email link instead' : 'Use a password instead'}
                  </button>
                </div>
              )}
            </>
          ) : (
            <>
              <h1 className="text-xl font-bold text-slate-900">Registration opens soon</h1>
              <p className="mt-2 text-sm text-slate-600">
                Accounts aren&apos;t open yet. Meanwhile you can preview the full dashboard for each type of user with sample data —
                {wanted ? ` open the ${ROLE_LABELS[wanted].toLowerCase()} dashboard on the right.` : ' pick one on the right.'}
              </p>
              {wanted && (
                <button type="button" onClick={() => demo(wanted)} className={cx(btn.primary, 'mt-5 w-full')}>
                  Preview the {ROLE_LABELS[wanted].toLowerCase()} dashboard
                </button>
              )}
            </>
          )}
        </section>

        <section>
          <h2 className="text-lg font-semibold text-slate-900">Explore the demo</h2>
          <p className="mt-1 text-sm text-slate-600">See every screen with sample data. Nothing is sent anywhere; changes stay in your browser.</p>
          <div className="mt-4 space-y-2">
            {ROLE_CARDS.map(({ role, icon: Icon, blurb }) => (
              <button key={role} type="button" onClick={() => demo(role)} className={cx('flex w-full items-start gap-3 rounded-xl border bg-white p-4 text-left shadow-sm transition hover:border-blue-400', wanted === role ? 'border-blue-600 ring-2 ring-blue-200' : 'border-slate-200')}>
                <Icon className="mt-0.5 h-5 w-5 text-blue-700" />
                <span>
                  <span className="block font-semibold text-slate-900">{ROLE_LABELS[role]}</span>
                  <span className="block text-sm text-slate-600">{blurb}</span>
                </span>
              </button>
            ))}
            <button type="button" onClick={() => demo('admin')} className="w-full rounded-xl border border-dashed border-slate-300 p-3 text-sm font-medium text-slate-600 hover:border-blue-400">
              Open Machining admin / matchmaker (demo)
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
