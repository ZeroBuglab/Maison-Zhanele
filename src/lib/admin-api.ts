import { Prisma } from '@prisma/client';
import { NextResponse } from 'next/server';
import { hasAdminAccess } from '@/lib/admin-access';
import { enforceAdminRateLimit } from '@/lib/admin-rate-limit';
import { getRequestOrigin } from '@/lib/app-url';

export function adminError(error: unknown, notFound: string, conflict: string) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2025') return NextResponse.json({ error: notFound }, { status: 404 });
    if (error.code === 'P2002' || error.code === 'P2003' || error.code === 'P2034') {
      return NextResponse.json({ error: conflict }, { status: 409 });
    }
  }
  console.error('Admin request failed', error instanceof Error ? error.name : 'Unknown error');
  return NextResponse.json({ error: 'Не удалось выполнить запрос' }, { status: 503 });
}

export async function guardAdminApi(scope: string, request?: Request) {
  try {
    const origin = request?.headers.get('origin');
    if (origin && request) {
      const actual = new URL(request.url);
      if (origin !== (getRequestOrigin(request.headers, actual.protocol) ?? actual.origin)) {
        return NextResponse.json({ error: 'Недостаточно прав' }, { status: 403 });
      }
    }
    if (!await hasAdminAccess()) return NextResponse.json({ error: 'Недостаточно прав' }, { status: 403 });
    const rate = await enforceAdminRateLimit(scope);
    if (!rate.success) return rate.unavailable
      ? NextResponse.json({ error: 'Сервис ограничения запросов недоступен' }, { status: 503 })
      : NextResponse.json({ error: 'Слишком много запросов' }, { status: 429 });
  } catch (error) {
    return adminError(error, '', '');
  }
}
