import dotenv from 'dotenv';
import { resolve } from 'node:path';
import { createAgentApp } from './app';
import { loadAgentConfig } from './config';

dotenv.config({ path: resolve(import.meta.dirname, '../../../.env'), quiet: true });

const config = loadAgentConfig();
const app = createAgentApp(config);

app.listen(config.port, () => {
  const mode = config.anthropicApiKey && !config.forceMock ? `Anthropic (${config.model})` : 'offline mock agent (no API key)';
  console.log(`[agent] listening on http://localhost:${config.port} — LLM: ${mode}`);
});
