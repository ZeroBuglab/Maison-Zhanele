import { headers } from 'next/headers';

export async function getClientIdentifier() {
  const h = await headers();
  return h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? h.get('x-real-ip') ?? 'unknown';
}

export async function readJson(request: Request): Promise<unknown> {
  return request.json().catch(() => null);
}
