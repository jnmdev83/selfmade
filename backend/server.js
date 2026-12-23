import { env } from './config/env.js';
import { createApp } from './app.js';
import { logger } from './utils/logger.js';

const app = createApp();

app.listen(env.port, () => {
  logger.info(
    { port: env.port, env: env.nodeEnv, logLevel: env.logLevel },
    `Practice Desk API listening on http://localhost:${env.port}`
  );
});
