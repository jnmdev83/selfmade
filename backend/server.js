import { env } from './config/env.js';
import { createApp } from './app.js';

const app = createApp();

app.listen(env.port, () => {
  console.info(`Practice Desk API listening on http://localhost:${env.port}`);
});
