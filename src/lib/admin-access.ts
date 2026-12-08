import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth, authConfigured } from '@/auth';
import { isLoopback, normalizeHttpOrigin } from '@/lib/app-url';
import { db } from '@/lib/db';

export async function getAdminAccess() {
  if (process.env.NODE_ENV === 'development' && process.env.ADMIN_LOCAL_BYPASS === 'true') {
    const request = await headers();
    const host = request.get('host');
    const forwardedHost = request.get('x-forwarded-host') ?? host;
    const origin = request.get('origin');
    if (isLoopback(normalizeHttpOrigin(process.env.NEXT_PUBLIC_APP_URL))
      && isLoopback(normalizeHttpOrigin(`http://${host}`))
      && isLoopback(normalizeHttpOrigin(`http://${forwardedHost}`))
      && (!origin || isLoopback(normalizeHttpOrigin(origin)))) {
      return { user: null };
    }
  }

  const session = authConfigured ? await auth() : null;
  if (!session?.user?.id || !['ADMIN', 'MANAGER'].includes(session.user.role)) return null;
  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { name: true, email: true, role: true }
  });
  return user && ['ADMIN', 'MANAGER'].includes(user.role) ? { user } : null;
}

export async function hasAdminAccess() {
  return Boolean(await getAdminAccess());
}

export async function requireAdminPage(path: string) {
  const access = await getAdminAccess();
  if (!access) redirect(`/login?callbackUrl=${encodeURIComponent(path)}`);
  return access;
}
