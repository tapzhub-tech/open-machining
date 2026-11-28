import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, BadgeCheck } from 'lucide-react';
import { vendorPublic } from '../../_lib/server/public-data';
import { CERTIFICATIONS, MATERIALS, MSME_CATEGORIES, REGISTRATIONS, TEAMING_ROLES, labelOf, processLabel, stateName } from '../../_lib/taxonomy';
import { formatDate } from '../../_lib/format';
import { Card, KV, Pill } from '../../_components/bits';

export const dynamic = 'force-dynamic';

const VER: Record<string, string> = { self_declared: 'Self-declared', documents_checked: 'Documents checked by Open Machining', site_audited: 'Site audited by Open Machining' };

export default async function VendorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = await vendorPublic(id);
  if (!v) notFound();
  return (
    <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6 lg:px-8">
      <Link href="/tenders/vendors" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-blue-700">
        <ArrowLeft className="h-4 w-4" /> All vendors
      </Link>
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">{v.name}</h1>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <Pill tone={v.kind === 'manufacturer' ? 'blue' : 'violet'}>{v.kind === 'manufacturer' ? 'Manufacturer' : 'Contractor'}</Pill>
        <Pill tone="green">{labelOf(MSME_CATEGORIES, v.msme_category)}</Pill>
        <Pill tone={v.verification_level === 'self_declared' ? 'slate' : 'green'}>
          {v.verification_level !== 'self_declared' && <BadgeCheck className="h-3 w-3" />} {VER[v.verification_level]}
        </Pill>
      </div>
      <p className="mt-2 text-sm text-slate-500">
        Public profile. Turnover, order values, machine counts and contacts are private; buyers request an introduction through Open Machining.
      </p>
      <div className="mt-6 grid grid-cols-1 gap-6">
        <Card title="Capability">
          <dl className="divide-y divide-slate-100">
            <KV label="Processes">{v.processes.map(processLabel).join(', ') || '—'}</KV>
            <KV label="Materials">{v.materials.map((m) => labelOf(MATERIALS, m)).join(', ') || '—'}</KV>
            <KV label="Largest part">{v.max_part_size_mm ? `${v.max_part_size_mm} mm` : '—'}</KV>
            <KV label="Best tolerance">{v.best_tolerance_mm ? `±${v.best_tolerance_mm} mm` : '—'}</KV>
            <KV label="Machines">{v.machines.map((m) => [m.type, m.envelope, m.axes ? `${m.axes}-axis` : null].filter(Boolean).join(' ')).join(' · ') || '—'}</KV>
            {v.contractor_classes.length > 0 && <KV label="Contractor classes">{v.contractor_classes.map((c) => `${c.authority} ${c.class}`).join(', ')}</KV>}
          </dl>
        </Card>
        <Card title="Quality & registrations">
          <dl className="divide-y divide-slate-100">
            <KV label="Certifications">
              {v.certifications.length
                ? v.certifications.map((c) => (
                    <span key={c.code} className="mr-2 inline-flex items-center gap-1">
                      {labelOf(CERTIFICATIONS, c.code)}
                      {c.verified ? <BadgeCheck className="h-3.5 w-3.5 text-emerald-600" /> : <span className="text-xs text-slate-400">(self-declared)</span>}
                      {c.valid_till && <span className="text-xs text-slate-400">to {formatDate(c.valid_till)}</span>}
                    </span>
                  ))
                : '—'}
            </KV>
            <KV label="Vendor registrations">{v.registrations.map((r) => labelOf(REGISTRATIONS, r)).join(', ') || '—'}</KV>
          </dl>
        </Card>
        <Card title="Where & how they work">
          <dl className="divide-y divide-slate-100">
            <KV label="Base">{[v.city, stateName(v.state)].filter(Boolean).join(', ') || '—'}</KV>
            <KV label="Serves">{v.pan_india ? 'Pan-India' : v.states_served.map(stateName).join(', ') || '—'}</KV>
            <KV label="Teaming roles">{v.teaming_roles.map((r) => labelOf(TEAMING_ROLES, r)).join(', ') || '—'}</KV>
            {v.spare_capacity_note && <KV label="Spare capacity">{v.spare_capacity_note}</KV>}
            <KV label="Established">{v.year_established ?? '—'}</KV>
          </dl>
        </Card>
      </div>
    </main>
  );
}
