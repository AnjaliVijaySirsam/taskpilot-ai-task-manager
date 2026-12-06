import type {
  CompletionRequest,
  CompletionResponse,
  ContentBlock,
  LLMProvider,
  Message,
} from './types';

/**
 * Offline stand-in for an LLM so the demo works with no API key.
 *
 * It is NOT a model: it matches a handful of phrasings with regexes and emits the same
 * tool_use / end_turn responses a real model would, so the agent loop, tool execution,
 * authorization and UI trace are exercised end to end. The UI labels it clearly as a demo agent.
 */

type Status = 'todo' | 'in_progress' | 'done';
type Priority = 'low' | 'medium' | 'high';

interface TaskLike {
  id: string;
  title: string;
  status: string;
  priority: string;
  dueDate: string | null;
}

type Intent =
  | { kind: 'create'; title: string; priority?: Priority; dueDate?: string }
  | { kind: 'update'; fragment: string; status: Status }
  | { kind: 'summary' }
  | { kind: 'plan' }
  | { kind: 'list'; status?: Status; overdueOnly: boolean }
  | { kind: 'help' };

interface ToolResult {
  name: string;
  data: Record<string, any>;
  isError: boolean;
}

const STATUS_LABEL: Record<Status, string> = { todo: 'to do', in_progress: 'in progress', done: 'done' };
const PRIORITY_WEIGHT: Record<string, number> = { high: 0, medium: 1, low: 2 };

function statusFrom(word: string): Status {
  const w = word.toLowerCase();
  if (w.includes('progress')) return 'in_progress';
  if (/to[\s-]?do/.test(w)) return 'todo';
  return 'done';
}

function cleanFragment(raw: string): string {
  return raw
    .replace(/^(?:the|my)\s+/i, '')
    .replace(/\s+task$/i, '')
    .replace(/^["'“]|["'”]$/g, '')
    .trim();
}

function parseIntent(raw: string): Intent {
  const text = raw.trim().replace(/\s+/g, ' ');

  const update = text.match(
    /^(?:please\s+)?(?:mark|set|move)\s+(.+?)\s+(?:as\s+|to\s+)?(done|completed?|in[ _-]progress|to[ -]?do|todo)\W*$/i,
  );
  if (update?.[1] && update[2]) {
    return { kind: 'update', fragment: cleanFragment(update[1]), status: statusFrom(update[2]) };
  }
  const finish = text.match(/^(?:please\s+)?(?:complete|finish)\s+(.+?)\W*$/i);
  if (finish?.[1]) return { kind: 'update', fragment: cleanFragment(finish[1]), status: 'done' };

  const create = text.match(
    /^(?:please\s+)?(?:add|create)\s+(?:a\s+|an\s+)?(?:(high|medium|low)[\s-]priority\s+)?(?:new\s+)?(?:task\b)?\s*[:-]?\s*(.+)$/i,
  );
  if (create?.[2]) {
    let title = create[2].trim();
    let dueDate: string | undefined;
    const due = title.match(/\s+(?:due|by)\s+(\d{4}-\d{2}-\d{2})\W*$/i);
    if (due?.[1] && due.index !== undefined) {
      dueDate = due[1];
      title = title.slice(0, due.index).trim();
    }
    title = title.replace(/^(?:called|named|to|for)\s+/i, '').replace(/\.+$/, '').trim();
    if (title && !/^task$/i.test(title)) {
      const priority = create[1]?.toLowerCase() as Priority | undefined;
      return { kind: 'create', title, ...(priority && { priority }), ...(dueDate && { dueDate }) };
    }
    return { kind: 'help' };
  }

  if (/\b(?:summar(?:y|ize|ise)|overview|workload|how am i doing|status report)\b/i.test(text)) {
    return { kind: 'summary' };
  }
  if (/\b(?:prioriti[sz]e|plan my|what should i|focus on)\b/i.test(text)) return { kind: 'plan' };

  if (
    /\b(?:show|list|what|which|see|view|display)\b.*\b(?:tasks?|to-?dos?|work)\b|\bmy tasks\b|\boverdue\b|\bto-?dos?\b/i.test(text)
  ) {
    const status: Status | undefined = /in[\s_-]?progress/i.test(text)
      ? 'in_progress'
      : /\b(?:done|completed)\b/i.test(text)
        ? 'done'
        : /\bto-?do\b|\btodo\b/i.test(text)
          ? 'todo'
          : undefined;
    return { kind: 'list', ...(status && { status }), overdueOnly: /\boverdue\b/i.test(text) };
  }
  return { kind: 'help' };
}

function blocksOf(message: Message): ContentBlock[] {
  return typeof message.content === 'string' ? [{ type: 'text', text: message.content }] : message.content;
}

/** The "turn" is everything since the latest user message that contains text (not just tool results). */
function readTurn(messages: Message[]): { prompt: string; results: ToolResult[] } {
  let start = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]!;
    if (m.role === 'user' && blocksOf(m).some((b) => b.type === 'text')) {
      start = i;
      break;
    }
  }
  const prompt =
    start >= 0
      ? blocksOf(messages[start]!)
          .flatMap((b) => (b.type === 'text' ? [b.text] : []))
          .join(' ')
      : '';

  const names = new Map<string, string>();
  const results: ToolResult[] = [];
  for (const message of messages.slice(start + 1)) {
    for (const block of blocksOf(message)) {
      if (block.type === 'tool_use') names.set(block.id, block.name);
      if (block.type === 'tool_result') {
        let data: Record<string, any> = {};
        try {
          data = JSON.parse(block.content);
        } catch {
          data = { error: block.content };
        }
        results.push({ name: names.get(block.tool_use_id) ?? 'unknown', data, isError: block.is_error === true });
      }
    }
  }
  return { prompt, results };
}

