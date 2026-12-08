import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getClientIdentifier } from '@/lib/request';
import { enforceRateLimit } from '@/lib/rate-limit';
import { catalogSearchFilter, publicProductFilter } from '@/lib/catalog';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'no-store' };

export async function GET(request: NextRequest) {
  const identifier = await getClientIdentifier();
  const rate = await enforceRateLimit('search', identifier, 60, '1 m');
  if (!rate.success) return rate.unavailable
    ? NextResponse.json({ error: 'Каталог временно недоступен' }, { status: 503, headers })
    : NextResponse.json({ error: 'Слишком много запросов' }, { status: 429, headers });
  const params = request.nextUrl.searchParams;
  const q = params.get('q')?.trim().slice(0, 80);
  const category = params.get('category')?.trim().slice(0, 80);
  const page = Number(params.get('page') ?? 1);
  if (!Number.isInteger(page) || page < 1 || page > 1_000_000) {
    return NextResponse.json({ error: 'Некорректный номер страницы' }, { status: 400, headers });
  }
  const take = 24;
  const where = { ...publicProductFilter, category: { ...publicProductFilter.category, ...(category ? { slug: category } : {}) }, ...catalogSearchFilter(q) };
  try {
    const [items, total] = await db.$transaction([
      db.product.findMany({ where, include: { images: { orderBy: { sortOrder: 'asc' }, take: 1 }, variants: { where: { active: true }, orderBy: { price: 'asc' }, take: 1 }, category: true }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * take, take }),
      db.product.count({ where })
    ]);
    return NextResponse.json({ items, total, page, pages: Math.ceil(total / take) }, { headers });
  } catch (error) {
    console.error('Catalog query failed', error instanceof Error ? error.name : 'Unknown error');
    return NextResponse.json({ error: 'Каталог временно недоступен' }, { status: 503, headers });
  }
}
