import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

if (existsSync('.env')) process.loadEnvFile('.env');

const schema = 'prisma/schema.prisma';
const databaseUrl = URL.parse(process.env.DATABASE_URL?.trim() ?? '');
if (databaseUrl && /^[^.]+-pooler\..+\.neon\.tech$/.test(databaseUrl.hostname)) {
  databaseUrl.hostname = databaseUrl.hostname.replace(/-pooler\./, '.');
  databaseUrl.searchParams.delete('pgbouncer');
}

const directUrl = process.env.DATABASE_URL_UNPOOLED?.trim() || databaseUrl?.href;
export default defineConfig(directUrl
  ? { schema, engine: 'classic', datasource: { url: directUrl } }
  : { schema });
