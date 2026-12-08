import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { productSchema } from '@/lib/validation';
import { slugify } from '@/lib/utils';
import { createInternalSku } from '@/lib/product-ids';
import { adminError, guardAdminApi } from '@/lib/admin-api';
import { revalidateCatalog } from '@/lib/catalog';
import { isPublicBlobUrl } from '@/lib/product-images';
import { readJson } from '@/lib/request';

export async function GET() {
  const denied = await guardAdminApi('products-read');
  if (denied) return denied;
  try {
    const [products, categories] = await Promise.all([
      db.product.findMany({ include: { category: true, images: { orderBy: { sortOrder: 'asc' } }, variants: { orderBy: { price: 'asc' } } }, orderBy: { createdAt: 'desc' } }),
      db.category.findMany({ orderBy: { name: 'asc' } })
    ]);
    return NextResponse.json({ products, categories }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return adminError(error, 'Товары не найдены', 'Не удалось получить товары');
  }
}

export async function POST(request: Request) {
  const denied = await guardAdminApi('products-write', request);
  if (denied) return denied;
  if (Number(request.headers.get('content-length') ?? 0) > 1_000_000) return NextResponse.json({ error: 'Слишком большой запрос' }, { status: 413 });
  const parsed = productSchema.safeParse(await readJson(request));
  if (!parsed.success) return NextResponse.json({ error: 'Проверьте данные товара' }, { status: 400 });
  const input = parsed.data;
  if (!input.imageUrls.every(isPublicBlobUrl)) return NextResponse.json({ error: 'Загрузите изображения в Vercel Blob' }, { status: 400 });
  try {
    const [category, collection] = await Promise.all([
      db.category.findUnique({ where: { id: input.categoryId }, select: { active: true } }),
      input.collectionId ? db.collection.findUnique({ where: { id: input.collectionId }, select: { id: true } }) : null
    ]);
    if (!category?.active) return NextResponse.json({ error: 'Категория не найдена или скрыта' }, { status: 400 });
    if (input.collectionId && !collection) return NextResponse.json({ error: 'Коллекция не найдена' }, { status: 400 });
    const sku = input.sku ?? createInternalSku();
    const slug = [slugify(input.name), sku.toLowerCase()].filter(Boolean).join('-');
    const { imageUrls, variants, ...fields } = input;
    const product = await db.product.create({
      data: {
        ...fields, sku, slug,
        images: { create: imageUrls.map((url, sortOrder) => ({ url, alt: input.name, sortOrder })) },
        variants: { create: variants.map((variant, index) => ({ ...variant, sku: variant.sku ?? `${sku}-${index + 1}` })) }
      },
      select: { id: true, slug: true }
    });
    revalidateCatalog(product.slug);
    return NextResponse.json({ id: product.id }, { status: 201 });
  } catch (error) {
    return adminError(error, 'Товар не найден', 'Такой артикул уже существует или данные были изменены. Обновите страницу.');
  }
}
