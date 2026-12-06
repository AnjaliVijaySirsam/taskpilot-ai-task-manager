import {
  LLMError,
  type CompletionRequest,
  type CompletionResponse,
  type LLMProvider,
  type TextBlock,
  type ToolUseBlock,
} from './types';

interface RawBlock {
  type?: unknown;
  text?: unknown;
  id?: unknown;
  name?: unknown;
  input?: unknown;
}

/** Calls the Anthropic Messages API directly with fetch (no SDK) so the wire format is visible. */
export class AnthropicProvider implements LLMProvider {
  readonly name = 'anthropic' as const;

  constructor(
    private readonly apiKey: string,
    readonly model: string,
    private readonly baseUrl = 'https://api.anthropic.com',
  ) {}

  async complete({ system, messages, tools }: CompletionRequest): Promise<CompletionResponse> {
    const res = await fetch(`${this.baseUrl}/v1/messages`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({ model: this.model, max_tokens: 1024, system, tools, messages }),
      signal: AbortSignal.timeout(30_000),
    });

    if (!res.ok) {
      throw new LLMError(`Anthropic API returned HTTP ${res.status}`, res.status, await res.text().catch(() => ''));
    }

    const data = (await res.json()) as { content?: RawBlock[]; stop_reason?: string };
    const content: Array<TextBlock | ToolUseBlock> = [];
    for (const block of data.content ?? []) {
      if (block.type === 'text' && typeof block.text === 'string') {
        content.push({ type: 'text', text: block.text });
      } else if (
        block.type === 'tool_use' &&
        typeof block.id === 'string' &&
        typeof block.name === 'string' &&
        typeof block.input === 'object' &&
        block.input !== null
      ) {
        content.push({ type: 'tool_use', id: block.id, name: block.name, input: block.input as Record<string, unknown> });
      }
    }
    return { content, stopReason: data.stop_reason === 'tool_use' ? 'tool_use' : 'end_turn' };
  }
}
