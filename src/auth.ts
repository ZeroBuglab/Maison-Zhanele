import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import { PrismaAdapter } from '@auth/prisma-adapter';
import bcrypt from 'bcryptjs';
import { db } from '@/lib/db';
import { enforceRateLimit } from '@/lib/rate-limit';
import { normalizeHttpOrigin } from '@/lib/app-url';
import { z } from 'zod';

// Auth.js also reads these values while building request and action URLs.
for (const key of ['AUTH_URL', 'NEXTAUTH_URL'] as const) {
  const origin = normalizeHttpOrigin(process.env[key]);
  if (origin) process.env[key] = origin;
  else delete process.env[key];
}

export const authConfigured = Boolean(process.env.AUTH_SECRET?.trim() || process.env.NEXTAUTH_SECRET?.trim());
const credentialsSchema = z.object({
  email: z.string().trim().email().max(160).transform((value) => value.toLowerCase()),
  password: z.string().min(1)
});

export const { handlers, signIn, signOut, auth } = NextAuth({
  adapter: PrismaAdapter(db),
  trustHost: true,
  basePath: '/api/auth',
  session: { strategy: 'jwt', maxAge: 60 * 60 * 24 * 30 },
  cookies: { sessionToken: { name: process.env.NODE_ENV === 'production' ? '__Secure-maison.session-token' : 'maison.session-token', options: { httpOnly: true, sameSite: 'strict', path: '/', secure: process.env.NODE_ENV === 'production' } } },
  providers: [Credentials({ credentials: { email: {}, password: {} }, async authorize(credentials, request) {
    const parsed = credentialsSchema.safeParse(credentials);
    if (!parsed.success || bcrypt.truncates(parsed.data.password)) return null;
    const { email, password } = parsed.data;
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? request.headers.get('x-real-ip') ?? 'unknown';
    const [ipRate, accountRate] = await Promise.all([
      enforceRateLimit('auth-ip', ip, 30, '10 m'),
      enforceRateLimit('auth-account', email, 10, '10 m')
    ]);
    if (!ipRate.success || !accountRate.success) return null;
    const user = await db.user.findUnique({ where: { email } });
    if (!user?.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) return null;
    return { id: user.id, email: user.email, name: user.name, role: user.role };
  } })],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
      }
      return token;
    },
    session({ session, token }) {
      session.user.id = token.id ?? token.sub ?? '';
      session.user.role = token.role ?? 'USER';
      return session;
    }
  },
  pages: { signIn: '/login' }
});
