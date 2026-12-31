import { beforeAll, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { LicensesSection } from './licenses-section';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: 'en' },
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

describe('LicensesSection', () => {
  it('renders legal notices, license links, and frontend/backend component lists', () => {
    render(
      <MantineProvider>
        <LicensesSection />
      </MantineProvider>
    );

    expect(screen.getByText('summary.licenses.title')).toBeTruthy();
    expect(screen.getByText(/summary\.licenses\.yadomsNotice/)).toBeTruthy();
    expect(screen.getByText('summary.licenses.noWarranty')).toBeTruthy();

    const yadomsLicenseLink = screen.getByRole('link', {
      name: 'summary.licenses.viewLicense',
    });
    expect(yadomsLicenseLink.getAttribute('href')).toBe(
      'https://github.com/Yadoms/yadoms/blob/master/LICENSE.md'
    );

    expect(
      screen.getByRole('link', { name: 'GNU GPL v3' }).getAttribute('href')
    ).toBe('https://www.gnu.org/licenses/gpl-3.0.html');
    expect(
      screen.getByRole('link', { name: 'GNU LGPL v3' }).getAttribute('href')
    ).toBe('https://www.gnu.org/licenses/lgpl-3.0.html');

    expect(screen.getByText('summary.licenses.frontendTitle')).toBeTruthy();
    expect(screen.getByText('summary.licenses.backendTitle')).toBeTruthy();
    expect(screen.getByText('React & React DOM')).toBeTruthy();
    expect(screen.getByText('Leaflet')).toBeTruthy();
    expect(screen.getByText('yadoms-shared')).toBeTruthy();
    expect(screen.getByText('OpenZWave')).toBeTruthy();
  });
});
