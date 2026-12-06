import dotenv from 'dotenv';
import { resolve } from 'node:path';
import { createApp } from './app';
import { loadApiConfig } from './config';

dotenv.config({ path: resolve(import.meta.dirname, '../../../.env'), quiet: true });

const config = loadApiConfig();
if (config.usingDefaultSecret) {
  console.warn('[api] JWT_SECRET not set — using an insecure development secret.');
}

createApp(config).listen(config.port, () => {
  console.log(`[api] listening on http://localhost:${config.port}`);
});
