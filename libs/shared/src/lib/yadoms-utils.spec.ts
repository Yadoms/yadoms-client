import { describe, expect, it } from 'vitest';
import { parseYadomsDate } from './yadoms-utils';

describe('parseYadomsDate', () => {
  it('parses a Yadoms date string with fractional seconds', () => {
    const date = parseYadomsDate('20261210T123045.123456');

    expect(isNaN(date.getTime())).toBe(false);
    expect(date.getFullYear()).toBe(2026);
    expect(date.getMonth()).toBe(11);
    expect(date.getDate()).toBe(10);
    expect(date.getHours()).toBe(12);
    expect(date.getMinutes()).toBe(30);
    expect(date.getSeconds()).toBe(45);
  });

  it('parses a Yadoms date string without fractional seconds', () => {
    const date = parseYadomsDate('20261228T100000');

    expect(isNaN(date.getTime())).toBe(false);
    expect(date.getFullYear()).toBe(2026);
    expect(date.getMonth()).toBe(11);
    expect(date.getDate()).toBe(28);
    expect(date.getHours()).toBe(10);
    expect(date.getMinutes()).toBe(0);
    expect(date.getSeconds()).toBe(0);
  });

  it('returns the same Date instance when given a Date', () => {
    const input = new Date(2026, 11, 28, 10, 0, 0);
    expect(parseYadomsDate(input)).toBe(input);
  });
});
