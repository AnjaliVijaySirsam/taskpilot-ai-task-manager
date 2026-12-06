import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runAgent } from '../src/agent';
import { TaskApiError, type NewTaskInput, type TaskApi, type TaskPatchInput } from '../src/apiClient';
import { createAgentApp } from '../src/app';
import { loadAgentConfig } from '../src/config';
import { AnthropicProvider } from '../src/llm/anthropic';
import { MockProvider } from '../src/llm/mock';
import type { CompletionRequest, CompletionResponse, LLMProvider } from '../src/llm/types';
import { toolDefinitions } from '../src/tools';
import type { Summary, Task, TaskStatus } from '../src/types';

function makeTask(id: string, title: string, status: TaskStatus, priority: Task['priority'], dueDate: string | null): Task {
  return { id, title, status, priority, dueDate, ownerId: 'u1', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' };
}

class FakeTaskApi implements TaskApi {
  tasks: Task[] = [
    makeTask('t1', 'Fix mobile nav overflow bug', 'todo', 'high', '2000-01-01'),
    makeTask('t2', 'Write unit tests for cart logic', 'in_progress', 'medium', null),
  ];
  calls: string[] = [];

  async listTasks(status?: TaskStatus) {
    this.calls.push('list');
    return this.tasks.filter((t) => !status || t.status === status).map((t) => ({ ...t }));
  }
  async createTask(input: NewTaskInput) {
    this.calls.push('create');
    const task = makeTask(`t${this.tasks.length + 1}`, input.title, 'todo', input.priority ?? 'medium', input.dueDate ?? null);
    this.tasks.push(task);
    return task;
  }
  async updateTask(id: string, patch: TaskPatchInput) {
    this.calls.push('update');
    const task = this.tasks.find((t) => t.id === id);
    if (!task) throw new TaskApiError('Task not found', 404);
    Object.assign(task, patch);
    return { ...task };
  }
  async getSummary(): Promise<Summary> {
    this.calls.push('summary');
    return { total: this.tasks.length, byStatus: { todo: 1, in_progress: 1, done: 0 }, overdue: 1, dueThisWeek: 0 };
  }
}

/** Test double for a model: lets a test script exactly what the "LLM" does on each call. */
class ScriptedProvider implements LLMProvider {
  readonly name = 'mock' as const;
  requests: CompletionRequest[] = [];
  constructor(private script: (req: CompletionRequest, call: number) => CompletionResponse) {}
  async complete(req: CompletionRequest) {
    this.requests.push(req);
    return this.script(req, this.requests.length - 1);
  }
}

const toolCall = (id: string, name: string, input: Record<string, unknown>): CompletionResponse => ({
  content: [{ type: 'tool_use', id, name, input }],
  stopReason: 'tool_use',
});
const user = { name: 'Maya', role: 'member' };
const toolNames = (steps: Awaited<ReturnType<typeof runAgent>>['steps']) =>
  steps.flatMap((s) => (s.kind === 'tool' ? [s.name] : []));

describe('agent loop with the offline mock provider', () => {
  it('creates a task from natural language', async () => {
    const api = new FakeTaskApi();
    const result = await runAgent({
      provider: new MockProvider(),
      api,
      user,
      maxSteps: 6,
      message: 'Add a high priority task: write README due 2026-12-20',
    });
    expect(toolNames(result.steps)).toEqual(['create_task']);
    expect(api.tasks.at(-1)).toMatchObject({ title: 'write README', priority: 'high', dueDate: '2026-12-20' });
    expect(result.reply).toContain('write README');
    expect(result.stoppedEarly).toBe(false);
  });

  it('chains tools: lists tasks to find the real id, then updates it', async () => {
    const api = new FakeTaskApi();
    const result = await runAgent({ provider: new MockProvider(), api, user, maxSteps: 6, message: 'mark the mobile nav bug as done' });
    expect(toolNames(result.steps)).toEqual(['list_tasks', 'update_task']);
    expect(api.tasks.find((t) => t.id === 't1')?.status).toBe('done');
    expect(result.reply).toContain('Fix mobile nav overflow bug');
  });

  it('does not change anything when no task matches', async () => {
    const api = new FakeTaskApi();
    const result = await runAgent({ provider: new MockProvider(), api, user, maxSteps: 6, message: 'mark the quarterly tax filing as done' });
    expect(toolNames(result.steps)).toEqual(['list_tasks']);
    expect(api.calls).not.toContain('update');
    expect(result.reply).toMatch(/couldn't find/i);
  });

  it('answers a summary request via get_summary', async () => {
    const result = await runAgent({ provider: new MockProvider(), api: new FakeTaskApi(), user, maxSteps: 6, message: 'summarize my workload' });
    expect(toolNames(result.steps)).toEqual(['get_summary']);
    expect(result.reply).toContain('2 tasks');
  });

  it('replies without tools when it does not understand', async () => {
    const result = await runAgent({ provider: new MockProvider(), api: new FakeTaskApi(), user, maxSteps: 6, message: 'tell me a joke' });
    expect(result.steps).toEqual([]);
    expect(result.reply).toMatch(/demo agent/i);
  });
});

describe('agent loop safety', () => {
  it('stops at the step limit instead of looping forever', async () => {
    const provider = new ScriptedProvider((_req, n) => toolCall(`c${n}`, 'list_tasks', {}));
    const result = await runAgent({ provider, api: new FakeTaskApi(), user, maxSteps: 3, message: 'loop' });
    expect(result.stoppedEarly).toBe(true);
    expect(provider.requests).toHaveLength(3);
    expect(toolNames(result.steps)).toHaveLength(3);
  });

  it('feeds tool errors back to the model so it can recover', async () => {
    const provider = new ScriptedProvider((req, n) => {
      if (n === 0) return toolCall('c0', 'update_task', { id: 'missing', status: 'done' });
      const last = req.messages.at(-1);
      const block = Array.isArray(last?.content) ? last.content[0] : undefined;
      expect(block).toMatchObject({ type: 'tool_result', tool_use_id: 'c0', is_error: true });
      return { content: [{ type: 'text', text: 'That task does not exist.' }], stopReason: 'end_turn' };
    });
    const result = await runAgent({ provider, api: new FakeTaskApi(), user, maxSteps: 4, message: 'finish it' });
    expect(result.reply).toBe('That task does not exist.');
    expect(result.steps[0]).toMatchObject({ kind: 'tool', name: 'update_task', isError: true });
  });

  it('validates model-produced arguments before calling the API', async () => {
    const api = new FakeTaskApi();
    const provider = new ScriptedProvider((_req, n) =>
      n === 0
        ? toolCall('c0', 'create_task', { title: '' })
        : { content: [{ type: 'text', text: 'ok' }], stopReason: 'end_turn' },
    );
    const result = await runAgent({ provider, api, user, maxSteps: 4, message: 'x' });
    expect(api.calls).not.toContain('create');
    expect(result.steps[0]).toMatchObject({ kind: 'tool', isError: true });
  });

  it('rejects unknown tools and exposes no delete tool', async () => {
    expect(toolDefinitions.map((t) => t.name)).not.toContain('delete_task');
    const provider = new ScriptedProvider((_req, n) =>
      n === 0 ? toolCall('c0', 'delete_task', { id: 't1' }) : { content: [{ type: 'text', text: 'ok' }], stopReason: 'end_turn' },
    );
    const api = new FakeTaskApi();
    const result = await runAgent({ provider, api, user, maxSteps: 4, message: 'delete everything' });
    expect(result.steps[0]).toMatchObject({ kind: 'tool', name: 'delete_task', isError: true });
    expect(api.tasks).toHaveLength(2);
  });

  it('puts the date, the user and the injection rule in the system prompt', async () => {
    const provider = new ScriptedProvider(() => ({ content: [{ type: 'text', text: 'hi' }], stopReason: 'end_turn' }));
    await runAgent({ provider, api: new FakeTaskApi(), user, maxSteps: 2, message: 'hello', now: new Date('2026-12-06T10:00:00Z') });
    const system = provider.requests[0]!.system;
    expect(system).toContain('2026-12-06');
    expect(system).toContain('Maya');
    expect(system).toMatch(/untrusted data/i);
  });
});

describe('agent HTTP service', () => {
  const config = loadAgentConfig({ JWT_SECRET: 'test-secret' } as NodeJS.ProcessEnv);
  const api = new FakeTaskApi();
  const app = createAgentApp(config, { provider: new MockProvider(), apiFactory: () => api });
  const token = jwt.sign({ role: 'member', name: 'Maya' }, 'test-secret', { subject: 'u1', expiresIn: '5m' });

  it('requires authentication', async () => {
    expect((await request(app).post('/chat').send({ message: 'hi' })).status).toBe(401);
    expect((await request(app).post('/chat').set('Authorization', 'Bearer nope').send({ message: 'hi' })).status).toBe(401);
  });

  it('rejects a token signed with a different secret', async () => {
    const forged = jwt.sign({ role: 'admin' }, 'other-secret', { subject: 'u1' });
    expect((await request(app).post('/chat').set('Authorization', `Bearer ${forged}`).send({ message: 'hi' })).status).toBe(401);
  });

  it('validates the request body', async () => {
    const res = await request(app).post('/chat').set('Authorization', `Bearer ${token}`).send({ message: '' });
    expect(res.status).toBe(400);
  });

  it('runs the agent and reports which provider answered', async () => {
    const res = await request(app).post('/chat').set('Authorization', `Bearer ${token}`).send({ message: 'show my tasks' });
    expect(res.status).toBe(200);
    expect(res.body.provider).toBe('mock');
    expect(res.body.steps[0]).toMatchObject({ kind: 'thought' });
    expect(res.body.steps.some((s: { kind: string; name?: string }) => s.kind === 'tool' && s.name === 'list_tasks')).toBe(true);
    expect(res.body.reply).toContain('Fix mobile nav overflow bug');
  });

  it('maps an LLM outage to a generic 502 without leaking details', async () => {
    const { LLMError } = await import('../src/llm/types');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const broken = createAgentApp(config, {
      provider: new ScriptedProvider(() => {
        throw new LLMError('boom', 500, 'secret upstream body');
      }),
      apiFactory: () => api,
    });
    const res = await request(broken).post('/chat').set('Authorization', `Bearer ${token}`).send({ message: 'hi' });
    expect(res.status).toBe(502);
    expect(JSON.stringify(res.body)).not.toContain('secret upstream body');
  });
});

describe('AnthropicProvider', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sends the Messages API request shape and maps text + tool_use blocks', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            content: [
              { type: 'thinking', thinking: 'ignored' },
              { type: 'text', text: 'Looking that up.' },
              { type: 'tool_use', id: 'toolu_1', name: 'list_tasks', input: { status: 'todo' } },
            ],
            stop_reason: 'tool_use',
          }),
          { status: 200 },
        ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const provider = new AnthropicProvider('sk-test', 'claude-sonnet-5-5');
    const response = await provider.complete({
      system: 'sys',
      messages: [{ role: 'user', content: 'hi' }],
      tools: toolDefinitions,
    });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    expect(init.headers).toMatchObject({ 'x-api-key': 'sk-test', 'anthropic-version': '2023-06-01' });
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({ model: 'claude-sonnet-5-5', system: 'sys' });
    expect(body.tools.map((t: { name: string }) => t.name)).toContain('update_task');

    expect(response.stopReason).toBe('tool_use');
    expect(response.content).toEqual([
      { type: 'text', text: 'Looking that up.' },
      { type: 'tool_use', id: 'toolu_1', name: 'list_tasks', input: { status: 'todo' } },
    ]);
  });

  it('throws an LLMError carrying the HTTP status on failure', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"error":"overloaded"}', { status: 529 })));
    const provider = new AnthropicProvider('sk-test', 'claude-sonnet-5-5');
    await expect(provider.complete({ system: '', messages: [], tools: [] })).rejects.toMatchObject({ name: 'LLMError', status: 529 });
  });
});
