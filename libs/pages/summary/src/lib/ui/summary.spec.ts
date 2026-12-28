import { formatDatabaseSize, formatLocation } from './summary';
import { axiosInstance } from '@yadoms/shared';
import { loadServerConfiguration, updateServerLocation } from '../summary-api';

vi.mock('@yadoms/shared', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@yadoms/shared')>();
  return {
    ...actual,
    axiosInstance: {
      get: vi.fn(),
      patch: vi.fn(),
    },
  };
});

describe('formatDatabaseSize', () => {
  it('formats database sizes with the appropriate unit', () => {
    expect(formatDatabaseSize(0, 'fr')).toBe('0 octets');
    expect(formatDatabaseSize(1, 'fr')).toBe('1 octet');
    expect(formatDatabaseSize(1023, 'fr')).toBe('1\u202f023 octets');
    expect(formatDatabaseSize(1024, 'fr')).toBe('1 Ko');
    expect(formatDatabaseSize(1024 ** 2, 'fr')).toBe('1 Mo');
    expect(formatDatabaseSize(1024 ** 3, 'fr')).toBe('1 Go');
    expect(formatDatabaseSize(1024 ** 4, 'fr')).toBe('1 To');
  });
});

describe('formatLocation', () => {
  it('formats latitude, longitude, and altitude', () => {
    expect(
      formatLocation({ latitude: 48.853, longitude: 2.35, altitude: 169 }, 'en')
    ).toBe('48.853°, 2.35° (169 m)');
    expect(
      formatLocation({ latitude: 48.853, longitude: 2.35, altitude: 0 }, 'fr')
    ).toBe('48,853°, 2,35° (0 m)');
  });
});

describe('summary server configuration API', () => {
  it('loads server configuration via GET /configurations/server', async () => {
    const mockConfig = {
      firstStart: false,
      location: {
        status: 'userDefined',
        latitude: 48.853,
        longitude: 2.35,
        altitude: 169,
        timezone: 'Europe/Paris',
      },
    };
    vi.mocked(axiosInstance.get).mockResolvedValue({ data: mockConfig });

    const result = await loadServerConfiguration();
    expect(axiosInstance.get).toHaveBeenCalledWith('/configurations/server');
    expect(result).toEqual(mockConfig);
  });

  it('updates server location via PATCH /configurations/server', async () => {
    vi.mocked(axiosInstance.patch).mockResolvedValue({ status: 204 });

    await updateServerLocation({
      latitude: 45.764,
      longitude: 4.8357,
      altitude: 173,
    });
    expect(axiosInstance.patch).toHaveBeenCalledWith('/configurations/server', {
      location: {
        latitude: 45.764,
        longitude: 4.8357,
        altitude: 173,
      },
    });
  });
});
