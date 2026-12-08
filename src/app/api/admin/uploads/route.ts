import { randomUUID } from 'node:crypto';
import { put } from '@vercel/blob';
import { NextResponse } from 'next/server';
import { guardAdminApi } from '@/lib/admin-api';
import { isPublicBlobUrl, MAX_PRODUCT_IMAGE_BYTES } from '@/lib/product-images';

export const runtime = 'nodejs';

function detectImageFormat(bytes: Buffer) {
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return { extension: 'jpg', type: 'image/jpeg' };
  if (bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return { extension: 'png', type: 'image/png' };
  if (['GIF87a', 'GIF89a'].includes(bytes.toString('ascii', 0, 6))) return { extension: 'gif', type: 'image/gif' };
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return { extension: 'webp', type: 'image/webp' };
  return null;
}

export async function POST(request: Request) {
  const denied = await guardAdminApi('uploads', request);
  if (denied) return denied;
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  if (!token) return NextResponse.json({ error: 'Хранилище изображений не настроено' }, { status: 503 });
  const tooLarge = { error: 'Максимальный размер изображения — 4 МБ' };
  if (Number(request.headers.get('content-length')) > MAX_PRODUCT_IMAGE_BYTES + 32 * 1024) {
    return NextResponse.json(tooLarge, { status: 413 });
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File) || !file.size) return NextResponse.json({ error: 'Выберите изображение JPG, PNG, GIF или WebP' }, { status: 400 });
  if (file.size > MAX_PRODUCT_IMAGE_BYTES) return NextResponse.json(tooLarge, { status: 413 });

  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    const format = detectImageFormat(bytes);
    if (!format) return NextResponse.json({ error: 'Файл не похож на поддерживаемое изображение' }, { status: 400 });
    const blob = await put(`products/${randomUUID()}.${format.extension}`, bytes, {
      access: 'public',
      contentType: format.type,
      token
    });
    if (!isPublicBlobUrl(blob.url)) throw new Error('Blob returned an unexpected URL');
    return NextResponse.json({ url: blob.url }, { status: 201 });
  } catch (error) {
    const detail = error instanceof Error
      ? `${error.constructor.name}: ${error.message}`.replaceAll(token, '[redacted]')
      : 'Unknown error';
    console.error('Blob upload failed:', detail);
    return NextResponse.json({ error: 'Не удалось сохранить изображение' }, { status: 502 });
  }
}
