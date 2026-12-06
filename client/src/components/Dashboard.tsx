import { useEffect, useState } from 'react';
import type { User } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { useTasks } from '../hooks/useTasks';
import { AgentChat } from './AgentChat';
import { SummaryBar } from './SummaryBar';
import { TaskBoard } from './TaskBoard';
import { TaskForm } from './TaskForm';

export function Dashboard({ user }: { user: User }) {
  const { api, logout } = useAuth();
  const { tasks, summary, loading, error, refresh, create, update, remove } = useTasks(api, logout);
  const [owners, setOwners] = useState<Record<string, string>>({});
  const isAdmin = user.role === 'admin';

  // Admin-only endpoint: the API would answer 403 for a member, so only admins ask.
  useEffect(() => {
    if (!isAdmin) return;
    api
      .listUsers()
      .then(({ users }) => setOwners(Object.fromEntries(users.map((u) => [u.id, u.name]))))
      .catch(() => undefined);
  }, [api, isAdmin]);

  return (
    <>
      <header className="app-header">
        <div>
          <strong className="brand">TaskPilot</strong>
        </div>
        <div className="who">
          <span>
            {user.name} <span className={`badge badge-role-${user.role}`}>{user.role}</span>
          </span>
          <button type="button" onClick={logout}>
            Sign out
          </button>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="layout">
        <div className="board-area">
          <h1 className="page-title">{isAdmin ? 'All tasks' : 'My tasks'}</h1>
          {isAdmin && <p className="muted">Admin view: you can see and edit every member’s tasks.</p>}
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <SummaryBar summary={summary} />
          <TaskForm onCreate={create} />
          {loading ? (
            <p role="status">Loading tasks…</p>
          ) : (
            <TaskBoard
              tasks={tasks}
              ownerNames={isAdmin ? owners : undefined}
              onStatusChange={(id, status) => update(id, { status })}
              onDelete={remove}
            />
          )}
        </div>

        <AgentChat api={api} onActionComplete={refresh} />
      </main>
    </>
  );
}
