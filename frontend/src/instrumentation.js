/**
 * Registers a local-dev-only file log writer on Node.js runtime (`frontend/logs/app.log` & `error.log`).
 * Never runs in browser bundles or Edge runtime; disabled automatically in production (Vercel).
 */
export async function register() {
  if (process.env.NODE_ENV === 'production' || process.env.NEXT_RUNTIME !== 'nodejs') {
    return;
  }

  const [{ default: fs }, { default: path }] = await Promise.all([
    import(/* webpackIgnore: true */ 'node:fs'),
    import(/* webpackIgnore: true */ 'node:path'),
  ]);

  const logsDir = path.join(process.cwd(), 'logs');
  fs.mkdirSync(logsDir, { recursive: true });
  const appLog = path.join(logsDir, 'app.log');
  const errorLog = path.join(logsDir, 'error.log');

  globalThis.__pdFrontendLogWriter = (level, entry) => {
    try {
      const line = `${JSON.stringify(entry)}\n`;
      fs.appendFile(appLog, line, () => {});
      if (level === 'error') {
        fs.appendFile(errorLog, line, () => {});
      }
    } catch {
      // Never crash request handling due to local log disk errors.
    }
  };
}
