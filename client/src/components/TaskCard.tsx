import { useId } from 'react';
import type { Task, TaskStatus } from '../api/types';

interface Props {
  task: Task;
  ownerName: string | undefined;
  onStatusChange: (id: string, status: TaskStatus) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
}

function formatDate(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function TaskCard({ task, ownerName, onStatusChange, onDelete }: Props) {
  const id = useId();
  const overdue = task.status !== 'done' && task.dueDate !== null && task.dueDate < new Date().toISOString().slice(0, 10);

  return (
    <li className="card">
      <div className="card-head">
        <span className="card-title">{task.title}</span>
        <span className={`badge badge-${task.priority}`}>{task.priority}</span>
      </div>

      <div className="meta">
        {task.dueDate && (
          <span className={overdue ? 'overdue' : undefined}>
            {overdue ? 'Overdue — was due ' : 'Due '}
            {formatDate(task.dueDate)}
          </span>
        )}
        {ownerName && <span>Owner: {ownerName}</span>}
      </div>

      <div className="actions">
        <label htmlFor={id}>
          <span className="visually-hidden">Status for {task.title}</span>
          <span aria-hidden="true">Status</span>
        </label>
        <select id={id} value={task.status} onChange={(e) => void onStatusChange(task.id, e.target.value as TaskStatus)}>
          <option value="todo">To do</option>
          <option value="in_progress">In progress</option>
          <option value="done">Done</option>
        </select>
        <button
          type="button"
          className="danger"
          aria-label={`Delete task: ${task.title}`}
          onClick={() => {
            if (window.confirm(`Delete “${task.title}”?`)) void onDelete(task.id);
          }}
        >
          Delete
        </button>
      </div>
    </li>
  );
}
