// /tenders/sitemap.xml — public tender pages plus state, process, organisation
// and company landing pages.
import type { MetadataRoute } from 'next';
import { getPublicRepo } from './_lib/server/context';
import { companyList, organisationList } from './_lib/insights';
import { PROCESSES, STATES, slugify } from './_lib/taxonomy';

export const dynamic = 'force-dynamic';

const BASE = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.openmachining.com').replace(/\/$/, '');

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [
    { url: `${BASE}/tenders`, changeFrequency: 'hourly', priority: 1 },
    { url: `${BASE}/tenders/all`, changeFrequency: 'hourly', priority: 0.9 },
    ...['results','sources', 'vendors', 'companies', 'organisations', 'analytics', 'makes', 'api-docs'].map((p) => ({ url: `${BASE}/tenders/${p}`, changeFrequency: 'daily' as const, priority: 0.6 })),
    ...STATES.map((s) => ({ url: `${BASE}/tenders/in/${slugify(s.label)}`, changeFrequency: 'daily' as const, priority: 0.7 })),
    ...PROCESSES.map((p) => ({ url: `${BASE}/tenders/process/${p.value.replace(/_/g, '-')}`, changeFrequency: 'daily' as const, priority: 0.7 })),
  ];
  try {
    const { repo, isSample } = await getPublicRepo();
    if (isSample) return entries;
    const { items } = await repo.searchTenders({ sort: 'newest' }, { publicOnly: true, limit: 5000, offset: 0 });
    for (const t of items) entries.push({ url: `${BASE}/tenders/${t.id}`, lastModified: t.updated_at ?? t.created_at, changeFrequency: 'daily', priority: 0.5 });
    for (const o of organisationList(items).slice(0, 1000)) entries.push({ url: `${BASE}/tenders/organisations/${o.slug}`, changeFrequency: 'weekly', priority: 0.4 });
    for (const c of companyList(items).slice(0, 1000)) entries.push({ url: `${BASE}/tenders/companies/${c.slug}`, changeFrequency: 'weekly', priority: 0.4 });
  } catch (e) {
    console.warn('[tenders] sitemap partial', e);
  }
  return entries;
}
