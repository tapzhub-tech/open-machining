// Every Indian tender source Open Machining tracks, with how we get data from it.
// India only. Addresses are the portals' public home pages.
//
// access:
//   crawl     – crawled automatically (public machine-readable search, no CAPTCHA)
//   import    – staff paste/CSV import from the public listing (portal disallows
//               crawlers in robots.txt and/or needs a CAPTCHA to list tenders)
//   login     – listings need a vendor login; buyers or staff enter tenders
//   evaluate  – not yet assessed for automated access
//
// `verified` records what was actually checked (27 Nov 2026), so the page never
// overstates coverage.

export type SourceAccess = 'crawl' | 'import' | 'login' | 'evaluate';

export interface TenderSource {
  id: string;
  name: string;
  url: string;
  group: 'National' | 'Defence' | 'Railways' | 'PSU' | 'State / UT';
  portal: string; // tm_tenders.source_portal value
  software?: string;
  covers: string;
  access: SourceAccess;
  note?: string;
  verified?: string;
}

const GEPNIC = 'NIC GePNIC';
const gepnicNote = 'GePNIC portals list active tenders only after a CAPTCHA, and the GePNIC portal checked disallows crawlers in robots.txt. Staff import the public listing.';

export const SOURCES: TenderSource[] = [
  // ── National ───────────────────────────────────────────────────────────────
  {
    id: 'gem', name: 'Government e-Marketplace (GeM) — Bids', url: 'https://bidplus.gem.gov.in/all-bids', group: 'National', portal: 'gem',
    covers: 'Central & state goods and services bids and reverse auctions, including defence, railways and PSUs',
    access: 'crawl', note: 'Public bid search used by GeM’s own advance-search page. Must run from an Indian server (GeM blocks foreign traffic).',
    verified: 'Existing importer in this codebase uses the same public endpoint.',
  },
  {
    id: 'cppp', name: 'Central Public Procurement Portal (CPPP)', url: 'https://eprocure.gov.in/cppp/', group: 'National', portal: 'cppp',
    covers: 'All central ministries, departments and CPSEs (mandatory publication)', access: 'import',
    note: 'Keyword search needs a CAPTCHA. Staff import the “Latest Active Tenders” listing.',
  },
  {
    id: 'eprocure', name: 'CPPP eProcurement (GePNIC)', url: 'https://eprocure.gov.in/eprocure/app', group: 'National', portal: 'cppp', software: GEPNIC,
    covers: 'Central ministries e-tendering', access: 'import', note: gepnicNote,
  },
  {
    id: 'etenders', name: 'Central PSU eTenders', url: 'https://etenders.gov.in/eprocure/app', group: 'PSU', portal: 'cppp', software: GEPNIC,
    covers: 'Central PSUs and autonomous bodies', access: 'import', note: gepnicNote,
  },
  // ── Defence ────────────────────────────────────────────────────────────────
  {
    id: 'defproc', name: 'Defence eProcurement', url: 'https://defproc.gov.in/nicgep/app', group: 'Defence', portal: 'defproc', software: GEPNIC,
    covers: 'MoD, Army, Navy, Air Force, MES, BRO, DRDO labs, ordnance units', access: 'import', note: gepnicNote,
  },
  // ── Railways ───────────────────────────────────────────────────────────────
  {
    id: 'ireps', name: 'Indian Railways e-Procurement System (IREPS)', url: 'https://www.ireps.gov.in/', group: 'Railways', portal: 'ireps',
    covers: 'Zonal railways, production units, workshops (supply, works, services)', access: 'login',
    note: 'Most listings need a vendor login. Railway supply bids also appear on GeM, which is crawled.',
    verified: 'Showed a maintenance page on 27 Nov 2026.',
  },
  // ── PSU portals ────────────────────────────────────────────────────────────
  { id: 'coal', name: 'Coal India tenders', url: 'https://coalindiatenders.nic.in/nicgep/app', group: 'PSU', portal: 'psu', software: GEPNIC, covers: 'Coal India and subsidiaries', access: 'import', note: gepnicNote },
  { id: 'iocl', name: 'IndianOil eTenders', url: 'https://iocletenders.nic.in/nicgep/app', group: 'PSU', portal: 'psu', software: GEPNIC, covers: 'Indian Oil Corporation', access: 'import', note: gepnicNote },
  { id: 'ntpc', name: 'NTPC tenders', url: 'https://ntpctender.ntpc.co.in/', group: 'PSU', portal: 'psu', covers: 'NTPC power stations and projects', access: 'evaluate' },
  { id: 'sail', name: 'SAIL tenders', url: 'https://sailtenders.co.in/', group: 'PSU', portal: 'psu', covers: 'Steel Authority of India plants', access: 'evaluate' },
  { id: 'ongc', name: 'ONGC eTender', url: 'https://etender.ongc.co.in/', group: 'PSU', portal: 'psu', covers: 'ONGC assets and projects', access: 'evaluate' },
  { id: 'powergrid', name: 'POWERGRID eTender', url: 'https://etender.powergrid.in/', group: 'PSU', portal: 'psu', covers: 'Power Grid Corporation', access: 'evaluate' },
  // ── States & UTs (most run NIC GePNIC) ─────────────────────────────────────
  { id: 'an', name: 'Andaman & Nicobar eProcurement', url: 'https://eprocure.andamannicobar.gov.in/nicgep/app', group: 'State / UT', portal: 'state_eproc', software: GEPNIC, covers: 'A&N Administration', access: 'import', note: gepnicNote },
  { id: 'ap', name: 'Andhra Pradesh eProcurement', url: 'https://tender.apeprocurement.gov.in/', group: 'State / UT', portal: 'state_eproc', covers: 'Government of Andhra Pradesh', access: 'evaluate' },
  { id: 'ar', name: 'Arunachal Pradesh eTenders', url: 'https://arunachaltenders.gov.in/nicgep/app', group: 'State / UT', portal: 'state_eproc', software: GEPNIC, covers: 'Government of Arunachal Pradesh', access: 'import', note: gepnicNote },
  { id: 'as', name: 'Assam eTenders', url: 'https://assamtenders.gov.in/nicgep/app', group: 'State / UT', portal: 'state_eproc', software: GEPNIC, covers: 'Government of Assam', access: 'import', note: gepnicNote },
  { id: 'br', name: 'Bihar eProcurement', url: 'https://eproc2.bihar.gov.in/', group: 'State / UT', portal: 'state_eproc', covers: 'Government of Bihar', access: 'evaluate' },
  { id: 'ch', name: 'Chandigarh eTenders', url: 'https://etenders.chd.nic.in/nicgep/app', group: 'State / UT', portal: 'state_eproc', software: GEPNIC, covers: 'Chandigarh Administration', access: 'import', note: gepnicNote },
  { id: 'cg', name: 'Chhattisgarh eProcurement', url: 'https://eproc.cgstate.gov.in/', group: 'State / UT', portal: 'state_eproc', covers: 'Government of Chhattisgarh', access: 'evaluate' },
  { id: 'dl', name: 'Delhi Government eProcurement', url: 'https://govtprocurement.delhi.gov.in/nicgep/app', group: 'State / UT', portal: 'state_eproc', software: GEPNIC, covers: 'GNCT of Delhi', access: 'import', note: gepnicNote },
  { id: 'ga', name: 'Goa eProcurement', url: 'https://eprocure.goa.gov.in/nicgep/app', group: 'State / UT', portal: 'state_eproc', software: GEPNIC, covers: 'Government of Goa', access: 'import', note: gepnicNote },
  { id: 'gj', name: 'Gujarat nProcure', url: 'https://www.nprocure.com/', group: 'State / UT', portal: 'state_eproc', software: '(n)Code nProcure', covers: 'Government of Gujarat and boards', access: 'evaluate' },
  { id: 'hr', name: 'Haryana eTenders', url: 'https://etenders.hry.nic.in/nicgep/app', group: 'State / UT', portal: 'state_eproc', software: GEPNIC, covers: 'Government of Haryana', access: 'import', note: gepnicNote },
  { id: 'hp', name: 'Himachal Pradesh eTenders', url: 'https://hptenders.gov.in/nicgep/app', group: 'State / UT', portal: 'state_eproc', software: GEPNIC, covers: 'Government of Himachal Pradesh', access: 'import', note: gepnicNote },
  { id: 'jk', name: 'Jammu & Kashmir eTenders', url: 'https://jktenders.gov.in/nicgep/app', group: 'State / UT', portal: 'state_eproc', software: GEPNIC, covers: 'UT of Jammu & Kashmir', access: 'import', note: gepnicNote },
  { id: 'jh', name: 'Jharkhand eTenders', url: 'https://jharkhandtenders.gov.in/nicgep/app', group: 'State / UT', portal: 'state_eproc', software: GEPNIC, covers: 'Government of Jharkhand', access: 'import', note: gepnicNote },
  { id: 'ka', name: 'Karnataka Public Procurement Portal (KPPP)', url: 'https://kppp.karnataka.gov.in/', group: 'State / UT', portal: 'state_eproc', covers: 'Government of Karnataka', access: 'evaluate' },
  { id: 'kl', name: 'Kerala eTenders', url: 'https://etenders.kerala.gov.in/nicgep/app', group: 'State / UT', portal: 'state_eproc', software: GEPNIC, covers: 'Government of Kerala', access: 'import', note: gepnicNote },
  { id: 'mp', name: 'Madhya Pradesh eTenders', url: 'https://mptenders.gov.in/nicgep/app', group: 'State / UT', portal: 'state_eproc', software: GEPNIC, covers: 'Government of Madhya Pradesh', access: 'import', note: gepnicNote },
  {
    id: 'mh', name: 'Maharashtra eTenders', url: 'https://mahatenders.gov.in/nicgep/app', group: 'State / UT', portal: 'state_eproc', software: GEPNIC,
    covers: 'Government of Maharashtra and boards', access: 'import', note: gepnicNote,
    verified: 'robots.txt “Disallow: /” and CAPTCHA on Active Tenders confirmed 27 Nov 2026.',
  },
  { id: 'mn', name: 'Manipur eTenders', url: 'https://manipurtenders.gov.in/nicgep/app', group: 'State / UT', portal: 'state_eproc', software: GEPNIC, covers: 'Government of Manipur', access: 'import', note: gepnicNote },
  { id: 'ml', name: 'Meghalaya eTenders', url: 'https://meghalayatenders.gov.in/nicgep/app', group: 'State / UT', portal: 'state_eproc', software: GEPNIC, covers: 'Government of Meghalaya', access: 'import', note: gepnicNote },
  { id: 'mz', name: 'Mizoram eTenders', url: 'https://mizoramtenders.gov.in/nicgep/app', group: 'State / UT', portal: 'state_eproc', software: GEPNIC, covers: 'Government of Mizoram', access: 'import', note: gepnicNote },
  { id: 'nl', name: 'Nagaland eTenders', url: 'https://nagalandtenders.gov.in/nicgep/app', group: 'State / UT', portal: 'state_eproc', software: GEPNIC, covers: 'Government of Nagaland', access: 'import', note: gepnicNote },
  { id: 'od', name: 'Odisha eTenders', url: 'https://tendersodisha.gov.in/nicgep/app', group: 'State / UT', portal: 'state_eproc', software: GEPNIC, covers: 'Government of Odisha', access: 'import', note: gepnicNote },
  { id: 'py', name: 'Puducherry eTenders', url: 'https://pudutenders.gov.in/nicgep/app', group: 'State / UT', portal: 'state_eproc', software: GEPNIC, covers: 'Government of Puducherry', access: 'import', note: gepnicNote },
  { id: 'pb', name: 'Punjab eProcurement', url: 'https://eproc.punjab.gov.in/nicgep/app', group: 'State / UT', portal: 'state_eproc', software: GEPNIC, covers: 'Government of Punjab', access: 'import', note: gepnicNote },
  { id: 'rj', name: 'Rajasthan eProcurement', url: 'https://eproc.rajasthan.gov.in/nicgep/app', group: 'State / UT', portal: 'state_eproc', software: GEPNIC, covers: 'Government of Rajasthan', access: 'import', note: gepnicNote },
  { id: 'rj-sppp', name: 'Rajasthan State Public Procurement Portal', url: 'https://sppp.rajasthan.gov.in/', group: 'State / UT', portal: 'state_eproc', covers: 'Rajasthan tender notices (RTPP Act publication)', access: 'evaluate' },
  { id: 'sk', name: 'Sikkim eTenders', url: 'https://sikkimtender.gov.in/nicgep/app', group: 'State / UT', portal: 'state_eproc', software: GEPNIC, covers: 'Government of Sikkim', access: 'import', note: gepnicNote },
  { id: 'tn', name: 'Tamil Nadu eTenders', url: 'https://tntenders.gov.in/nicgep/app', group: 'State / UT', portal: 'state_eproc', software: GEPNIC, covers: 'Government of Tamil Nadu', access: 'import', note: gepnicNote },
  { id: 'ts', name: 'Telangana eProcurement', url: 'https://tender.telangana.gov.in/', group: 'State / UT', portal: 'state_eproc', covers: 'Government of Telangana', access: 'evaluate' },
  { id: 'tr', name: 'Tripura eTenders', url: 'https://tripuratenders.gov.in/nicgep/app', group: 'State / UT', portal: 'state_eproc', software: GEPNIC, covers: 'Government of Tripura', access: 'import', note: gepnicNote },
  { id: 'up', name: 'Uttar Pradesh eTender', url: 'https://etender.up.nic.in/nicgep/app', group: 'State / UT', portal: 'state_eproc', software: GEPNIC, covers: 'Government of Uttar Pradesh', access: 'import', note: gepnicNote },
  { id: 'uk', name: 'Uttarakhand eTenders', url: 'https://uktenders.gov.in/nicgep/app', group: 'State / UT', portal: 'state_eproc', software: GEPNIC, covers: 'Government of Uttarakhand', access: 'import', note: gepnicNote },
  { id: 'wb', name: 'West Bengal eTenders', url: 'https://wbtenders.gov.in/nicgep/app', group: 'State / UT', portal: 'state_eproc', software: GEPNIC, covers: 'Government of West Bengal', access: 'import', note: gepnicNote },
];

export const ACCESS_LABELS: Record<SourceAccess, { label: string; tone: string; help: string }> = {
  crawl: { label: 'Crawled automatically', tone: 'bg-emerald-50 text-emerald-700 ring-emerald-200', help: 'Fetched on a schedule from the public search.' },
  import: { label: 'Staff import', tone: 'bg-sky-50 text-sky-700 ring-sky-200', help: 'Listing is copied from the public site and imported; the portal disallows crawlers or needs a CAPTCHA.' },
  login: { label: 'Login required', tone: 'bg-amber-50 text-amber-800 ring-amber-200', help: 'Listings need a vendor login; buyers or staff add tenders.' },
  evaluate: { label: 'Being evaluated', tone: 'bg-slate-100 text-slate-600 ring-slate-200', help: 'Automated access not yet assessed.' },
};
