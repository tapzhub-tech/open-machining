// Parse pasted tender listings (CSV, or tab-separated text copied from a portal
// table in a browser) into tm_tenders input rows. Staff copy listings from
// portals that disallow crawlers or need a CAPTCHA; nothing is fetched here.

export interface ParsedImport {
  rows: Record<string, any>[];
  columns: string[];
  mapped: Record<string, string>;
  warnings: string[];
}

const ALIASES: [RegExp, string][] = [
  [/^(s\.?\s*no\.?|sl\.?\s*no\.?|#)$/i, '__skip'],
  [/title and ref/i, '__gepnic_title'],
  [/^(portal[_ ]?tender[_ ]?id|tender id|bid (no|number)|tender no\.?)$/i, 'portal_tender_id'],
  [/^(reference[_ ]?no|ref\.? ?no\.?|tender ref.*)$/i, 'reference_no'],
  [/^(title|tender title|item|item description|work description|name of work|description of work)$/i, 'title'],
  [/^(organisation|organization|organisation name|organisation chain|buyer|department name)$/i, 'organisation'],
  [/^(department)$/i, 'department'],
  [/^(ministry)$/i, 'ministry'],
  [/(e-?published|published) date/i, 'published_at'],
  [/(bid submission closing|closing date|bid end|end date|last date)/i, 'bid_end_at'],
  [/(tender opening|opening date|bid opening)/i, 'bid_opening_at'],
  [/(pre-?bid)/i, 'prebid_at'],
  [/^(value|estimated value|tender value|est\.? cost|ecv)/i, 'value'],
  [/^(emd|emd amount|bid security)/i, 'emd_amount'],
  [/^(state)$/i, 'state'],
  [/^(city|location)$/i, 'city'],
  [/^(category|tender category|procurement[_ ]category|product category)$/i, '__skip'],
  [/^(url|link|source[_ ]url)$/i, 'source_url'],
];

function splitLine(line: string, sep: string): string[] {
  if (sep === '\t') return line.split('\t').map((c) => c.trim());
  const out: string[] = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { out.push(cur.trim()); cur = ''; }
    else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

const MONTHS: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

/** Parse Indian portal date formats, e.g. "27-Nov-2026 05:00 PM", "27/11/2026 17:00", ISO. Returns ISO (IST assumed). */
export function parsePortalDate(s: string): string | null {
  const v = s.trim();
  if (!v) return null;
  let m = v.match(/^(\d{1,2})[-/ ]([A-Za-z]{3})[A-Za-z]*[-/ ](\d{4})(?:\s+(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?)?/i);
  if (m) {
    let h = Number(m[4] ?? 23);
    const min = Number(m[5] ?? (m[4] ? 0 : 59));
    if (m[6]?.toUpperCase() === 'PM' && h < 12) h += 12;
    if (m[6]?.toUpperCase() === 'AM' && h === 12) h = 0;
    const mon = MONTHS[m[2].toLowerCase()];
    if (mon === undefined) return null;
    return new Date(Date.UTC(Number(m[3]), mon, Number(m[1]), h, min) - 5.5 * 3600_000).toISOString();
  }
  m = v.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?:\s+(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?)?/i);
  if (m) {
    let h = Number(m[4] ?? 23);
    const min = Number(m[5] ?? (m[4] ? 0 : 59));
    if (m[6]?.toUpperCase() === 'PM' && h < 12) h += 12;
    if (m[6]?.toUpperCase() === 'AM' && h === 12) h = 0;
    return new Date(Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]), h, min) - 5.5 * 3600_000).toISOString();
  }
  // ISO date without a time = end of that day in IST (portals close at day end, not 05:30).
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return new Date(`${v}T23:59:00+05:30`).toISOString();
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function money(s: string): number | null {
  const v = s.replace(/[₹,\s]|rs\.?|inr/gi, '');
  const cr = /cr/i.test(s);
  const lakh = /lakh|lac|\bl\b/i.test(s);
  const n = parseFloat(v.replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(n)) return null;
  return cr ? n * 1e7 : lakh ? n * 1e5 : n;
}

/**
 * GePNIC's "Title and Ref.No./Tender ID" cell looks like
 * "[Supply of shafts] [RPU/MECH/2026/77][2026_RLY_418221_1]".
 */
function splitGepnicTitle(cell: string) {
  const parts = cell.match(/\[([^\]]*)\]/g)?.map((p) => p.slice(1, -1).trim()) ?? [];
  if (parts.length >= 3) return { title: parts[0], reference_no: parts[parts.length - 2], portal_tender_id: parts[parts.length - 1] };
  if (parts.length === 2) return { title: parts[0], portal_tender_id: parts[1] };
  return { title: cell.trim() };
}

