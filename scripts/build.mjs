import { spawnSync } from 'node:child_process';

const vercelBuild = process.argv.includes('--vercel');
const hasSeedEmail = Boolean(process.env.SEED_ADMIN_EMAIL?.trim());
const hasSeedPassword = Boolean(process.env.SEED_ADMIN_PASSWORD);

if (vercelBuild) {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl || !URL.canParse(databaseUrl) || !/^postgres(?:ql)?:\/\//i.test(databaseUrl)) {
    console.error('Set a valid Neon PostgreSQL DATABASE_URL in the Vercel deployment environment.');
    process.exit(1);
  }
  if (!process.env.AUTH_SECRET?.trim()) {
    console.error('Set AUTH_SECRET in the Vercel deployment environment.');
    process.exit(1);
  }
  if (hasSeedEmail !== hasSeedPassword) {
    console.error('Set both SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD, or leave both unset.');
    process.exit(1);
  }
  process.env.DATABASE_URL = databaseUrl;
}

const steps = [
  ['exec', '--', 'prisma', 'generate'],
  ...(vercelBuild ? [['run', 'db:deploy']] : []),
  ...(vercelBuild && hasSeedEmail ? [['run', 'db:seed']] : []),
  ['exec', '--', 'next', 'build']
];

for (const args of steps) {
  const result = spawnSync(process.execPath, [process.env.npm_execpath, ...args], { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
