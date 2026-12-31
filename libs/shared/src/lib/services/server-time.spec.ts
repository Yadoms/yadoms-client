import { axiosInstance } from '../http/axios-instance';
import { formatElapsedTime, parseYadomsDate } from '../yadoms-utils';
import {
  getServerNow,
  resetServerTimeOffset,
  subscribeServerTimeOffset,
  syncServerTime,
  updateServerTimeOffset,
} from './server-time';

vi.mock('../http/axios-instance', () => ({
  axiosInstance: {
    get: vi.fn(),
  },
}));

describe('server-time', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetServerTimeOffset();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    resetServerTimeOffset();
  });

  it('computes server time offset from /system/current-time when client and server are in different timezones', async () => {
    // Client is in Australia (local time 22:00:00), server is in France (local time 12:00:00)
    const clientLocalNow = new Date(2026, 11, 10, 22, 0, 0, 0);
    vi.setSystemTime(clientLocalNow);

    vi.mocked(axiosInstance.get).mockResolvedValue({
      data: { now: '20261210T120000.000000' },
    });

    await syncServerTime();

    expect(axiosInstance.get).toHaveBeenCalledWith('/system/current-time');

    // 45 seconds later on client clock
    vi.advanceTimersByTime(45_000);

    // An acquisition recorded at 12:00:00 server time should be 45 seconds ago, not 10 hours ago
    const acquisitionDate = parseYadomsDate('20261210T120000.000000');
    expect(
      formatElapsedTime(acquisitionDate, getServerNow(), 'en', 'just now')
    ).toBe('45 seconds ago');
  });

  it('notifies subscribers when server time offset changes', async () => {
    const listener = vi.fn();
    const unsubscribe = subscribeServerTimeOffset(listener);

    vi.setSystemTime(new Date(2026, 11, 10, 22, 0, 0, 0));
    updateServerTimeOffset(new Date(2026, 11, 10, 12, 0, 0, 0));

    expect(listener).toHaveBeenCalledTimes(1);
    expect(getServerNow()).toBe(new Date(2026, 11, 10, 12, 0, 0, 0).getTime());

    unsubscribe();
    resetServerTimeOffset();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('keeps existing offset if /system/current-time fails', async () => {
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);

    const clientNow = new Date(2026, 11, 10, 22, 0, 0, 0);
    vi.setSystemTime(clientNow);
    vi.mocked(axiosInstance.get).mockRejectedValue(new Error('Network error'));

    await syncServerTime();

    expect(getServerNow()).toBe(clientNow.getTime());
    consoleErrorSpy.mockRestore();
  });
});
