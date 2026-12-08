import type { Prisma } from '@prisma/client';
import { revalidatePath } from 'next/cache';

export const publicProductFilter = { active: true, category: { active: true } } satisfies Prisma.ProductWhereInput;

export const productCardInclude = {
  images: { orderBy: { sortOrder: 'asc' }, take: 1 },
  variants: { where: { active: true }, orderBy: { price: 'asc' } }
} satisfies Prisma.ProductInclude;

export function catalogSearchFilter(q?: string): Prisma.ProductWhereInput {
  return q ? { OR: [
    { name: { contains: q, mode: 'insensitive' } },
    { sku: { contains: q, mode: 'insensitive' } }
  ] } : {};
}

export function revalidateCatalog(slug?: string) {
  for (const path of ['/', '/catalog', '/admin', '/admin/products']) revalidatePath(path);
  if (slug) revalidatePath(`/product/${slug}`);
  else revalidatePath('/product/[slug]', 'page');
}
