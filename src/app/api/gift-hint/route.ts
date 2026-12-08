import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { giftHintSchema } from '@/lib/validation';
import { enforceRateLimit } from '@/lib/rate-limit';
import { getClientIdentifier, readJson } from '@/lib/request';
import { getAppOrigin } from '@/lib/app-url';
import { publicProductFilter } from '@/lib/catalog';
import { whatsappLink, whatsappNumber } from '@/lib/whatsapp';

export async function POST(request: Request) {
  if (Number(request.headers.get('content-length') ?? 0) > 100_000) return NextResponse.json({ error: 'Слишком большой запрос' }, { status: 413 });
  const rate = await enforceRateLimit('gift-hint', await getClientIdentifier(), 5, '1 h');
  if (!rate.success) return NextResponse.json({ error: 'Попробуйте позже' }, { status: rate.unavailable ? 503 : 429 });
  if (!whatsappNumber) return NextResponse.json({ error: 'WhatsApp магазина не настроен' }, { status: 503 });

  const parsed = giftHintSchema.safeParse(await readJson(request));
  if (!parsed.success) return NextResponse.json({ error: 'Проверьте данные заявки' }, { status: 400 });
  try {
    const input = parsed.data;
    const origin = await getAppOrigin();
    let productName = input.productName ?? 'товар из каталога';
    let productPath = '/catalog';
    if (input.productId) {
      const product = await db.product.findFirst({ where: { id: input.productId, ...publicProductFilter }, select: { name: true, slug: true } });
      if (!product) return NextResponse.json({ error: 'Товар не найден' }, { status: 404 });
      productName = product.name;
      productPath = `/product/${encodeURIComponent(product.slug)}`;
    }

    const productUrl = origin ? new URL(productPath, origin).href : productPath;
    const message = `Новая заявка «Намекнуть на подарок»\nОтправитель: ${input.senderName}, ${input.senderPhone}\nКому: ${input.recipientName}, ${input.recipientContact}\nТовар: ${productName}\nСсылка: ${productUrl}${input.message ? `\nСообщение: ${input.message}` : ''}`;
    const hint = await db.giftHint.create({ data: { productId: input.productId ?? null, senderName: input.senderName, senderPhone: input.senderPhone, recipientName: input.recipientName, recipientContact: input.recipientContact, message, token: randomBytes(18).toString('base64url') } });
    const whatsappUrl = whatsappLink(message);
    return NextResponse.json({ id: hint.id, message, whatsappUrl });
  } catch (error) {
    console.error('Gift request failed', error instanceof Error ? error.name : 'Unknown error');
    return NextResponse.json({ error: 'Не удалось сохранить заявку' }, { status: 503 });
  }
}
