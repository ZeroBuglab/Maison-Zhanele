import { PrismaClient, Role } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { z } from 'zod';

const db = new PrismaClient();

async function main() {
  const email = z.string().trim().email().max(160).safeParse(process.env.SEED_ADMIN_EMAIL);
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!email.success || !password || password.length < 12 || bcrypt.truncates(password)) {
    throw new Error('Set a valid SEED_ADMIN_EMAIL and a SEED_ADMIN_PASSWORD with at least 12 characters and at most 72 UTF-8 bytes.');
  }

  const normalizedEmail = email.data.toLowerCase();
  const existing = await db.user.findUnique({ where: { email: normalizedEmail } });
  if (existing?.role === Role.ADMIN && existing.passwordHash && await bcrypt.compare(password, existing.passwordHash)) return;
  const passwordHash = await bcrypt.hash(password, 12);
  await db.user.upsert({
    where: { email: normalizedEmail },
    update: { role: Role.ADMIN, passwordHash },
    create: { email: normalizedEmail, name: 'Maison Admin', passwordHash, role: Role.ADMIN }
  });
}

main()
  .catch((error) => {
    if (error instanceof Error && error.message.startsWith('Set a valid SEED_ADMIN_EMAIL')) console.error(error.message);
    else console.error('Could not create the administrator. Check DATABASE_URL and the applied Prisma migrations.');
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
