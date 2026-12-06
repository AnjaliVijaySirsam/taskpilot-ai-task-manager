import type { AgentConfig } from '../config';
import { AnthropicProvider } from './anthropic';
import { MockProvider } from './mock';
import type { LLMProvider } from './types';

/** Real LLM when a key is configured; otherwise the scripted offline demo agent. */
export function createProvider(config: AgentConfig): LLMProvider {
  if (config.anthropicApiKey && !config.forceMock) {
    return new AnthropicProvider(config.anthropicApiKey, config.model);
  }
  return new MockProvider();
}
