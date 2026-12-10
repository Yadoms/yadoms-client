import { act, render, screen } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import {
  AcquisitionListener,
  YadomsConnectionContext,
} from '@yadoms/shared';
import { keywordsApi } from '@yadoms/domain/keywords';
import ThermometerWidget from './thermometer';
import { loadWidget } from './Widget';

vi.mock('@yadoms/domain/keywords', () => ({
  AccessMode: { Get: 'Get', GetSet: 'GetSet' },
  devicesApi: { getFriendlyName: vi.fn().mockResolvedValue('Salon') },
  formatKeywordLabel: vi.fn(
    (keyword: { friendlyName: string }, device: string) =>
      `${device} - ${keyword.friendlyName}`
  ),
  keywordsApi: {
    getKeywords: vi.fn(),
    getLatestAcquisition: vi.fn(),
  },
}));

vi.mock('./Widget', () => ({
  Widget: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  loadWidget: vi.fn(),
  saveWidget: vi.fn(),
}));

vi.mock('react-i18next', () => ({
  getI18n: () => ({
    t: (key: string) =>
      key === 'widgets.types.thermometer' ? 'Thermometer' : key,
  }),
}));

beforeAll(() => {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});

describe('ThermometerWidget', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows the latest temperature and updates it live', async () => {
    vi.mocked(loadWidget).mockResolvedValue({
      title: '',
      configuration: { keywordId: 42 },
    });
    vi.mocked(keywordsApi.getKeywords).mockResolvedValue([
      {
        id: 42,
        deviceId: 7,
        capacityName: 'temperature',
        accessMode: 'Get',
        friendlyName: 'Temperature',
        type: 'double',
        units: 'degreesCelcius',
        typeInfo: { min: -20, max: 50 },
        KeywordUnits: 'Absolute',
        detail: {},
        blacklisted: false,
        lastAcquisitionValue: '21.5',
        lastAcquisitionDate: '',
        historyDepth: 'Default',
      } as never,
    ]);
    vi.mocked(keywordsApi.getLatestAcquisition).mockResolvedValue({
      value: '21.5',
      date: new Date(),
    });

    let listener: AcquisitionListener | undefined;
    const connection = {
      connected: true,
      serverCurrentTime: undefined,
      subscribeToKeywordAcquisitions: vi.fn(
        (_ids: number[], current: AcquisitionListener) => {
          listener = current;
        }
      ),
      subscribeToTaskUpdates: vi.fn(() => vi.fn()),
    };

    render(
      <MantineProvider>
        <YadomsConnectionContext.Provider value={connection}>
          <ThermometerWidget id={1} />
        </YadomsConnectionContext.Provider>
      </MantineProvider>
    );

    expect(await screen.findByText('21.5°C')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Salon - Temperature' })).toBeTruthy();

    act(() => {
      listener?.onReceived({
        keyword: 42,
        value: '22',
        date: new Date(),
      });
    });

    expect(await screen.findByText('22°C')).toBeTruthy();
  });

  it('uses configured minimum and maximum for the thermometer scale', async () => {
    vi.mocked(loadWidget).mockResolvedValue({
      title: '',
      configuration: { keywordId: 42, minimum: 10, maximum: 30 },
    });
    vi.mocked(keywordsApi.getKeywords).mockResolvedValue([
      {
        id: 42,
        deviceId: 7,
        capacityName: 'temperature',
        accessMode: 'Get',
        friendlyName: 'Temperature',
        type: 'double',
        units: 'degreesCelcius',
        typeInfo: {},
        KeywordUnits: 'Absolute',
        detail: {},
        blacklisted: false,
        lastAcquisitionValue: '20',
        lastAcquisitionDate: '',
        historyDepth: 'Default',
      } as never,
    ]);
    vi.mocked(keywordsApi.getLatestAcquisition).mockResolvedValue({
      value: '20',
      date: new Date(),
    });

    const connection = {
      connected: true,
      serverCurrentTime: undefined,
      subscribeToKeywordAcquisitions: vi.fn(),
      subscribeToTaskUpdates: vi.fn(() => vi.fn()),
    };

    render(
      <MantineProvider>
        <YadomsConnectionContext.Provider value={connection}>
          <ThermometerWidget id={2} />
        </YadomsConnectionContext.Provider>
      </MantineProvider>
    );

    expect(await screen.findByText('20°C')).toBeTruthy();
    const thermometer = screen.getByLabelText('Thermometer');
    expect((thermometer.firstElementChild as HTMLElement).style.height).toBe(
      '50%'
    );
  });
});
