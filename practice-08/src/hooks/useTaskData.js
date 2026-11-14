import { useEffect, useRef, useState } from 'react';

export function useTaskData({ api, filters }) {
  const [snapshot, setSnapshot] = useState({ tasks: [], categories: [], meta: { total: 0 } });
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const [mutationError, setMutationError] = useState(null);
  const [pending, setPending] = useState(false);
  const [revision, setRevision] = useState(0);
  const mounted = useRef(false);
  const mutation = useRef(null);
  const { q, completed, priority, categoryId } = filters;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      mutation.current?.abort();
    };
  }, []);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setStatus('loading');
    setError(null);
    async function load() {
      try {
        const result = await api.loadInitialData(
          { q, completed, priority, categoryId }, { signal: controller.signal },
        );
        if (!active || controller.signal.aborted) return;
        setSnapshot(result);
        setStatus('ready');
      } catch (cause) {
        if (!active || controller.signal.aborted) return;
        setError(cause);
        setStatus('error');
      }
    }
    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [api, q, completed, priority, categoryId, revision]);

  function refresh() {
    setRevision(previous => previous + 1);
  }

  async function mutate(action) {
    // Ref блокирует повторный вызов немедленно, ещё до рендера pending.
    if (!mounted.current || mutation.current) return false;
    const controller = new AbortController();
    mutation.current = controller;
    setPending(true);
    setMutationError(null);
    try {
      await action({ signal: controller.signal });
      if (!mounted.current || controller.signal.aborted) return false;
      // Результат записи не зависит от результата следующего чтения.
      refresh();
      return true;
    } catch (cause) {
      if (mounted.current && !controller.signal.aborted) setMutationError(cause);
      return false;
    } finally {
      if (mutation.current === controller) {
        mutation.current = null;
        if (mounted.current) setPending(false);
      }
    }
  }

  return {
    snapshot, status, error, mutationError, pending, refresh,
    saveTask: (id, value) => mutate(options => id === null
      ? api.createTask(value, options) : api.updateTask(id, value, options)),
    toggleTask: task => mutate(options => api.setTaskCompleted(task.id, !task.completed, options)),
    deleteTask: id => mutate(options => api.deleteTask(id, options)),
    resetData: () => mutate(options => api.resetDemoData(options)),
  };
}
