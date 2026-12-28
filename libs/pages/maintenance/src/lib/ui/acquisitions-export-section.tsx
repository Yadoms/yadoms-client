import { Button, Group, Paper, Select, Stack, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconFileExport } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { devicesApi, keywordsApi } from '@yadoms/domain/keywords';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { maintenanceApi, triggerPackageDownload } from '../maintenance-api';
import { useMaintenanceTask } from '../use-maintenance-task';
import { TaskProgress } from './task-progress';

export function AcquisitionsExportSection() {
  const { t } = useTranslation();
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [selectedKeywordId, setSelectedKeywordId] = useState<string | null>(
    null
  );

  const { data: devices = [], isLoading: devicesLoading } = useQuery({
    queryKey: ['maintenance', 'devices'],
    queryFn: () => devicesApi.getDevices(false),
  });

  const numericDeviceId = selectedDeviceId ? Number(selectedDeviceId) : null;

  const { data: keywords = [], isLoading: keywordsLoading } = useQuery({
    queryKey: ['maintenance', 'keywords', numericDeviceId],
    queryFn: () =>
      numericDeviceId !== null
        ? keywordsApi.getDeviceKeywords(numericDeviceId, [])
        : Promise.resolve([]),
    enabled: numericDeviceId !== null,
  });

  const deviceOptions = useMemo(
    () =>
      devices.map((device) => ({
        value: String(device.id),
        label: device.friendlyName,
      })),
    [devices]
  );

  const keywordOptions = useMemo(
    () =>
      keywords.map((keyword) => ({
        value: String(keyword.id),
        label: keyword.friendlyName,
      })),
    [keywords]
  );

  const exportTask = useMaintenanceTask({
    onSuccess: async () => {
      try {
        const response = await maintenanceApi.getAcquisitionsExports();
        const latestExport = response.acquisitions.at(-1);
        if (latestExport) {
          triggerPackageDownload('acquisitions', latestExport.url);
        } else {
          notifications.show({
            color: 'red',
            message: t('maintenance.acquisitions.exportError'),
          });
        }
      } catch {
        notifications.show({
          color: 'red',
          message: t('maintenance.acquisitions.exportError'),
        });
      }
    },
    onError: (task) => {
      notifications.show({
        color: 'red',
        message: task.message || t('maintenance.acquisitions.exportError'),
      });
    },
  });

  const handleDeviceChange = (value: string | null) => {
    setSelectedDeviceId(value);
    setSelectedKeywordId(null);
  };

  const handleExport = async () => {
    if (!selectedKeywordId) return;
    try {
      const taskId = await maintenanceApi.createAcquisitionsExport(
        Number(selectedKeywordId)
      );
      if (taskId) {
        exportTask.startTracking(taskId);
      }
    } catch {
      notifications.show({
        color: 'red',
        message: t('maintenance.acquisitions.exportError'),
      });
    }
  };

  return (
    <Paper shadow="xs" p="md">
      <Stack gap="md">
        <Title order={4}>{t('maintenance.acquisitions.title')}</Title>
        <Group align="flex-end" gap="md" wrap="wrap">
          <Select
            label={t('maintenance.acquisitions.deviceLabel')}
            placeholder={t('maintenance.acquisitions.devicePlaceholder')}
            data={deviceOptions}
            value={selectedDeviceId}
            onChange={handleDeviceChange}
            searchable
            clearable
            disabled={devicesLoading}
            miw={240}
          />
          <Select
            label={t('maintenance.acquisitions.keywordLabel')}
            placeholder={t('maintenance.acquisitions.keywordPlaceholder')}
            data={keywordOptions}
            value={selectedKeywordId}
            onChange={setSelectedKeywordId}
            searchable
            clearable
            disabled={!selectedDeviceId || keywordsLoading}
            miw={240}
          />
          <Button
            leftSection={<IconFileExport size={16} />}
            onClick={handleExport}
            disabled={!selectedKeywordId || exportTask.isInProgress}
            loading={exportTask.isInProgress}
          >
            {t('maintenance.acquisitions.export')}
          </Button>
        </Group>
        <TaskProgress
          task={exportTask.task}
          inProgress={exportTask.isInProgress}
          defaultMessage={t('maintenance.acquisitions.inProgress')}
        />
      </Stack>
    </Paper>
  );
}

export default AcquisitionsExportSection;
