import Link from 'next/link';
import { Card } from '../_components/bits';

export const metadata = { title: 'Tenders API | Open Machining' };

const code = 'block overflow-x-auto rounded-md bg-slate-900 p-3 font-mono text-xs text-slate-100';

export default function ApiDocsPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Tenders API</h1>
      <p className="mb-6 mt-1 text-sm text-slate-600">
        Read-only JSON access to public tenders on Open Machining — for your ERP, CRM or bid-tracking sheet. Keys are issued by Open Machining; <Link href="/contact" className="text-blue-700">contact us</Link> for one.
      </p>
      <div className="space-y-6">
        <Card title="Authentication">
          <p className="text-sm text-slate-600">Send your key in the <code>x-api-key</code> header. Limit: 60 requests per minute per key.</p>
          <code className={`${code} mt-3`}>{`curl -H "x-api-key: omk_…" "https://www.openmachining.com/tenders/api/v1/tenders?proc=cnc_turning&st=TN"`}</code>
        </Card>
        <Card title="GET /tenders/api/v1/tenders">
          <p className="text-sm text-slate-600">Search open public tenders, 20 per page. Every filter on the <Link href="/tenders/all" className="text-blue-700">All Tenders</Link> page works here — copy the query string from the URL.</p>
          <table className="mt-3 w-full text-left text-sm">
            <tbody className="divide-y divide-slate-100">
              {[
                ['q', 'Keyword, tender ID, part or drawing number'],
                ['src / xsrc', 'Include / exclude portals: gem, cppp, defproc, ireps, state_eproc, psu, private'],
                ['cat', 'goods, works, services, job_work, amc, consultancy'],
                ['st / site', 'State codes (KA, MH, TN…) for issuing / work site'],
                ['proc / mat', 'Process and material slugs (e.g. cnc_turning, stainless_steel)'],
                ['vmin / vmax / emax', 'Value range and maximum EMD in rupees'],
                ['mse / msr / sur / tfe', 'MSE EMD exempt, MSE relaxation, startup relaxation, tender fee waived (=1)'],
                ['cw / cfrom / cto / pw', 'Closing within N days, closing date range, published within N days'],
                ['life', 'open (default), under_evaluation, awarded, cancelled, closed'],
                ['tag', 'System tags, e.g. low-competition, make-in-india-class-i, has-result'],
                ['sort / page', 'closing, newest, value_desc, value_asc, emd_asc · page number'],
              ].map(([k, v]) => (
                <tr key={k}><td className="py-1.5 pr-4 font-mono text-xs text-slate-800">{k}</td><td className="text-slate-600">{v}</td></tr>
              ))}
            </tbody>
          </table>
          <code className={`${code} mt-3`}>{`{ "page": 1, "page_size": 20, "total": 312, "items": [ { "id": "…", "title": "…", "buyer": "…", "source_portal": "gem", "portal_tender_id": "GEM/2026/B/…", "value": 1850000, "emd_amount": 37000, "bid_end_at": "2026-12-03T09:30:00Z", "process_tags": ["cnc_milling"], … } ] }`}</code>
        </Card>
        <Card title="GET /tenders/api/v1/tenders/{id}">
          <p className="text-sm text-slate-600">One tender with all structured fields, results and its corrigenda history.</p>
        </Card>
        <Card title="Terms">
          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
            <li>Data is aggregated from official portals and buyers; always verify on the official portal before bidding.</li>
            <li>Private RFQs, invite-only tenders and anything not public on this site are never returned.</li>
            <li>Do not resell the data or present it as an official government feed.</li>
          </ul>
        </Card>
      </div>
    </main>
  );
}
