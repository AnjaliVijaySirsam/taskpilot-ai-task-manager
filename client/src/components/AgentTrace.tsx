import type { AgentStep } from '../api/types';

function preview(value: unknown, max = 360): string {
  const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

/** Shows what the agent actually did: which tools it called, with what arguments, and what came back. */
export function AgentTrace({ steps }: { steps: AgentStep[] }) {
  if (steps.length === 0) return null;
  const toolCalls = steps.filter((s) => s.kind === 'tool').length;

  return (
    <details className="trace">
      <summary>
        Agent steps ({toolCalls} tool {toolCalls === 1 ? 'call' : 'calls'})
      </summary>
      <ol>
        {steps.map((step, index) =>
          step.kind === 'thought' ? (
            <li key={index} className="trace-thought">
              {step.text}
            </li>
          ) : (
            <li key={index}>
              <code>
                {step.name}({preview(step.input, 120)})
              </code>
              <span className={step.isError ? 'trace-status error' : 'trace-status'}>{step.isError ? ' failed' : ' ok'}</span>
              <pre>{preview(step.output)}</pre>
            </li>
          ),
        )}
      </ol>
    </details>
  );
}