export function parseImport(text: string, defaults: Record<string, any>): ParsedImport {
  let lines = text.replace(/\r/g, '').split('\n').filter((l) => l.trim());
  const warnings: string[] = [];
  // Skip caption lines copied above the table ("Active Tenders", "Search", …): the header is the
  // first line with 3+ cells that maps to a known column.
  const sep0 = lines.some((l) => l.includes('\t')) ? '\t' : ',';
  const headerIdx = lines.findIndex((l) => {
    const cells = splitLine(l, sep0);
    return cells.length >= 3 && cells.some((c) => ALIASES.some(([re, k]) => k !== '__skip' && re.test(c.trim())));
  });
  if (headerIdx > 0) {
    warnings.push(`Skipped ${headerIdx} line(s) above the table header`);
    lines = lines.slice(headerIdx);
  }
  if (lines.length < 2) return { rows: [], columns: [], mapped: {}, warnings: ['Paste a header row and at least one data row.'] };
  const sep = sep0;
  const header = splitLine(lines[0], sep);
  // Re-join cells that wrapped onto the next line (fewer cells than the header).
  const joined: string[] = [lines[0]];
  for (const l of lines.slice(1)) {
    const n = splitLine(l, sep).length;
    if (n < Math.max(2, header.length - 2) && joined.length > 1) joined[joined.length - 1] += ' ' + l.trim();
    else joined.push(l);
  }
  lines = joined;
  const mapped: Record<string, string> = {};
  header.forEach((h) => {
    const exact = h.trim();
    const known = ['source_portal', 'source_portal_name', 'portal_tender_id', 'reference_no', 'title', 'organisation', 'department', 'ministry', 'buyer',
      'sector', 'state', 'city', 'site_state', 'procurement_category', 'procurement_type', 'value', 'emd_amount', 'emd_exempt_mse', 'tender_fee',
      'published_at', 'prebid_at', 'bid_end_at', 'bid_opening_at', 'source_url', 'description', 'quantity_summary', 'process_tags', 'materials',
      'required_certifications', 'elig_min_avg_turnover', 'elig_min_experience_years', 'mse_relaxation', 'jv_allowed', 'industry'];
    if (known.includes(exact)) mapped[h] = exact;
    else {
      const hit = ALIASES.find(([re]) => re.test(exact));
      if (hit) mapped[h] = hit[1];
    }
  });
  const rows: Record<string, any>[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cells = splitLine(lines[i], sep);
    if (cells.every((c) => !c)) continue;
    const r: Record<string, any> = { ...defaults };
    header.forEach((h, j) => {
      const key = mapped[h];
      const v = (cells[j] ?? '').trim();
      if (!key || key === '__skip' || !v) return;
      if (key === '__gepnic_title') Object.assign(r, splitGepnicTitle(v));
      else if (/_at$/.test(key)) r[key] = parsePortalDate(v);
      else if (['value', 'emd_amount', 'tender_fee', 'elig_min_avg_turnover'].includes(key)) r[key] = money(v);
      else r[key] = v;
    });
    if (!r.portal_tender_id && r.reference_no) r.portal_tender_id = r.reference_no;
    if (!r.title || !r.portal_tender_id) {
      warnings.push(`Row ${i}: missing title or tender ID — skipped`);
      continue;
    }
    rows.push(r);
  }
  const unmapped = header.filter((h) => !mapped[h]);
  if (unmapped.length) warnings.push(`Ignored columns: ${unmapped.join(', ')}`);
  return { rows, columns: header, mapped, warnings };
}

export const IMPORT_TEMPLATE_COLUMNS = [
  'source_portal', 'source_portal_name', 'portal_tender_id', 'reference_no', 'title', 'organisation', 'department', 'sector', 'state', 'city',
  'procurement_category', 'procurement_type', 'value', 'emd_amount', 'emd_exempt_mse', 'published_at', 'bid_end_at', 'bid_opening_at', 'source_url',
  'process_tags', 'materials', 'required_certifications',
];