const today = () => new Date().toISOString().slice(0, 10);

function describeTask(t: TaskLike): string {
  const status = STATUS_LABEL[t.status as Status] ?? t.status;
  return `• ${t.title} — ${status}, ${t.priority} priority${t.dueDate ? `, due ${t.dueDate}` : ''}`;
}

function findBest(tasks: TaskLike[], fragment: string): TaskLike | undefined {
  const needle = fragment.toLowerCase();
  const stop = new Set(['the', 'task', 'my', 'and', 'for', 'a', 'an']);
  const tokens = needle.split(/\W+/).filter((t) => t.length > 1 && !stop.has(t));
  let best: TaskLike | undefined;
  let bestScore = 0;
  for (const task of tasks) {
    const title = task.title.toLowerCase();
    const score = title.includes(needle)
      ? 2
      : tokens.length
        ? tokens.filter((t) => title.includes(t)).length / tokens.length
        : 0;
    if (score > bestScore) {
      best = task;
      bestScore = score;
    }
  }
  return bestScore >= 0.5 ? best : undefined;
}

export class MockProvider implements LLMProvider {
  readonly name = 'mock' as const;

  async complete({ messages }: CompletionRequest): Promise<CompletionResponse> {
    const { prompt, results } = readTurn(messages);
    const intent = parseIntent(prompt);
    const step = results.length;

    const call = (thought: string, name: string, input: Record<string, unknown>): CompletionResponse => ({
      content: [
        { type: 'text', text: thought },
        { type: 'tool_use', id: `mock_${step + 1}`, name, input },
      ],
      stopReason: 'tool_use',
    });
    const say = (text: string): CompletionResponse => ({ content: [{ type: 'text', text }], stopReason: 'end_turn' });
    const failed = results.find((r) => r.isError);
    if (failed) return say(`That didn't work: ${failed.data.error ?? 'unknown error'}`);

    switch (intent.kind) {
      case 'create': {
        if (step === 0) {
          const { title, priority, dueDate } = intent;
          return call('Creating that task for you.', 'create_task', {
            title,
            ...(priority && { priority }),
            ...(dueDate && { dueDate }),
          });
        }
        const t = results[0]!.data.task as TaskLike;
        return say(`Done — I added "${t.title}" (${t.priority} priority${t.dueDate ? `, due ${t.dueDate}` : ''}).`);
      }

      case 'update': {
        if (step === 0) return call('Let me look at your tasks to find the right one.', 'list_tasks', {});
        if (step === 1) {
          const tasks = (results[0]!.data.tasks ?? []) as TaskLike[];
          const match = findBest(tasks, intent.fragment);
          if (!match) {
            const known = tasks.map((t) => `"${t.title}"`).join(', ');
            return say(`I couldn't find a task matching "${intent.fragment}".${known ? ` Your tasks: ${known}.` : ''}`);
          }
          return call(`Found "${match.title}" — updating its status.`, 'update_task', {
            id: match.id,
            status: intent.status,
          });
        }
        const t = results[1]!.data.task as TaskLike;
        return say(`Marked "${t.title}" as ${STATUS_LABEL[intent.status]}.`);
      }

      case 'summary': {
        if (step === 0) return call('Pulling your task summary.', 'get_summary', {});
        const s = results[0]!.data;
        const by = s.byStatus ?? {};
        return say(
          `You have ${s.total} tasks: ${by.todo ?? 0} to do, ${by.in_progress ?? 0} in progress, ${by.done ?? 0} done. ` +
            `${s.overdue} overdue and ${s.dueThisWeek} due in the next 7 days.`,
        );
      }

      case 'plan': {
        if (step === 0) return call('Let me review your open tasks first.', 'list_tasks', {});
        const now = today();
        const open = ((results[0]!.data.tasks ?? []) as TaskLike[])
          .filter((t) => t.status !== 'done')
          .sort((a, b) => {
            const overdueA = a.dueDate && a.dueDate < now ? 0 : 1;
            const overdueB = b.dueDate && b.dueDate < now ? 0 : 1;
            return (
              overdueA - overdueB ||
              (PRIORITY_WEIGHT[a.priority] ?? 3) - (PRIORITY_WEIGHT[b.priority] ?? 3) ||
              (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')
            );
          })
          .slice(0, 3);
        if (!open.length) return say('Nothing is open right now — you are all caught up.');
        return say(`Here is what I would tackle first (overdue, then priority, then due date):\n${open.map(describeTask).join('\n')}`);
      }

      case 'list': {
        if (step === 0) {
          return call('Looking up your tasks.', 'list_tasks', intent.status ? { status: intent.status } : {});
        }
        const now = today();
        let tasks = (results[0]!.data.tasks ?? []) as TaskLike[];
        if (intent.overdueOnly) tasks = tasks.filter((t) => t.status !== 'done' && t.dueDate && t.dueDate < now);
        if (!tasks.length) return say(intent.overdueOnly ? 'Nothing is overdue.' : 'No tasks found.');
        return say(`${intent.overdueOnly ? 'Overdue' : 'Your'} tasks (${tasks.length}):\n${tasks.map(describeTask).join('\n')}`);
      }

      default:
        return say(
          'I am TaskPilot’s offline demo agent. Try: “show my tasks”, “add a high priority task: write README due 2026-12-20”, ' +
            '“mark the mobile nav bug as done”, “summarize my workload”, or “what should I work on first?”.',
        );
    }
  }
}
