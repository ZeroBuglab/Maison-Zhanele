import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { promoCodeSchema } from '@/lib/validation';
import { adminError, guardAdminApi } from '@/lib/admin-api';
import { readJson } from '@/lib/request';

export async function GET() {
  const denied = await guardAdminApi('discounts-read');
  if (denied) return denied;
  try {
    const discounts = await db.promoCode.findMany({ orderBy: { startsAt: 'desc' } });
    return NextResponse.json({ discounts }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return adminError(error, 'Скидки не найдены', 'Не удалось получить скидки');
  }
}

export async function POST(request: Request) {
  const denied = await guardAdminApi('discounts-write', request);
  if (denied) return denied;
  const parsed = promoCodeSchema.safeParse(await readJson(request));
  if (!parsed.success) return NextResponse.json({ error: 'Проверьте данные скидки' }, { status: 400 });
  const { startsAt, expiresAt, ...data } = parsed.data;
  const start = startsAt ? new Date(startsAt) : new Date();
  const end = expiresAt ? new Date(expiresAt) : null;
  if (end && end <= start) return NextResponse.json({ error: 'Дата окончания должна быть позже даты начала' }, { status: 400 });
  try {
    const discount = await db.promoCode.create({ data: { ...data, startsAt: start, expiresAt: end }, select: { id: true } });
    return NextResponse.json({ id: discount.id }, { status: 201 });
  } catch (error) {
    return adminError(error, 'Скидка не найдена', 'Такой промокод уже существует');
  }
}
