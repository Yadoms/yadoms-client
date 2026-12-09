import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { YadomsConnectionContext } from '@yadoms/shared';
import { PluginTask, pluginsApi } from '@yadoms/domain/plugins';

export interface ExtraQueryTaskState {
  /** Undefined until the server answered to the extra query */
  taskId?: string;
  /** Undefined until we receive some information about the task */
  task?: PluginTask;
}

const MAX_BUFFERED_UPDATES = 50;

/**
 * Follows the tasks created by the extra queries.
 * Task updates are received by websocket (plus one initial request to
 * catch the tasks which were already running or completed when the id was received).
 */
export function useExtraQueryTasks() {
  const connection = useContext(YadomsConnectionContext);
  // The context value changes on every server time tick, avoid resubscribing
  const connectionRef = useRef(connection);
  connectionRef.current = connection;

  const [states, setStates] = useState<Record<string, ExtraQueryTaskState>>({});
  const queryByTaskId = useRef(new Map<string, string>());
  // Updates received before knowing which query they belong to
  const bufferedUpdates = useRef(new Map<string, PluginTask>());

  const applyTask = useCallback((query: string, task: PluginTask) => {
    setStates((previous) =>
      previous[query]?.taskId === task.uuid
        ? { ...previous, [query]: { ...previous[query], task } }
        : previous
    );
  }, []);

  const onTaskUpdate = useCallback(
    (task: PluginTask) => {
      const query = queryByTaskId.current.get(task.uuid);
      if (query !== undefined) {
        applyTask(query, task);
        return;
      }
      const buffer = bufferedUpdates.current;
      buffer.delete(task.uuid);
      buffer.set(task.uuid, task);
      if (buffer.size > MAX_BUFFERED_UPDATES) {
        const oldest = buffer.keys().next().value;
        if (oldest !== undefined) buffer.delete(oldest);
      }
    },
    [applyTask]
  );

  const connected = connection?.connected;
  useEffect(
    () => connectionRef.current?.subscribeToTaskUpdates(onTaskUpdate),
    // Subscribe again once the websocket is created/connected
    [onTaskUpdate, connected]
  );

  /** To call as soon as the extra query is sent */
  const querySent = useCallback((query: string) => {
    setStates((previous) => {
      const previousTaskId = previous[query]?.taskId;
      if (previousTaskId) queryByTaskId.current.delete(previousTaskId);
      return { ...previous, [query]: {} };
    });
  }, []);

  /** To call when the server answered with the task id */
  const taskCreated = useCallback((query: string, taskId: string) => {
    queryByTaskId.current.set(taskId, query);
    setStates((previous) => ({ ...previous, [query]: { taskId } }));

    const buffered = bufferedUpdates.current.get(taskId);
    bufferedUpdates.current.delete(taskId);
    if (buffered) {
      // Order of the updates isn't guaranteed vs the state update above
      setStates((previous) => ({
        ...previous,
        [query]: { taskId, task: buffered },
      }));
    }

    void pluginsApi.getTask(taskId).then((task) => {
      if (!task) return;
      // Don't override a more recent update received from the websocket
      setStates((previous) =>
        previous[query]?.taskId === taskId && !previous[query]?.task
          ? { ...previous, [query]: { taskId, task } }
          : previous
      );
    });
  }, []);

  /** To call if the extra query failed to be sent */
  const querySendFailed = useCallback((query: string) => {
    setStates((previous) => {
      const { [query]: removed, ...others } = previous;
      if (removed?.taskId) queryByTaskId.current.delete(removed.taskId);
      return others;
    });
  }, []);

  return { states, querySent, taskCreated, querySendFailed };
}
