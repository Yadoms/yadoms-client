import {
  Box,
  Flex,
  LoadingOverlay,
  Paper,
  Table,
  Text,
  Title,
} from '@mantine/core';
import React, { useContext } from 'react';
import { useTranslation } from 'react-i18next';
import {
  formatElapsedTime,
  getServerNow,
  parseYadomsDate,
  BreadCrumbs,
  YadomsConnection,
  YadomsConnectionContext,
} from '@yadoms/shared';
import { loadSystemInformations } from '../summary-api';
import { useQuery } from '@tanstack/react-query';

export function formatDatabaseSize(bytes: number, locale: string): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 octets';
  if (bytes < 1024) {
    return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(bytes)} ${
      bytes === 1 ? 'octet' : 'octets'
    }`;
  }

  const units = ['Ko', 'Mo', 'Go', 'To'];
  let value = bytes;
  let unitIndex = -1;
  do {
    value /= 1024;
    unitIndex += 1;
  } while (value >= 1024 && unitIndex < units.length - 1);

  const formattedValue = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 2,
  }).format(value);
  return `${formattedValue} ${units[unitIndex]}`;
}

function renderSystemValue(
  i18nKey: string,
  dataKey: string | number | Date | undefined,
  locale: string,
  justNow: string,
  serverCurrentTime: Date | undefined
): React.ReactNode {
  if (i18nKey === 'database-size' && typeof dataKey === 'number') {
    return formatDatabaseSize(dataKey, locale);
  }

  if (i18nKey === 'started-from' && typeof dataKey === 'string') {
    const startupDate = parseYadomsDate(dataKey);
    if (!isNaN(startupDate.getTime())) {
      return (
        <Text size="sm">
          {formatElapsedTime(
            startupDate,
            getServerNow(),
            locale,
            justNow
          )}{' '}
          ({startupDate.toLocaleString(locale)})
        </Text>
      );
    }
  }

  if (i18nKey === 'server-current-time' && serverCurrentTime) {
    const timezoneName =
      new Intl.DateTimeFormat(locale, { timeZoneName: 'long' })
        .formatToParts(serverCurrentTime)
        .find((part) => part.type === 'timeZoneName')?.value ??
      Intl.DateTimeFormat().resolvedOptions().timeZone;

    return (
      <Text size="sm">
        {serverCurrentTime.toLocaleString(locale)}
        <Text size="xs" c="dimmed" component="span" style={{ display: 'block' }}>
          {timezoneName}
        </Text>
      </Text>
    );
  }

  return typeof dataKey === 'string' || typeof dataKey === 'number'
    ? dataKey
    : undefined;
}

export function Summary() {
  const { t, i18n } = useTranslation();
  const { serverCurrentTime } = useContext(
    YadomsConnectionContext
  ) as YadomsConnection;

  const { isLoading, data } = useQuery({
    queryKey: ['system-informations'],
    queryFn: loadSystemInformations,
  });

  const breadcrumbsItem = [
    { title: 'home', href: '#' },
    { title: 'summary', href: '#' },
  ];

  const systemInformations = [
    { i18nKey: 'platform', dataKey: data?.platform },
    { i18nKey: 'software-version', dataKey: data?.yadomsVersion },
    { i18nKey: 'database-version', dataKey: data?.database.version },
    { i18nKey: 'started-from', dataKey: data?.startupTime },
    { i18nKey: 'database-engine', dataKey: data?.databaseEngine.type },
    {
      i18nKey: 'version-database-engine',
      dataKey: data?.databaseEngine.version,
    },
    { i18nKey: 'database-size', dataKey: data?.database.size },
    {
      i18nKey: 'server-current-time',
      dataKey: serverCurrentTime,
    },
  ];

  const rows = systemInformations.map((element) => (
    <tr key={element.i18nKey}>
      <th>{t(`summary.informations.${element.i18nKey}`)}</th>
      <td style={{ fontWeight: 400 }}>
        {renderSystemValue(
          element.i18nKey,
          element.dataKey,
          i18n.language,
          t('devices.modal.justNow'),
          serverCurrentTime
        )}
      </td>
    </tr>
  ));

  return (
    <Flex direction="column">
      <BreadCrumbs breadcrumbsItems={breadcrumbsItem} />
      <Title order={3} size="h3" mt="md">
        {t('summary.home.description')}
      </Title>
      <Box maw={'100%'} pos="relative" pt={'20px'}>
        <LoadingOverlay
          visible={isLoading}
          overlayProps={{ radius: 'sm', blur: 2 }}
        />
        <Paper shadow="xs" p="md">
          <Table highlightOnHover>
            <tbody>{rows}</tbody>
          </Table>
        </Paper>
      </Box>
    </Flex>
  );
}

export default Summary;
