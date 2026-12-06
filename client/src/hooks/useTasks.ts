import { useCallback, useEffect, useState } from 'react';
import type { Api, TaskPatch } from '../api';
import { ApiError } from '../api/http';
import type { NewTaskInput, Summary, Task } from '../api/types';

/** Server state for the task board: load, mutate, and re-sync (so summary counts stay correct). */
export function useTasks(api: Api, onAuthError: () => void) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const handleError = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && err.status === 401) onAuthError();
      setError(err instanceof Error ? err.message : 'Something went wrong');
    },
    [onAuthError],
  );

  const refresh = useCallback(async () => {
    try {
      const [list, stats] = await Promise.all([api.listTasks(), api.summary()]);
      setTasks(list.tasks);
      setSummary(stats);
      setError(null);
    } catch (err) {
      handleError(err);
    } finally {
      setLoading(false);
    }
  }, [api, handleError]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  /** Runs a mutation, then refreshes. Resolves true on success so forms know whether to reset. */
  const mutate = useCallback(
    async (action: () => Promise<unknown>): Promise<boolean> => {
      try {
        await action();
        await refresh();
        return true;
      } catch (err) {
        handleError(err);
        return false;
      }
    },
    [refresh, handleError],
  );

  return {
    tasks,
    summary,
    loading,
    error,
    refresh,
    create: (input: NewTaskInput) => mutate(() => api.createTask(input)),
    update: (id: string, patch: TaskPatch) => mutate(() => api.updateTask(id, patch)),
    remove: (id: string) => mutate(() => api.deleteTask(id)),
  };
}
