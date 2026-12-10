import { act, render, screen } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import {
  AcquisitionListener,
  resetServerTimeOffset,
  updateServerTimeOffset,
  YadomsConnectionContext,
} from '@yadoms/shared';
import { keywordsApi } from '@yadoms/domain/keywords';
import YButton from './ybutton';
import { loadWidget } from './Widget';

vi.mock('@yadoms/domain/keywords', () => ({
  AccessMode: { GetSet: 'GetSet' },
  devicesApi: { getFriendlyName: vi.fn() },
  formatKeywordLabel: vi.fn(),
  keywordsApi: {
    getKeywords: vi.fn(),
    getLatestAcquisition: vi.fn(),
    sendCommand: vi.fn(),
  },
}));

vi.mock('@mantine/modals', () => ({ openConfirmModal: vi.fn() }));

vi.mock('react-i18next', () => ({
  getI18n: () => ({
    language: 'en',
    t: (key: string) => (key === 'devices.modal.justNow' ? 'just now' : key),
  }),
}));

vi.mock('./Widget', () => ({
  Widget: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  loadWidget: vi.fn().mockResolvedValue({
    title: 'Switch',
    configuration: { keywordId: 12, invert: false },
  }),
  saveWidget: vi.fn(),
}));

beforeAll(() => {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});

describe('YButton', () => {
  afterEach(() => {
    resetServerTimeOffset();
  });

  it('shows the age of the latest acquisition and refreshes it for live updates', async () => {
    const now = Date.now();
    const initialDate = new Date(now - 65_000);
    const liveDate = new Date(now - 125_000);
    vi.mocked(keywordsApi.getKeywords).mockResolvedValue([]);
    vi.mocked(keywordsApi.getLatestAcquisition).mockResolvedValue({
      value: '1',
      date: initialDate,
    });

    let acquisitionListener: AcquisitionListener | undefined;
    const connection = {
      connected: true,
      serverCurrentTime: undefined,
      subscribeToKeywordAcquisitions: vi.fn(
        (_keywordIds: number[], listener: AcquisitionListener) => {
          acquisitionListener = listener;
        }
      ),
      subscribeToTaskUpdates: vi.fn(() => vi.fn()),
    };
    const store = configureStore({ reducer: (state = {}) => state });

    render(
      <MantineProvider>
        <Provider store={store}>
          <YadomsConnectionContext.Provider value={connection}>
            <YButton id={1} />
          </YadomsConnectionContext.Provider>
        </Provider>
      </MantineProvider>
    );

    expect(await screen.findByText('1 minute ago')).toBeTruthy();

    act(() => {
      acquisitionListener?.onReceived({
        keyword: 12,
        value: '0',
        date: liveDate,
      });
    });

    expect(await screen.findByText('2 minutes ago')).toBeTruthy();
    expect(loadWidget).toHaveBeenCalled();
  });

  it('uses server time offset when client and server are in different timezones', async () => {
    // Client is 10 hours ahead of server
    const serverNow = Date.now() - 10 * 3600 * 1000;
    updateServerTimeOffset(new Date(serverNow));

    vi.mocked(keywordsApi.getKeywords).mockResolvedValue([]);
    vi.mocked(keywordsApi.getLatestAcquisition).mockResolvedValue({
      value: '1',
      date: new Date(serverNow - 65_000),
    });

    const connection = {
      connected: true,
      serverCurrentTime: undefined,
      subscribeToKeywordAcquisitions: vi.fn(),
      subscribeToTaskUpdates: vi.fn(() => vi.fn()),
    };
    const store = configureStore({ reducer: (state = {}) => state });

    render(
      <MantineProvider>
        <Provider store={store}>
          <YadomsConnectionContext.Provider value={connection}>
            <YButton id={2} />
          </YadomsConnectionContext.Provider>
        </Provider>
      </MantineProvider>
    );

    expect(await screen.findByText('1 minute ago')).toBeTruthy();
  });

  it('hides the title when hideTitle is true', async () => {
    vi.mocked(loadWidget).mockResolvedValueOnce({
      title: 'Hidden Switch',
      configuration: { keywordId: 12, invert: false, hideTitle: true },
    });
    vi.mocked(keywordsApi.getKeywords).mockResolvedValue([]);
    vi.mocked(keywordsApi.getLatestAcquisition).mockResolvedValue({
      value: '1',
      date: new Date(),
    });

    const connection = {
      connected: true,
      serverCurrentTime: undefined,
      subscribeToKeywordAcquisitions: vi.fn(),
      subscribeToTaskUpdates: vi.fn(() => vi.fn()),
    };
    const store = configureStore({ reducer: (state = {}) => state });

    render(
      <MantineProvider>
        <Provider store={store}>
          <YadomsConnectionContext.Provider value={connection}>
            <YButton id={3} />
          </YadomsConnectionContext.Provider>
        </Provider>
      </MantineProvider>
    );

    expect(await screen.findByText('just now')).toBeTruthy();
    expect(screen.queryByRole('heading')).toBeNull();
  });
});
