import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { TaskUpdate, YadomsConnectionContext } from '@yadoms/shared';
import { maintenanceApi } from './maintenance-api';

interface UseMaintenanceTaskOptions {
  onSuccess?: (task: TaskUpdate) => void;
  onError?: (task: TaskUpdate) => void;
}

function isTerminalSuccess(status?: string): boolean {
  return status?.toLowerCase() === 'success';
}

function isTerminalError(status?: string): boolean {
  const normalized = status?.toLowerCase();
  return (
    normalized === 'fail' || normalized === 'error' || normalized === 'canceled'
  );
}

export function useMaintenanceTask(options: UseMaintenanceTaskOptions = {}) {
  const connection = useContext(YadomsConnectionContext);
  const connectionRef = useRef(connection);
  connectionRef.current = connection;

  const optionsRef = useRef(options);
  optionsRef.current = options;

  const [taskId, setTaskId] = useState<string | undefined>();
  const [task, setTask] = useState<TaskUpdate | undefined>();
  const activeTaskIdRef = useRef<string | undefined>();
  const handledTerminalRef = useRef<Set<string>>(new Set());

  const handleTaskUpdate = useCallback((incoming: TaskUpdate) => {
    if (incoming.uuid !== activeTaskIdRef.current) return;
    setTask(incoming);

    if (handledTerminalRef.current.has(incoming.uuid)) return;

    if (isTerminalSuccess(incoming.status)) {
      handledTerminalRef.current.add(incoming.uuid);
      optionsRef.current.onSuccess?.(incoming);
    } else if (isTerminalError(incoming.status)) {
      handledTerminalRef.current.add(incoming.uuid);
      optionsRef.current.onError?.(incoming);
    }
  }, []);

  const connected = connection?.connected;
  useEffect(
    () => connectionRef.current?.subscribeToTaskUpdates(handleTaskUpdate),
    [handleTaskUpdate, connected]
  );

  const startTracking = useCallback(
    (newTaskId: string) => {
      if (activeTaskIdRef.current === newTaskId) return;
      activeTaskIdRef.current = newTaskId;
      setTaskId(newTaskId);
      setTask(undefined);

      void maintenanceApi.getTask(newTaskId).then((fetched) => {
        if (!fetched || activeTaskIdRef.current !== newTaskId) return;
        handleTaskUpdate(fetched);
      });
    },
    [handleTaskUpdate]
  );

  const reset = useCallback(() => {
    activeTaskIdRef.current = undefined;
    setTaskId(undefined);
    setTask(undefined);
  }, []);

  const isInProgress = Boolean(
    taskId &&
      (!task ||
        (!isTerminalSuccess(task.status) && !isTerminalError(task.status)))
  );

  return {
    taskId,
    task,
    isInProgress,
    startTracking,
    reset,
  };
}
