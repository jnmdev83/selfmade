import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis;

function buildDatasourceUrl() {
  const raw = process.env.DATABASE_URL;
  if (!raw) return undefined;
  try {
    const parsed = new URL(raw);
    const isSupabaseSessionPooler =
      parsed.hostname.includes('pooler.supabase.com') &&
      (parsed.port === '5432' || parsed.port === '');
    if (isSupabaseSessionPooler && !parsed.searchParams.has('connection_limit')) {
      parsed.searchParams.set('connection_limit', '5');
      if (!parsed.searchParams.has('pool_timeout')) {
        parsed.searchParams.set('pool_timeout', '20');
      }
      return parsed.toString();
    }
  } catch {
    return raw;
  }
  return raw;
}

const datasourceUrl = buildDatasourceUrl();

/**
 * Shared PrismaClient singleton for backend services and repositories.
 * Caps pool size on Supabase session-mode pooler (:5432) so requests never hit EMAXCONNSESSION (15).
 */
export const prisma =
  globalForPrisma.__selfmadePrisma ||
  new PrismaClient({
    ...(datasourceUrl ? { datasources: { db: { url: datasourceUrl } } } : {}),
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.__selfmadePrisma = prisma;
}

export default prisma;
