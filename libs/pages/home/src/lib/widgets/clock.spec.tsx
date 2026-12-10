import { act, fireEvent, render, screen } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { resetServerTimeOffset, updateServerTimeOffset } from '@yadoms/shared';
import { widgetsApi } from '@yadoms/domain/widgets';
import ClockWidget, { ClockConfiguration } from './clock';
import { WidgetCreation } from './Widget';

vi.mock('@yadoms/domain/widgets', () => ({
  widgetsApi: {
    getWidget: vi.fn(),
    updateWidget: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('react-i18next', () => ({
  getI18n: () => ({
    language: 'fr',
    t: (key: string) => {
      const translations: Record<string, string> = {
        'widgets.clock.defaultTitle': 'Heure système',
        'widgets.clock.displayStyle': "Style d'affichage",
        'widgets.clock.analog': 'Analogique',
        'widgets.clock.digital': 'Numérique',
      };
      return translations[key] ?? key;
    },
  }),
}));

beforeAll(() => {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  window.ResizeObserver = vi.fn().mockImplementation(() => ({
    observe: vi.fn(),
    unobserve: vi.fn(),
    disconnect: vi.fn(),
  }));
});

describe('ClockWidget', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 10, 14, 30, 15));
    resetServerTimeOffset();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    resetServerTimeOffset();
  });

  it('displays server date and digital time and ticks every second', async () => {
    vi.mocked(widgetsApi.getWidget<ClockConfiguration>).mockResolvedValue({
      title: '',
      configuration: { displayStyle: 'digital' },
    });

    render(
      <MantineProvider>
        <ClockWidget id={1} />
      </MantineProvider>
    );

    await act(async () => {
      await Promise.resolve();
    });

    const expectedDate = new Date(2026, 11, 10, 14, 30, 15).toLocaleDateString(
      'fr',
      {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }
    );
    expect(screen.getByRole('heading', { name: 'Heure système' })).toBeTruthy();
    expect(screen.getByText(expectedDate)).toBeTruthy();
    expect(screen.getByText('14:30:15')).toBeTruthy();

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByText('14:30:16')).toBeTruthy();
  });

  it('uses server time offset when server time differs from client time', async () => {
    vi.mocked(widgetsApi.getWidget<ClockConfiguration>).mockResolvedValue({
      title: 'Serveur',
      configuration: { displayStyle: 'digital' },
    });

    // Server is at 08:05:00 while client is at 14:30:15
    updateServerTimeOffset(new Date(2026, 11, 10, 8, 5, 0));

    render(
      <MantineProvider>
        <ClockWidget id={2} />
      </MantineProvider>
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByRole('heading', { name: 'Serveur' })).toBeTruthy();
    expect(screen.getByText('08:05:00')).toBeTruthy();
  });

  it('renders an analog clock when displayStyle is analog', async () => {
    vi.mocked(widgetsApi.getWidget<ClockConfiguration>).mockResolvedValue({
      title: '',
      configuration: { displayStyle: 'analog' },
    });

    render(
      <MantineProvider>
        <ClockWidget id={3} />
      </MantineProvider>
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByRole('img', { name: '14:30:15' })).toBeTruthy();
  });

  it('allows configuring title with default "Heure système" and display style on creation', async () => {
    const creation: WidgetCreation = {
      configuration: { displayStyle: 'digital' },
      onCreate: vi.fn().mockResolvedValue(undefined),
      onCancel: vi.fn(),
    };

    render(
      <MantineProvider>
        <ClockWidget creation={creation} editMode />
      </MantineProvider>
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByPlaceholderText('Heure système')).toBeTruthy();
    expect(screen.queryByText('Equipement')).toBeNull();
    expect(screen.queryByText('Equipements')).toBeNull();
    expect(screen.queryByPlaceholderText('Choose a keyword')).toBeNull();

    fireEvent.click(screen.getByLabelText('Analogique'));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await act(async () => {
      await Promise.resolve();
    });

    expect(creation.onCreate).toHaveBeenCalledWith('', {
      displayStyle: 'analog',
      hideTitle: false,
    });
  });

  it('hides the title when hideTitle is true', async () => {
    vi.mocked(widgetsApi.getWidget<ClockConfiguration>).mockResolvedValue({
      title: 'Horloge cachée',
      configuration: { displayStyle: 'digital', hideTitle: true },
    });

    render(
      <MantineProvider>
        <ClockWidget id={4} />
      </MantineProvider>
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.queryByRole('heading')).toBeNull();
    expect(screen.getByText('14:30:15')).toBeTruthy();
  });
});
