import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { categorySchema } from '@/lib/validation';
import { slugify } from '@/lib/utils';
import { adminError, guardAdminApi } from '@/lib/admin-api';
import { revalidateCatalog } from '@/lib/catalog';
import { readJson } from '@/lib/request';

export async function POST(request: Request) {
  const denied = await guardAdminApi('categories-write', request);
  if (denied) return denied;
  const parsed = categorySchema.safeParse(await readJson(request));
  if (!parsed.success) return NextResponse.json({ error: 'Проверьте название категории' }, { status: 400 });
  const { name, slug = slugify(name) } = parsed.data;
  if (!slug) return NextResponse.json({ error: 'Название должно содержать буквы или цифры' }, { status: 400 });
  try {
    const category = await db.category.create({ data: { name, slug } });
    revalidateCatalog();
    return NextResponse.json(category, { status: 201 });
  } catch (error) {
    return adminError(error, 'Категория не найдена', 'Такая категория уже существует');
  }
}
