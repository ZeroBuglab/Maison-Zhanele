import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { productSchema, recordIdSchema } from '@/lib/validation';
import { createInternalSku } from '@/lib/product-ids';
import { adminError, guardAdminApi } from '@/lib/admin-api';
import { revalidateCatalog } from '@/lib/catalog';
import { isPublicBlobUrl } from '@/lib/product-images';
import { readJson } from '@/lib/request';

type Context = { params: Promise<{ id: string }> };
const notFound = 'Товар не найден';
const conflict = 'Такой артикул уже существует, варианты используются или данные были изменены. Обновите страницу.';

export async function PATCH(request: Request, { params }: Context) {
  const denied = await guardAdminApi('products-write', request);
  if (denied) return denied;
  const { id } = await params;
  if (!recordIdSchema.safeParse(id).success) return NextResponse.json({ error: notFound }, { status: 404 });
  const parsed = productSchema.partial().safeParse(await readJson(request));
  if (!parsed.success) return NextResponse.json({ error: 'Проверьте данные товара' }, { status: 400 });
  const { imageUrls, variants, ...data } = parsed.data;

  try {
    const result = await db.$transaction(async (tx) => {
      const current = await tx.product.findUnique({
        where: { id },
        select: { name: true, categoryId: true, images: { select: { url: true } } }
      });
      if (!current) return { status: 404, error: notFound } as const;
      if (data.categoryId && data.categoryId !== current.categoryId
        && !await tx.category.findFirst({ where: { id: data.categoryId, active: true }, select: { id: true } })) {
        return { status: 400, error: 'Категория не найдена или скрыта' } as const;
      }
      if (data.collectionId && !await tx.collection.findUnique({ where: { id: data.collectionId }, select: { id: true } })) {
        return { status: 400, error: 'Коллекция не найдена' } as const;
      }
      const previousUrls = new Set(current.images.map((image) => image.url));
      if (imageUrls?.some((url) => !previousUrls.has(url) && !isPublicBlobUrl(url))) {
        return { status: 400, error: 'Загрузите новые изображения в Vercel Blob' } as const;
      }
      if (imageUrls) await tx.productImage.deleteMany({ where: { productId: id } });
      if (variants) await tx.productVariant.deleteMany({ where: { productId: id } });
      else if (data.basePrice !== undefined || data.compareAtPrice !== undefined) {
        await tx.productVariant.updateMany({
          where: { productId: id },
          data: { price: data.basePrice, compareAtPrice: data.compareAtPrice }
        });
      }

      const product = await tx.product.update({
        where: { id },
        data: {
          ...data,
          images: imageUrls ? { create: imageUrls.map((url, sortOrder) => ({ url, alt: data.name ?? current.name, sortOrder })) } : undefined,
          variants: variants ? { create: variants.map((variant) => ({ ...variant, sku: variant.sku ?? createInternalSku('MZV') })) } : undefined
        },
        select: { id: true, slug: true }
      });
      return { product };
    }, { isolationLevel: 'Serializable' });
    if ('error' in result) return NextResponse.json({ error: result.error }, { status: result.status });
    revalidateCatalog(result.product.slug);
    return NextResponse.json(result.product);
  } catch (error) {
    return adminError(error, notFound, conflict);
  }
}

export async function DELETE(request: Request, { params }: Context) {
  const denied = await guardAdminApi('products-write', request);
  if (denied) return denied;
  const { id } = await params;
  if (!recordIdSchema.safeParse(id).success) return NextResponse.json({ error: notFound }, { status: 404 });
  try {
    const product = await db.product.update({ where: { id }, data: { active: false }, select: { slug: true } });
    revalidateCatalog(product.slug);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return adminError(error, notFound, conflict);
  }
}
