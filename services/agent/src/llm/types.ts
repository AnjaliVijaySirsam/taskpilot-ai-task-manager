// Message shapes follow the Anthropic Messages API content-block format, which is also a
// convenient provider-neutral representation for tool-calling loops.

export interface TextBlock {
  type: 'text';
  text: string;
}

export interface ToolUseBlock {
  type: 'tool_use';
  id: string;
  name: string;
  input: Record<string, unknown>;
}

export interface ToolResultBlock {
  type: 'tool_result';
  tool_use_id: string;
  content: string;
  is_error?: boolean;
}

export type ContentBlock = TextBlock | ToolUseBlock | ToolResultBlock;

export interface Message {
  role: 'user' | 'assistant';
  content: string | ContentBlock[];
}

export interface ToolDefinition {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
}

export interface CompletionRequest {
  system: string;
  messages: Message[];
  tools: ToolDefinition[];
}

export interface CompletionResponse {
  content: Array<TextBlock | ToolUseBlock>;
  stopReason: 'end_turn' | 'tool_use';
}

/** Anything that can turn a conversation + tool list into the model's next move. */
export interface LLMProvider {
  readonly name: 'anthropic' | 'mock';
  readonly model?: string;
  complete(request: CompletionRequest): Promise<CompletionResponse>;
}

export class LLMError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly body?: string,
  ) {
    super(message);
    this.name = 'LLMError';
  }
}
