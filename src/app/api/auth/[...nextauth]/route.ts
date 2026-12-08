import { NextResponse, NextRequest } from 'next/server';
import { authConfigured, handlers } from '@/auth';
import { getRequestOrigin } from '@/lib/app-url';

function unavailable() {
  return NextResponse.json({ error: 'Авторизация не настроена' }, { status: 503 });
}

function withPublicOrigin(request: NextRequest) {
  if (process.env.AUTH_URL || process.env.NEXTAUTH_URL) return request;
  const origin = getRequestOrigin(request.headers, request.nextUrl.protocol);
  if (!origin || origin === request.nextUrl.origin) return request;
  const url = new URL(origin);
  url.pathname = request.nextUrl.pathname;
  url.search = request.nextUrl.search;
  return new NextRequest(url, request);
}

export function GET(request: NextRequest) {
  return authConfigured ? handlers.GET(withPublicOrigin(request)) : unavailable();
}

export function POST(request: NextRequest) {
  return authConfigured ? handlers.POST(withPublicOrigin(request)) : unavailable();
}
