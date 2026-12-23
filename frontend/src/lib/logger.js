const IS_PROD = process.env.NODE_ENV === 'production';
const IS_SERVER = typeof window === 'undefined';
const SECRET_KEY_RE = /(password|token|secret|authorization|cookie|apikey|database_url)/i;

function redactValue(value, depth = 0) {
  if (value == null || depth > 3) return value;
  if (value instanceof Error) {
    return { name: value.name, message: value.message, ...(IS_PROD ? {} : { stack: value.stack }) };
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const clean = {};
    for (const [k, v] of Object.entries(value)) {
      clean[k] = SECRET_KEY_RE.test(k) ? '[REDACTED]' : redactValue(v, depth + 1);
    }
    return clean;
  }
  return value;
}

function write(level, msg, meta) {
  if (IS_PROD && !IS_SERVER && (level === 'debug' || level === 'info')) {
    return;
  }
  const safeMeta = meta !== undefined ? redactValue(meta) : undefined;
  const sink =
    level === 'error'
      ? console.error
      : level === 'warn'
        ? console.warn
        : level === 'debug'
          ? console.debug
          : console.info;

  const entry = {
    time: new Date().toISOString(),
    level,
    app: 'frontend',
    msg,
    ...(safeMeta !== undefined ? { meta: safeMeta } : {}),
  };

  if (IS_PROD && IS_SERVER) {
    sink(JSON.stringify(entry));
    return;
  }

  if (IS_SERVER && typeof globalThis.__pdFrontendLogWriter === 'function') {
    globalThis.__pdFrontendLogWriter(level, entry);
  }

  const ts = new Date().toTimeString().slice(0, 8);
  const tag = `[${ts}] ${level.toUpperCase()} (frontend): ${msg}`;
  if (safeMeta !== undefined) {
    sink(tag, safeMeta);
  } else {
    sink(tag);
  }
}

/**
 * Lightweight isomorphic logger for Next.js Server Components, Route Handlers,
 * Edge middleware, and Client Components. Zero bundle bloat, auto-redacts secrets.
 */
export const logger = {
  debug: (msg, meta) => write('debug', msg, meta),
  info: (msg, meta) => write('info', msg, meta),
  warn: (msg, meta) => write('warn', msg, meta),
  error: (msg, meta) => write('error', msg, meta),
};
