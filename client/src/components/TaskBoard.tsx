import type { Task, TaskStatus } from '../api/types';
import { TaskCard } from './TaskCard';

const COLUMNS: Array<{ status: TaskStatus; label: string }> = [
  { status: 'todo', label: 'To do' },
  { status: 'in_progress', label: 'In progress' },
  { status: 'done', label: 'Done' },
];

interface Props {
  tasks: Task[];
  /** Present for admins only: maps owner id → name so cards can show whose task it is. */
  ownerNames: Record<string, string> | undefined;
  onStatusChange: (id: string, status: TaskStatus) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
}

export function TaskBoard({ tasks, ownerNames, onStatusChange, onDelete }: Props) {
  if (tasks.length === 0) {
    return <p className="muted empty">No tasks yet. Add one above, or ask the assistant.</p>;
  }
  return (
    <div className="columns">
      {COLUMNS.map(({ status, label }) => {
        const items = tasks.filter((t) => t.status === status);
        return (
          <section key={status} className="column" aria-label={`${label}, ${items.length} tasks`}>
            <h2>
              {label} <span className="count">{items.length}</span>
            </h2>
            {items.length === 0 ? (
              <p className="muted">Nothing here.</p>
            ) : (
              <ul>
                {items.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    ownerName={ownerNames?.[task.ownerId]}
                    onStatusChange={onStatusChange}
                    onDelete={onDelete}
                  />
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
