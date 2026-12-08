import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { promoCodeUpdateSchema, recordIdSchema } from '@/lib/validation';
import { adminError, guardAdminApi } from '@/lib/admin-api';
import { readJson } from '@/lib/request';

type Context = { params: Promise<{ id: string }> };
const notFound = 'Скидка не найдена';
const conflict = 'Промокод уже существует или был изменён. Обновите страницу.';

export async function PATCH(request: Request, { params }: Context) {
  const denied = await guardAdminApi('discounts-write', request);
  if (denied) return denied;
  const { id } = await params;
  if (!recordIdSchema.safeParse(id).success) return NextResponse.json({ error: notFound }, { status: 404 });
  const parsed = promoCodeUpdateSchema.safeParse(await readJson(request));
  if (!parsed.success) return NextResponse.json({ error: 'Проверьте данные скидки' }, { status: 400 });
  const { percent, amount, startsAt, expiresAt, ...fields } = parsed.data;

  try {
    const result = await db.$transaction(async (tx) => {
      const current = await tx.promoCode.findUnique({ where: { id } });
      if (!current) return { status: 404, error: notFound } as const;
      const start = startsAt ? new Date(startsAt) : current.startsAt;
      const end = expiresAt === undefined ? current.expiresAt : expiresAt ? new Date(expiresAt) : null;
      if ((startsAt !== undefined || expiresAt !== undefined) && end && end <= start) {
        return { status: 400, error: 'Дата окончания должна быть позже даты начала' } as const;
      }

      const nextPercent = percent !== undefined ? percent : amount ? null : current.percent;
      const nextAmount = amount !== undefined ? amount : percent ? null : current.amount;
      if ((percent !== undefined || amount !== undefined) && Boolean(nextPercent) === Boolean(nextAmount)) {
        return { status: 400, error: 'Укажите процент или фиксированную сумму скидки' } as const;
      }
      const discount = await tx.promoCode.update({
        where: { id },
        data: { ...fields, percent: nextPercent, amount: nextAmount, startsAt: start, expiresAt: end },
        select: { id: true }
      });
      return { discount };
    }, { isolationLevel: 'Serializable' });
    if ('error' in result) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json(result.discount);
  } catch (error) {
    return adminError(error, notFound, conflict);
  }
}

export async function DELETE(request: Request, { params }: Context) {
  const denied = await guardAdminApi('discounts-write', request);
  if (denied) return denied;
  const { id } = await params;
  if (!recordIdSchema.safeParse(id).success) return NextResponse.json({ error: notFound }, { status: 404 });
  try {
    await db.promoCode.delete({ where: { id } });
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return adminError(error, notFound, conflict);
  }
}
