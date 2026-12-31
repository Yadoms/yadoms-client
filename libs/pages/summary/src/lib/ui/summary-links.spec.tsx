import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { YadomsConnectionContext, YadomsConnection } from '@yadoms/shared';
import { loadAvailableUpdateVersion } from '../summary-api';
import Summary from './summary';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: 'en' },
  }),
}));

vi.mock('../summary-api', () => ({
  loadSystemInformations: vi.fn().mockResolvedValue({
    platform: 'linux',
    yadomsVersion: '2.0.0',
    startupTime: '2026-01-01T00:00:00Z',
    database: { version: '1', size: 1024 },
    databaseEngine: { type: 'sqlite', version: '3.40.0' },
  }),
  loadServerConfiguration: vi.fn().mockResolvedValue({
    firstStart: false,
    location: {
      status: 'userDefined',
      latitude: 48.853,
      longitude: 2.35,
      altitude: 169,
      timezone: 'Europe/Paris',
    },
  }),
  updateServerLocation: vi.fn(),
  loadAvailableUpdateVersion: vi.fn(),
}));

beforeAll(() => {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});

function renderSummary() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const mockConnection = {
    serverCurrentTime: new Date('2026-01-01T12:00:00Z'),
  } as unknown as YadomsConnection;

  return render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <YadomsConnectionContext.Provider value={mockConnection}>
          <MantineProvider>
            <Summary />
          </MantineProvider>
        </YadomsConnectionContext.Provider>
      </QueryClientProvider>
    </MemoryRouter>
  );
}

describe('Summary external links', () => {
  beforeEach(() => {
    vi.mocked(loadAvailableUpdateVersion).mockResolvedValue(null);
  });

  it('renders official website, GitHub, and report bug links with target="_blank"', () => {
    renderSummary();

    const websiteLink = screen.getByRole('link', {
      name: 'summary.links.officialWebsite',
    });
    expect(websiteLink.getAttribute('href')).toBe('https://www.yadoms.com');
    expect(websiteLink.getAttribute('target')).toBe('_blank');
    expect(websiteLink.getAttribute('rel')).toBe('noopener noreferrer');

    const githubLink = screen.getByRole('link', {
      name: 'summary.links.github',
    });
    expect(githubLink.getAttribute('href')).toBe('https://github.com/Yadoms/');
    expect(githubLink.getAttribute('target')).toBe('_blank');
    expect(githubLink.getAttribute('rel')).toBe('noopener noreferrer');

    const bugLink = screen.getByRole('link', {
      name: 'summary.links.reportBug',
    });
    expect(bugLink.getAttribute('href')).toBe(
      'https://github.com/Yadoms/yadoms/issues'
    );
    expect(bugLink.getAttribute('target')).toBe('_blank');
    expect(bugLink.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('displays an update link to /maintenance on software version row when an update is available', async () => {
    vi.mocked(loadAvailableUpdateVersion).mockResolvedValue('2.1.0');

    renderSummary();

    await waitFor(() => {
      const updateLink = screen.getByRole('link', {
        name: 'summary.informations.updateAvailable',
      });
      expect(updateLink.getAttribute('href')).toBe('/maintenance');
    });
  });

  it('does not display the update link when no update is available', async () => {
    vi.mocked(loadAvailableUpdateVersion).mockResolvedValue(null);

    renderSummary();

    await waitFor(() => {
      expect(screen.getByText('2.0.0')).toBeTruthy();
    });

    expect(
      screen.queryByRole('link', {
        name: 'summary.informations.updateAvailable',
      })
    ).toBeNull();
  });
});
