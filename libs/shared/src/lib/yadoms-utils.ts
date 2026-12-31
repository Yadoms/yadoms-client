/**
 * Utility functions for Yadoms data handling
 */

/**
 * Parses a Yadoms date string into a Date object.
 * Yadoms dates are in format YYYYMMDDTHHMMSS or YYYYMMDDTHHMMSS.ssssss (without separators).
 * This function converts them to ISO format for Date constructor.
 * @param dateAsString The date string from Yadoms API (string or Date)
 * @returns A Date object
 */
export function parseYadomsDate(dateAsString: string | Date): Date {
  // If already a Date, return it directly
  if (dateAsString instanceof Date) {
    return dateAsString;
  }
  return new Date(
    dateAsString.replace(
      /^([0-9]{4})([0-9]{2})([0-9]{2})T([0-9]{2})([0-9]{2})([0-9]{2})(?:\.([0-9]+))?$/,
      (_, year, month, day, hours, minutes, seconds, fraction) =>
        `${year}-${month}-${day}T${hours}:${minutes}:${seconds}${
          fraction ? `.${fraction}` : ''
        }`
    )
  );
}

export function formatElapsedTime(
  date: Date,
  now: number,
  locale: string,
  justNowLabel: string
): string {
  const format = new Intl.RelativeTimeFormat(locale, { numeric: 'always' });
  const seconds = Math.max(0, Math.floor((now - date.getTime()) / 1000));
  if (seconds === 0) return justNowLabel;
  if (seconds < 60) return format.format(-seconds, 'second');
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return format.format(-minutes, 'minute');
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return format.format(-hours, 'hour');
  return format.format(-Math.floor(hours / 24), 'day');
}
