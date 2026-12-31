import { axiosInstance } from '../http/axios-instance';
import { parseYadomsDate } from '../yadoms-utils';

interface SystemCurrentTimeResponse {
  now: string;
}

let serverTimeOffsetMs = 0;
const offsetListeners = new Set<() => void>();

function notifyOffsetListeners(): void {
  offsetListeners.forEach((listener) => listener());
}

/**
 * Returns the current timestamp in server local time (as a JS Date.getTime() value
 * comparable with dates parsed by parseYadomsDate).
 */
export function getServerNow(): number {
  return Date.now() + serverTimeOffsetMs;
}

export function updateServerTimeOffset(serverTime: Date | string): void {
  const parsed = parseYadomsDate(serverTime);
  const serverMs = parsed.getTime();
  if (Number.isNaN(serverMs)) return;

  serverTimeOffsetMs = serverMs - Date.now();
  notifyOffsetListeners();
}

export function resetServerTimeOffset(): void {
  serverTimeOffsetMs = 0;
  notifyOffsetListeners();
}

export function subscribeServerTimeOffset(listener: () => void): () => void {
  offsetListeners.add(listener);
  return () => {
    offsetListeners.delete(listener);
  };
}

export async function syncServerTime(): Promise<void> {
  try {
    const before = Date.now();
    const response = await axiosInstance.get<SystemCurrentTimeResponse>(
      '/system/current-time'
    );
    const after = Date.now();
    if (!response.data?.now) return;

    const serverMs = parseYadomsDate(response.data.now).getTime();
    if (Number.isNaN(serverMs)) return;

    serverTimeOffsetMs = serverMs - (before + after) / 2;
    notifyOffsetListeners();
  } catch (error) {
    console.error('Failed to sync server time:', error);
  }
}
