import { beforeAll, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { YadomsConnectionContext, YadomsConnection } from '@yadoms/shared';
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
}));

beforeAll(() => {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});

describe('Summary external links', () => {
  it('renders official website, GitHub, and report bug links with target="_blank"', () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const mockConnection = {
      serverCurrentTime: new Date('2026-01-01T12:00:00Z'),
    } as unknown as YadomsConnection;

    render(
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
});
