// POST /tenders/api/admin/backup — admin only. Downloads a .zip of every
// existing (non tm_) table. Read-only: issues SELECTs only.
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

import { NextResponse } from 'next/server';
import { principalFromRequest } from '../../../_lib/server/context';
import { buildExistingTablesBackup } from '../../../_lib/server/backup';

export async function POST(request: Request) {
  const p = await principalFromRequest(request);
  if (p.kind !== 'admin') return NextResponse.json({ error: 'Admin only' }, { status: 403 });
  try {
    const { file, filename, summary } = await buildExistingTablesBackup();
    console.info('[tenders] backup downloaded', { tables: summary.length, rows: summary.reduce((n, s) => n + s.rows, 0) });
    return new Response(new Uint8Array(file), {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
        'X-Backup-Tables': String(summary.length),
      },
    });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? 'Backup failed' }, { status: 500 });
  }
}
