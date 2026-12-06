import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import type { Api } from '../api';
import type { AgentHealth, AgentStep } from '../api/types';
import { AgentTrace } from './AgentTrace';

interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  steps?: AgentStep[];
  isError?: boolean;
}

const SUGGESTIONS = [
  'Show my tasks',
  'Summarize my workload',
  'What should I work on first?',
  'Add a high priority task: prepare demo due 2026-12-31',
];

interface Props {
  api: Api;
  /** Called after each agent reply so the board reflects anything the agent changed. */
  onActionComplete: () => void;
}

export function AgentChat({ api, onActionComplete }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [pending, setPending] = useState(false);
  const [health, setHealth] = useState<AgentHealth | null>(null);
  const [healthFailed, setHealthFailed] = useState(false);
  const nextId = useRef(1);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    api.agentHealth().then(setHealth).catch(() => setHealthFailed(true));
  }, [api]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages, pending]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || pending) return;

    const history = messages
      .filter((m) => !m.isError)
      .slice(-10)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, { id: nextId.current++, role: 'user', text: message }]);
    setInput('');
    setPending(true);
    try {
      const reply = await api.chat(message, history);
      setMessages((prev) => [...prev, { id: nextId.current++, role: 'assistant', text: reply.reply, steps: reply.steps }]);
      onActionComplete();
    } catch (err) {
      const text = err instanceof Error ? err.message : 'Something went wrong';
      setMessages((prev) => [...prev, { id: nextId.current++, role: 'assistant', text, isError: true }]);
    } finally {
      setPending(false);
      inputRef.current?.focus();
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void send(input);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter sends, Shift+Enter inserts a newline. Ignore Enter while an IME is composing.
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send(input);
    }
  }

  return (
    <aside className="chat" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>Task assistant</h2>

      {health?.provider === 'mock' && (
        <p className="notice">
          Demo mode: a scripted offline agent is answering (no API key configured). It runs the same tool-calling loop
          as a real model.
        </p>
      )}
      {health?.provider === 'anthropic' && <p className="notice">Live model: {health.model}</p>}
      {healthFailed && (
        <p className="notice" role="alert">
          The agent service is not reachable.
        </p>
      )}

      <div className="chat-log" role="log" aria-live="polite" aria-relevant="additions" aria-label="Conversation with the task assistant">
        {messages.length === 0 && (
          <div>
            <p className="muted">Ask in plain English. Try:</p>
            <ul className="suggestions">
              {SUGGESTIONS.map((s) => (
                <li key={s}>
                  <button type="button" onClick={() => void send(s)} disabled={pending}>
                    {s}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {messages.map((m) => (
          <div key={m.id} className={`msg msg-${m.role}${m.isError ? ' msg-error' : ''}`}>
            <span className="msg-who">{m.role === 'user' ? 'You' : 'Assistant'}</span>
            <p>{m.text}</p>
            {m.steps && <AgentTrace steps={m.steps} />}
          </div>
        ))}
        {pending && (
          <p role="status" className="muted">
            Assistant is working…
          </p>
        )}
        <div ref={endRef} />
      </div>

      <form onSubmit={onSubmit} className="chat-form">
        <label htmlFor={`${id}-input`} className="visually-hidden">
          Message the task assistant
        </label>
        <textarea
          ref={inputRef}
          id={`${id}-input`}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={onKeyDown}
          rows={2}
          maxLength={2000}
          placeholder="e.g. mark the mobile nav bug as done"
        />
        <button type="submit" className="primary" disabled={pending || !input.trim()}>
          Send
        </button>
      </form>
    </aside>
  );
}
