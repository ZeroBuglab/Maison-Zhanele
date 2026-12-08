import { headers } from 'next/headers';

export function normalizeHttpOrigin(value?: string | null) {
  let cleaned = value?.trim();
  const wrappers: Record<string, string> = { '[': ']', '(': ')', '{': '}', '"': '"', "'": "'", '`': '`' };
  while (cleaned && wrappers[cleaned[0]] && cleaned.endsWith(wrappers[cleaned[0]])) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  if (!cleaned || !/^https?:\/\//i.test(cleaned) || /[\s\\]/.test(cleaned)) return undefined;

  try {
    const url = new URL(cleaned);
    if (url.username || url.password) return undefined;
    return url.origin;
  } catch {
    return undefined;
  }
}

export function isLoopback(origin?: string) {
  return Boolean(origin && ['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname));
}

export function getRequestOrigin(requestHeaders: Headers, defaultProtocol = 'http') {
  const host = requestHeaders.get('x-forwarded-host') ?? requestHeaders.get('host');
  const protocol = (requestHeaders.get('x-forwarded-proto') ?? defaultProtocol).replace(/:$/, '');
  if (host && /^[a-z0-9.:[\]-]+$/i.test(host) && ['http', 'https'].includes(protocol)) {
    return normalizeHttpOrigin(`${protocol}://${host}`);
  }
}

export async function getAppOrigin() {
  return normalizeHttpOrigin(process.env.NEXT_PUBLIC_APP_URL) ?? getRequestOrigin(await headers());
}
