// iCalendar export for tender dates (pre-bid, bid end with T-3d/T-1d alarms, opening).

import type { Tender } from './types';

const stamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

export function buildIcs(t: Tender, url: string) {
  const events: string[] = [];
  const add = (key: string, label: string, at?: string | null, alarms: string[] = []) => {
    if (!at) return;
    events.push(
      [
        'BEGIN:VEVENT',
        `UID:${t.id}-${key}@openmachining.com`,
        `DTSTAMP:${stamp(new Date().toISOString())}`,
        `DTSTART:${stamp(at)}`,
        `DTEND:${stamp(new Date(new Date(at).getTime() + 30 * 60_000).toISOString())}`,
        `SUMMARY:${esc(`${label}: ${t.title}`.slice(0, 200))}`,
        `DESCRIPTION:${esc(`${t.buyer}\n${t.portal_tender_id ?? ''}\nVerify dates on the official portal.\n${url}`)}`,
        `URL:${url}`,
        ...alarms.map((a) => `BEGIN:VALARM\nACTION:DISPLAY\nDESCRIPTION:${esc(label)}\nTRIGGER:${a}\nEND:VALARM`),
        'END:VEVENT',
      ].join('\r\n')
    );
  };
  add('prebid', 'Pre-bid meeting', t.prebid_at, ['-P1D']);
  add('bidend', 'Bid submission closes', t.bid_end_at, ['-P3D', '-P1D']);
  add('opening', 'Bid opening', t.bid_opening_at);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Open Machining//Tenders//EN', 'CALSCALE:GREGORIAN', ...events, 'END:VCALENDAR'].join('\r\n');
}
