import { Button, Group, Paper, Stack, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconDownload } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { maintenanceApi, triggerPackageDownload } from '../maintenance-api';
import { useMaintenanceTask } from '../use-maintenance-task';
import { TaskProgress } from './task-progress';

export function LogsSection() {
  const { t } = useTranslation();

  const logsTask = useMaintenanceTask({
    onSuccess: async () => {
      try {
        const response = await maintenanceApi.getLogs();
        const latestLog = response.logs.at(-1);
        if (latestLog) {
          triggerPackageDownload('logs', latestLog.url);
        } else {
          notifications.show({
            color: 'red',
            message: t('maintenance.logs.downloadError'),
          });
        }
      } catch {
        notifications.show({
          color: 'red',
          message: t('maintenance.logs.downloadError'),
        });
      }
    },
    onError: (task) => {
      notifications.show({
        color: 'red',
        message: task.message || t('maintenance.logs.downloadError'),
      });
    },
  });

  const handleDownloadLogs = async () => {
    try {
      const taskId = await maintenanceApi.createLogsPackage();
      if (taskId) {
        logsTask.startTracking(taskId);
      }
    } catch {
      notifications.show({
        color: 'red',
        message: t('maintenance.logs.downloadError'),
      });
    }
  };

  return (
    <Paper shadow="xs" p="md">
      <Stack gap="md">
        <Title order={4}>{t('maintenance.logs.title')}</Title>
        <Group>
          <Button
            leftSection={<IconDownload size={16} />}
            onClick={handleDownloadLogs}
            loading={logsTask.isInProgress}
          >
            {t('maintenance.logs.download')}
          </Button>
        </Group>
        <TaskProgress
          task={logsTask.task}
          inProgress={logsTask.isInProgress}
          defaultMessage={t('maintenance.logs.inProgress')}
        />
      </Stack>
    </Paper>
  );
}

export default LogsSection;
