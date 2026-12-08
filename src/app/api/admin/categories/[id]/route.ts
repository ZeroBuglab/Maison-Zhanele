import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { z } from 'zod';
import { adminError, guardAdminApi } from '@/lib/admin-api';
import { revalidateCatalog } from '@/lib/catalog';
import { readJson } from '@/lib/request';
import { recordIdSchema } from '@/lib/validation';

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await guardAdminApi('categories-write', request);
  if (denied) return denied;
  const { id } = await params;
  if (!recordIdSchema.safeParse(id).success) return NextResponse.json({ error: 'Категория не найдена' }, { status: 404 });
  const parsed = z.object({ active: z.boolean() }).safeParse(await readJson(request));
  if (!parsed.success) return NextResponse.json({ error: 'Укажите статус категории' }, { status: 400 });
  try {
    const category = await db.category.update({ where: { id }, data: parsed.data });
    revalidateCatalog();
    return NextResponse.json(category);
  } catch (error) {
    return adminError(error, 'Категория не найдена', 'Данные категории были изменены');
  }
}
