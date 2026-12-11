import { formatDatabaseSize } from './summary';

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
