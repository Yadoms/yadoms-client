import {
  Anchor,
  Box,
  Button,
  Flex,
  Group,
  LoadingOverlay,
  Paper,
  Table,
  Text,
  Title,
} from '@mantine/core';
import React, { useContext, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  formatElapsedTime,
  getServerNow,
  parseYadomsDate,
  BreadCrumbs,
  YadomsConnection,
  YadomsConnectionContext,
} from '@yadoms/shared';
import {
  loadAvailableUpdateVersion,
  loadServerConfiguration,
  loadSystemInformations,
  ServerLocation,
  updateServerLocation,
} from '../summary-api';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { IconBrandGithub, IconBug } from '@tabler/icons-react';
import { LocationPickerModal } from './location-picker-modal';
import { YadomsInternetIcon } from './yadoms-internet-icon';
import { LicensesSection } from './licenses-section';

export function formatDatabaseSize(bytes: number, locale: string): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 octets';
  if (bytes < 1024) {
    return `${new Intl.NumberFormat(locale, {
      maximumFractionDigits: 0,
    }).format(bytes)} ${bytes === 1 ? 'octet' : 'octets'}`;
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

export function formatLocation(
  location: Pick<ServerLocation, 'latitude' | 'longitude' | 'altitude'>,
  locale: string
): string {
  const coordFormatter = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 6,
  });
  const altFormatter = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 1,
  });

  const lat = coordFormatter.format(location.latitude);
  const lng = coordFormatter.format(location.longitude);
  const alt = altFormatter.format(location.altitude);

  return `${lat}°, ${lng}° (${alt} m)`;
}

function renderSystemValue(
  i18nKey: string,
  dataKey: string | number | Date | ServerLocation | undefined,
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
          {formatElapsedTime(startupDate, getServerNow(), locale, justNow)} (
          {startupDate.toLocaleString(locale)})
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
        <Text
          size="xs"
          c="dimmed"
          component="span"
          style={{ display: 'block' }}
        >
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
  const queryClient = useQueryClient();
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const { serverCurrentTime } = useContext(
    YadomsConnectionContext
  ) as YadomsConnection;

  const { isLoading, data } = useQuery({
    queryKey: ['system-informations'],
    queryFn: loadSystemInformations,
  });

  const { data: serverConfig } = useQuery({
    queryKey: ['server-configuration'],
    queryFn: loadServerConfiguration,
  });

  const { data: availableUpdateVersion } = useQuery({
    queryKey: ['available-update'],
    queryFn: loadAvailableUpdateVersion,
    staleTime: 0,
    refetchOnMount: 'always',
  });

  const hasAvailableUpdate = Boolean(availableUpdateVersion);

  const handleSaveLocation = async (location: {
    latitude: number;
    longitude: number;
    altitude: number;
  }) => {
    await updateServerLocation(location);
    await queryClient.invalidateQueries({ queryKey: ['server-configuration'] });
  };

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
        {element.i18nKey === 'software-version' ? (
          <Group gap="sm" align="center">
            <Text size="sm">{element.dataKey as string | undefined}</Text>
            {hasAvailableUpdate && (
              <Anchor component={Link} to="/maintenance" size="sm">
                {t('summary.informations.updateAvailable')}
              </Anchor>
            )}
          </Group>
        ) : (
          renderSystemValue(
            element.i18nKey,
            element.dataKey,
            i18n.language,
            t('devices.modal.justNow'),
            serverCurrentTime
          )
        )}
      </td>
    </tr>
  ));

  const locationRow = (
    <tr key="location">
      <th>{t('summary.informations.location')}</th>
      <td style={{ fontWeight: 400 }}>
        <Group gap="md" align="center">
          <Text size="sm">
            {serverConfig?.location
              ? formatLocation(serverConfig.location, i18n.language)
              : '-'}
          </Text>
          <Button
            size="xs"
            variant="light"
            onClick={() => setLocationModalOpen(true)}
          >
            {t('summary.informations.change')}
          </Button>
        </Group>
      </td>
    </tr>
  );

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
            <tbody>
              {rows}
              {locationRow}
            </tbody>
          </Table>
        </Paper>
      </Box>
      <Paper shadow="xs" p="md" mt="md">
        <Group gap="md" wrap="wrap">
          <Button
            component="a"
            href="https://www.yadoms.com"
            target="_blank"
            rel="noopener noreferrer"
            variant="light"
            leftSection={<YadomsInternetIcon size={18} />}
          >
            {t('summary.links.officialWebsite')}
          </Button>
          <Button
            component="a"
            href="https://github.com/Yadoms/"
            target="_blank"
            rel="noopener noreferrer"
            variant="light"
            leftSection={<IconBrandGithub size={18} stroke={1.5} />}
          >
            {t('summary.links.github')}
          </Button>
          <Button
            component="a"
            href="https://github.com/Yadoms/yadoms/issues"
            target="_blank"
            rel="noopener noreferrer"
            variant="light"
            leftSection={<IconBug size={18} stroke={1.5} />}
          >
            {t('summary.links.reportBug')}
          </Button>
        </Group>
      </Paper>
      <LicensesSection />
      <LocationPickerModal
        opened={locationModalOpen}
        onClose={() => setLocationModalOpen(false)}
        initialLocation={serverConfig?.location}
        onSave={handleSaveLocation}
      />
    </Flex>
  );
}

export default Summary;
