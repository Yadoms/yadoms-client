import { createContext, useEffect, useRef, useState } from 'react';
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
  /** From 0 to 100 */
  progression?: number;
  message?: string;
  status?: string;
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
    yadomsWebSocketConnection.onConnected = (connected: boolean) => {
      setConnected(connected);
      if (connected) {
        void syncServerTime();
      }
    };
    yadomsWebSocketConnection.onServerCurrenTime = (serverTime: Date) => {
      setServerCurrentTime(serverTime);
      updateServerTimeOffset(serverTime);
    };

    ws.current = yadomsWebSocketConnection;

    return () => yadomsWebSocketConnection.close();
  }, []);

  return (
    <YadomsConnectionContext.Provider
      value={{
        connected: connected,
        serverCurrentTime: serverCurrentTime,
        subscribeToKeywordAcquisitions: subscribeToKeywordAcquisitions,
        subscribeToTaskUpdates: subscribeToTaskUpdates,
      }}
    >
      {children}
    </YadomsConnectionContext.Provider>
  );
};
