import { randomBytes } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { NextResponse } from 'next/server';
import { auth, authConfigured } from '@/auth';
import { db } from '@/lib/db';
import { enforceRateLimit } from '@/lib/rate-limit';
import { getClientIdentifier, readJson } from '@/lib/request';
import { checkoutRequestSchema } from '@/lib/validation';
import { publicProductFilter } from '@/lib/catalog';

export async function POST(request: Request) {
  if (Number(request.headers.get('content-length') ?? 0) > 100_000) return NextResponse.json({ error: 'Слишком большой запрос' }, { status: 413 });
  const rate = await enforceRateLimit('checkout', await getClientIdentifier(), 8, '10 m');
  if (!rate.success) return rate.unavailable
    ? NextResponse.json({ error: 'Оформление временно недоступно' }, { status: 503 })
    : NextResponse.json({ error: 'Слишком много попыток оформления' }, { status: 429 });
  const parsed = checkoutRequestSchema.safeParse(await readJson(request));
  if (!parsed.success) return NextResponse.json({ error: 'Проверьте данные заказа' }, { status: 400 });

  try {
    const { items: lineItems, packagingType, ...checkout } = parsed.data;
    if (new Set(lineItems.map((item) => item.variantId)).size !== lineItems.length) return NextResponse.json({ error: 'Одинаковый товар указан несколько раз' }, { status: 400 });

    const session = authConfigured ? await auth() : null;
    const created = await db.$transaction(async (tx) => {
      const variants = await tx.productVariant.findMany({
        where: { id: { in: lineItems.map((item) => item.variantId) }, active: true, product: publicProductFilter },
        include: { product: { select: { name: true } } }
      });
      if (variants.length !== lineItems.length) throw new Error('ITEMS_NOT_FOUND');

      const byId = new Map(variants.map((variant) => [variant.id, variant]));
      let subtotal = 0;
      const orderItems = lineItems.map((line) => {
        const variant = byId.get(line.variantId);
        if (!variant) throw new Error('ITEMS_NOT_FOUND');
        subtotal += variant.price * line.quantity;
        return { variantId: variant.id, name: variant.product.name, sku: variant.sku, price: variant.price, quantity: line.quantity };
      });

      const packaging = packagingType === 'PREMIUM' ? 2500 : 0;
      if (subtotal + packaging > 2147483647) throw new Error('TOTAL_TOO_LARGE');
      const promoCode = checkout.promoCode?.toUpperCase();
      const now = new Date();
      const promo = promoCode ? await tx.promoCode.findFirst({
        where: { code: promoCode, active: true, startsAt: { lte: now }, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }
      }) : null;
      if (promoCode && (!promo || subtotal < promo.minTotal)) throw new Error('PROMO_INVALID');

      const discount = promo ? Math.min(subtotal, promo.percent ? Math.floor(subtotal * promo.percent / 100) : promo.amount ?? 0) : 0;
      if (promo) {
        const claim = await tx.promoCode.updateMany({
          where: { id: promo.id, active: true, startsAt: { lte: now }, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }], ...(promo.maxUses === null ? {} : { usedCount: { lt: promo.maxUses } }) },
          data: { usedCount: { increment: 1 } }
        });
        if (claim.count !== 1) throw new Error('PROMO_INVALID');
      }

      const order = await tx.order.create({
        data: {
          number: `MZ-${Date.now().toString(36).toUpperCase()}-${randomBytes(6).toString('hex').toUpperCase()}`,
          ...checkout,
          email: checkout.email.toLowerCase(),
          userId: session?.user?.id || undefined,
          status: 'AWAITING_PAYMENT',
          paymentMethod: 'MANUAL_KASPI',
          promoCode: promo?.code,
          shipping: 0,
          packaging,
          subtotal,
          discount,
          total: subtotal + packaging - discount,
          items: { create: orderItems }
        }
      });

      for (const line of [...lineItems].sort((a, b) => a.variantId.localeCompare(b.variantId))) {
        const result = await tx.productVariant.updateMany({ where: { id: line.variantId, active: true, product: publicProductFilter, stock: { gte: line.quantity } }, data: { stock: { decrement: line.quantity } } });
        if (result.count !== 1) throw new Error('OUT_OF_STOCK');
      }
      return order;
    }, { isolationLevel: 'Serializable' });

    return NextResponse.json({ orderId: created.id, number: created.number }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
      return NextResponse.json({ error: 'Наличие или цена изменились. Повторите оформление.' }, { status: 409 });
    }
    const messages = new Map([
      ['OUT_OF_STOCK', 'Недостаточно товара на складе'],
      ['ITEMS_NOT_FOUND', 'Позиция товара недоступна'],
      ['PROMO_INVALID', 'Промокод недействителен или уже исчерпан'],
      ['TOTAL_TOO_LARGE', 'Сумма заказа слишком велика']
    ]);
    const message = error instanceof Error ? messages.get(error.message) : undefined;
    if (message) return NextResponse.json({ error: message }, { status: 400 });
    console.error('Order request failed', error instanceof Error ? error.name : 'Unknown error');
    return NextResponse.json({ error: 'Не удалось оформить заказ' }, { status: 503 });
  }
}
