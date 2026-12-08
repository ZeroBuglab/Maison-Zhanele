'use server';

import { OrderStatus } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { db } from '@/lib/db';
import { revalidateCatalog } from '@/lib/catalog';
import { hasAdminAccess } from '@/lib/admin-access';
import { enforceAdminRateLimit } from '@/lib/admin-rate-limit';
import { recordIdSchema } from '@/lib/validation';

async function guard(scope: string) {
  if (!await hasAdminAccess()) throw new Error('FORBIDDEN');
  if (!(await enforceAdminRateLimit(scope)).success) throw new Error('RATE_LIMITED');
}

export async function softDeleteProduct(id: string) {
  await guard('products-write');
  const product = await db.product.update({
    where: { id: recordIdSchema.parse(id) },
    data: { active: false },
    select: { slug: true }
  });
  revalidateCatalog(product.slug);
}

export async function updateOrderStatus(id: string, input: unknown) {
  await guard('orders-write');
  const status = z.nativeEnum(OrderStatus).parse(input);
  await db.order.update({
    where: { id: recordIdSchema.parse(id) },
    data: {
      status,
      ...(status === 'PAID' ? { paymentStatus: 'PAID' } : {}),
      ...(status === 'SHIPPED' ? { shippingStatus: 'SHIPPED' } : {}),
      ...(status === 'COMPLETED' ? { shippingStatus: 'DELIVERED' } : {})
    }
  });
  revalidatePath('/admin');
}
