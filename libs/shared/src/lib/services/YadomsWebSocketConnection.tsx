import {
  createContext,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { axiosInstance } from '../http/axios-instance';
import { parseYadomsDate } from '../yadoms-utils';
import { syncServerTime, updateServerTimeOffset } from './server-time';

export interface Acquisition {
  date: Date;
  keyword: number;
  value: string;
}

export interface AcquisitionListener {
  uuid: string;
  onReceived(newAcquisition: Acquisition): void;
}

export interface TaskUpdate {
  uuid: string;
  name?: string;
  taskType?: string;
  /** From 0 to 100 */
  progression?: number;
  message?: string;
  status?: string;
}

export type BlockingTaskType = 'restoreBackup' | 'common:yadoms.update';

export interface BlockingTaskState {
  taskType: BlockingTaskType;
  phase: 'running' | 'restarting';
  task: TaskUpdate;
}

function isBlockingTaskType(taskType?: string): taskType is BlockingTaskType {
  return taskType === 'restoreBackup' || taskType === 'common:yadoms.update';
}

function isTaskFailed(status?: string): boolean {
  const normalized = status?.toLowerCase();
  return (
    normalized === 'fail' || normalized === 'error' || normalized === 'canceled'
  );
}

function isTaskSucceeded(status?: string): boolean {
  return status?.toLowerCase() === 'success';
}

export type TaskUpdateListener = (task: TaskUpdate) => void;

const RECONNECT_DELAY_MS = 5000;

class YadomsWebSocketConnection {
  private _ws!: WebSocket;
  private _connected = false;
  private _closed = false;
  private _reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  private _acquisitionsListeners = new Map<number, AcquisitionListener[]>();
  private _taskUpdateListeners = new Set<TaskUpdateListener>();

  constructor() {
    window.addEventListener('languagechange', this.onLanguageChange);
    this.connect();
  }

  close() {
    this._closed = true;
    window.removeEventListener('languagechange', this.onLanguageChange);
    clearTimeout(this._reconnectTimer);
    this._ws.close();
  }

  private connect() {
    this._ws = new WebSocket('ws://127.0.0.1:8080/ws/v2'); //TODO rendre URL dynamique

    this._ws.onopen = () => {
      this._connected = true;
      this.onConnected?.(this._connected);
      this.sendAcceptLanguage();
      this.updateKeywordsFilter();
    };

    this._ws.onclose = () => {
      if (this._closed) return;
      this._connected = false;
      this.onConnected?.(this._connected);
      this._reconnectTimer = setTimeout(
        () => this.connect(),
        RECONNECT_DELAY_MS
      );
    };

    this._ws.onmessage = (event: any) => {
      const data = JSON.parse(event.data);
      if ('serverCurrentTime' in data) {
        this.onServerCurrenTime?.(parseYadomsDate(data.serverCurrentTime));
        return;
      }
      if ('newAcquisition' in data) {
        const newAcquisition: Acquisition = {
          date: parseYadomsDate(data.newAcquisition.date),
          keyword: data.newAcquisition.keywordId,
          value: data.newAcquisition.value,
        };
        this._acquisitionsListeners
          .get(newAcquisition.keyword)
          ?.forEach((listener) => {
            listener.onReceived(newAcquisition);
          });
        return;
      }
      if ('taskUpdate' in data) {
        const taskUpdate = data.taskUpdate as TaskUpdate;
        this._taskUpdateListeners.forEach((listener) => listener(taskUpdate));
        return;
      }
      console.warn('Unknown socket message received : ' + event);
    };
  }

  /** Returns the function to call to unsubscribe */
  subscribeToTaskUpdates(listener: TaskUpdateListener): () => void {
    this._taskUpdateListeners.add(listener);
    return () => {
      this._taskUpdateListeners.delete(listener);
    };
  }

  subscribeToKeywordAcquisitions(
    keywords: number[],
    newListener: AcquisitionListener
  ) {
    // Cleanup previous listeners
    this._acquisitionsListeners.forEach(
      (listeners: AcquisitionListener[], key: number) => {
        listeners.forEach(
          (listener: AcquisitionListener, listenerIndex: number) => {
            if (listener.uuid === newListener.uuid)
              listeners.splice(listenerIndex, 1);
          }
        );
      }
    );

    keywords.forEach((keyword: number) => {
      const listeners = this._acquisitionsListeners.get(keyword);
      if (listeners === undefined)
        this._acquisitionsListeners.set(keyword, [newListener]);
      else listeners.push(newListener);
    });

    if (this._connected) this.updateKeywordsFilter();
  }

  private updateKeywordsFilter() {
    if (this._acquisitionsListeners.size == 0) return;
    this.filterAcquisitions([...this._acquisitionsListeners.keys()]);
  }

  private onLanguageChange = () => {
    if (this._connected) this.sendAcceptLanguage();
  };

  // Same languages, in the same order, as the browser sends in the REST "Accept-Language" header
  private sendAcceptLanguage() {
    const languages = navigator.languages?.length
      ? navigator.languages
      : [navigator.language];
    this._ws.send(JSON.stringify({ AcceptLanguage: languages }));
  }

  private filterAcquisitions(keywords: number[]) {
    this._ws.send(
      JSON.stringify({ acquisitionFilter: { keywords: keywords } })
    );
  }

  onConnected: ((connected: boolean) => void) | undefined;
  onServerCurrenTime: ((serverTime: Date) => void) | undefined;
}

export type YadomsConnection = {
  connected: boolean | undefined;
  serverCurrentTime: Date | undefined;
  blockingTask: BlockingTaskState | null;
  blockingTaskError: TaskUpdate | null;
  clearBlockingTaskError: () => void;
  notifyBlockingTaskStarted: (
    taskId: string,
    taskType: BlockingTaskType
  ) => void;
  subscribeToKeywordAcquisitions: (
    keywords: number[],
    onNewAcquisition: AcquisitionListener
  ) => void;
  /** Returns the function to call to unsubscribe */
  subscribeToTaskUpdates: (listener: TaskUpdateListener) => () => void;
};
export const YadomsConnectionContext = createContext<YadomsConnection | null>(
  null
);

export const YadomsConnectionContextProvider = ({ children }: any) => {
  const [connected, setConnected] = useState<boolean>();
  const [serverCurrentTime, setServerCurrentTime] = useState<Date>();
  const [blockingTask, setBlockingTask] = useState<BlockingTaskState | null>(
    null
  );
  const [blockingTaskError, setBlockingTaskError] = useState<TaskUpdate | null>(
    null
  );
  const blockingTaskRef = useRef<BlockingTaskState | null>(null);

  const handleBlockingTaskUpdate = useCallback((incoming: TaskUpdate) => {
    const current = blockingTaskRef.current;
    const isTrackedUuid = current?.task.uuid === incoming.uuid;
    if (!isBlockingTaskType(incoming.taskType) && !isTrackedUuid) return;

    const taskType = isBlockingTaskType(incoming.taskType)
      ? incoming.taskType
      : (current as BlockingTaskState).taskType;

    if (isTaskFailed(incoming.status)) {
      blockingTaskRef.current = null;
      setBlockingTask(null);
      setBlockingTaskError(incoming);
      return;
    }

    const phase: 'running' | 'restarting' =
      isTaskSucceeded(incoming.status) ||
      (incoming.progression ?? 0) >= 100 ||
      current?.phase === 'restarting'
        ? 'restarting'
        : 'running';

    const next: BlockingTaskState = {
      taskType,
      phase,
      task: incoming,
    };
    blockingTaskRef.current = next;
    setBlockingTask(next);
  }, []);

  const clearBlockingTaskError = useCallback(() => {
    setBlockingTaskError(null);
  }, []);

  const notifyBlockingTaskStarted = useCallback(
    (taskId: string, taskType: BlockingTaskType) => {
      setBlockingTaskError(null);
      const initial: BlockingTaskState = {
        taskType,
        phase: 'running',
        task: {
          uuid: taskId,
          taskType,
          progression: 0,
          status: 'Started',
        },
      };
      blockingTaskRef.current = initial;
      setBlockingTask(initial);

      void axiosInstance
        .get<TaskUpdate | { tasks: TaskUpdate[] }>(
          `/tasks/${encodeURIComponent(taskId)}`
        )
        .then((response) => {
          if (response.status === 204 || !response.data) return;
          const fetched =
            'tasks' in response.data ? response.data.tasks[0] : response.data;
          if (fetched) {
            handleBlockingTaskUpdate(fetched);
          }
        })
        .catch(() => undefined);
    },
    [handleBlockingTaskUpdate]
  );

  function subscribeToKeywordAcquisitions(
    keywords: number[],
    onNewAcquisition: AcquisitionListener
  ): void {
    ws.current?.subscribeToKeywordAcquisitions(keywords, onNewAcquisition);
  }

  function subscribeToTaskUpdates(listener: TaskUpdateListener): () => void {
    return ws.current?.subscribeToTaskUpdates(listener) ?? (() => undefined);
  }

  const ws = useRef<YadomsWebSocketConnection | null>(null);
  useEffect(() => {
    void syncServerTime();

    const yadomsWebSocketConnection = new YadomsWebSocketConnection();
    const unsubscribeBlockingTasks =
      yadomsWebSocketConnection.subscribeToTaskUpdates(
        handleBlockingTaskUpdate
      );

    yadomsWebSocketConnection.onConnected = (isConnected: boolean) => {
      setConnected(isConnected);
      if (isConnected) {
        if (blockingTaskRef.current?.phase === 'restarting') {
          window.location.reload();
          return;
        }
        void syncServerTime();
        void axiosInstance
          .get<{ tasks?: TaskUpdate[] }>('/tasks', {
            params: { 'from-status': 'started' },
          })
          .then((response) => {
            if (response.status === 204 || !response.data?.tasks) return;
            const running = response.data.tasks.find((t) =>
              isBlockingTaskType(t.taskType)
            );
            if (running) {
              handleBlockingTaskUpdate(running);
            }
          })
          .catch(() => undefined);
      } else if (
        blockingTaskRef.current &&
        blockingTaskRef.current.phase !== 'restarting'
      ) {
        const next: BlockingTaskState = {
          ...blockingTaskRef.current,
          phase: 'restarting',
        };
        blockingTaskRef.current = next;
        setBlockingTask(next);
      }
    };
    yadomsWebSocketConnection.onServerCurrenTime = (serverTime: Date) => {
      setServerCurrentTime(serverTime);
      updateServerTimeOffset(serverTime);
    };

    ws.current = yadomsWebSocketConnection;

    return () => {
      unsubscribeBlockingTasks();
      yadomsWebSocketConnection.close();
    };
  }, [handleBlockingTaskUpdate]);

  return (
    <YadomsConnectionContext.Provider
      value={{
        connected: connected,
        serverCurrentTime: serverCurrentTime,
        blockingTask: blockingTask,
        blockingTaskError: blockingTaskError,
        clearBlockingTaskError: clearBlockingTaskError,
        notifyBlockingTaskStarted: notifyBlockingTaskStarted,
        subscribeToKeywordAcquisitions: subscribeToKeywordAcquisitions,
        subscribeToTaskUpdates: subscribeToTaskUpdates,
      }}
    >
      {children}
    </YadomsConnectionContext.Provider>
  );
};
