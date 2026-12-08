import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'no-store' };

export async function GET() {
  try {
    await db.product.findFirst({ select: { id: true } });
    return NextResponse.json({
      ok: true,
      database: 'up',
      timestamp: new Date().toISOString()
    }, { headers });
  } catch {
    return NextResponse.json({ ok: false, database: 'down' }, { status: 503, headers });
  }
}
