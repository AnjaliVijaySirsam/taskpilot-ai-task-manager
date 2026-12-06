import { useId, useRef, useState, type FormEvent } from 'react';
import type { NewTaskInput, Priority } from '../api/types';

export function TaskForm({ onCreate }: { onCreate: (input: NewTaskInput) => Promise<boolean> }) {
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [dueDate, setDueDate] = useState('');
  const [pending, setPending] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const id = useId();

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    const ok = await onCreate({ title, priority, dueDate: dueDate || null });
    setPending(false);
    if (ok) {
      setTitle('');
      setDueDate('');
    }
    titleRef.current?.focus();
  }

  return (
    <form className="task-form" onSubmit={onSubmit} aria-label="Add a task">
      <div className="field grow">
        <label htmlFor={`${id}-title`}>New task</label>
        <input
          ref={titleRef}
          id={`${id}-title`}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={200}
          required
          placeholder="What needs doing?"
        />
      </div>
      <div className="field">
        <label htmlFor={`${id}-priority`}>Priority</label>
        <select id={`${id}-priority`} value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor={`${id}-due`}>Due date</label>
        <input id={`${id}-due`} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
      </div>
      <button type="submit" className="primary" disabled={pending}>
        Add task
      </button>
    </form>
  );
}
