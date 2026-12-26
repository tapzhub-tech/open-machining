// app/api/admin/orders/route.ts
// Order book for /admin. Admin-password protected; uses the service-role client.
//   GET                      list orders received (with their placed orders) + vendors
//   POST {action, ...}       saveReceived | deleteReceived | savePlaced | deletePlaced | uploadUrl | fileUrl
export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { requireAdmin } from '@/lib/admin-auth';
import { OrderError, deleteOrder, fileUrl, listOrders, savePlaced, saveReceived, uploadUrl } from '@/lib/orders';

function errorResponse(e: unknown) {
  if (e instanceof OrderError) return NextResponse.json({ error: e.message }, { status: e.status });
  console.error('Orders API error:', e);
  return NextResponse.json({ error: 'Something went wrong' }, { status: 500 });
}

export async function GET(request: Request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  if (!supabaseAdmin) return NextResponse.json({ error: 'Supabase admin client is not configured' }, { status: 500 });
  try {
    return NextResponse.json(await listOrders(supabaseAdmin));
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(request: Request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  if (!supabaseAdmin) return NextResponse.json({ error: 'Supabase admin client is not configured' }, { status: 500 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  const db = supabaseAdmin;
  try {
    switch (body.action) {
      case 'saveReceived':
        return NextResponse.json({ item: await saveReceived(db, body.order ?? {}) });
      case 'savePlaced':
        return NextResponse.json({ item: await savePlaced(db, body.order ?? {}) });
      case 'deleteReceived':
        await deleteOrder(db, 'orders_received', body.id);
        return NextResponse.json({ ok: true });
      case 'deletePlaced':
        await deleteOrder(db, 'orders_placed', body.id);
        return NextResponse.json({ ok: true });
      case 'uploadUrl':
        return NextResponse.json(await uploadUrl(db, body.filename));
      case 'fileUrl':
        return NextResponse.json(await fileUrl(db, body.path));
      default:
        return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
    }
  } catch (e) {
    return errorResponse(e);
  }
}
