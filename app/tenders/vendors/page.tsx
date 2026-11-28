import { vendorsPublic } from '../_lib/server/public-data';
import { VendorSearch } from '../_components/vendor-search';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'All suppliers — manufacturers & contractors | Open Machining' };

export default async function VendorsPage({ searchParams }: { searchParams: Promise<{ for?: string }> }) {
  const { for: forId } = await searchParams;
  const initial = await vendorsPublic({ for: forId }).catch(() => ({ items: [], total: 0, forTender: null, isSample: false }));
  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">All Suppliers</h1>
      <p className="mb-5 mt-1 max-w-3xl text-sm text-slate-600">
        Capability profiles of manufacturers and contractors in the Open Machining network — for limited-tender shortlists, vendor development, subcontracting and teaming.
        Names and contacts are shown to verified buyers; everyone else sees a masked profile. Open Machining brokers every introduction.
      </p>
      <VendorSearch initial={{ items: initial.items, total: initial.total, forTender: initial.forTender }} initialFor={forId} isSample={initial.isSample} />
    </main>
  );
}
