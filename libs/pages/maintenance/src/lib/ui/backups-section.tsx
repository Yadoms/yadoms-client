import {
  ActionIcon,
  Box,
  Button,
  FileButton,
  Group,
  LoadingOverlay,
  Paper,
  Progress,
  Stack,
  Table,
  Text,
  Title,
  Tooltip,
} from '@mantine/core';
import { openConfirmModal } from '@mantine/modals';
import { notifications } from '@mantine/notifications';
import {
  IconDatabaseExport,
  IconDownload,
  IconRestore,
  IconTrash,
  IconUpload,
} from '@tabler/icons-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { parseYadomsDate } from '@yadoms/shared';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  extractTaskId,
  maintenanceApi,
  MaintenancePackageFile,
  triggerPackageDownload,
} from '../maintenance-api';
import { useMaintenanceTask } from '../use-maintenance-task';
import { TaskProgress } from './task-progress';

export function formatBackupSize(bytes: number, locale: string): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) {
    return `${new Intl.NumberFormat(locale, {
      maximumFractionDigits: 0,
    }).format(bytes)} B`;
  }

  const units = ['KB', 'MB', 'GB', 'TB'];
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

export function formatBackupDate(dateStr: string, locale: string): string {
  const date = parseYadomsDate(dateStr);
  if (isNaN(date.getTime())) {
    return dateStr;
  }
  return date.toLocaleString(locale);
}

export function BackupsSection() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const resetFileRef = useRef<() => void>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);

  const { data, isLoading } = useQuery({
    queryKey: ['maintenance', 'backups'],
    queryFn: () => maintenanceApi.getBackups(),
  });

  const backupTask = useMaintenanceTask({
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['maintenance', 'backups'],
      });
      notifications.show({
        color: 'green',
        message: t('maintenance.backups.createSuccess'),
      });
    },
    onError: (task) => {
      void queryClient.invalidateQueries({
        queryKey: ['maintenance', 'backups'],
      });
      notifications.show({
        color: 'red',
        message: task.message || t('maintenance.backups.createError'),
      });
    },
  });

  const restoreTask = useMaintenanceTask({
    onSuccess: () => {
      notifications.show({
        color: 'green',
        message: t('maintenance.backups.restoreSuccess'),
      });
    },
    onError: (task) => {
      notifications.show({
        color: 'red',
        message: task.message || t('maintenance.backups.restoreError'),
      });
    },
  });

  useEffect(() => {
    const inProgressTaskId = extractTaskId(data?.inProgress);
    if (inProgressTaskId) {
      backupTask.startTracking(inProgressTaskId);
    }
  }, [data?.inProgress, backupTask.startTracking]);

  const backups = data?.backups ?? [];
  const hasServerInProgress = Boolean(data?.inProgress);
  const isBusy =
    backupTask.isInProgress || restoreTask.isInProgress || hasServerInProgress;

  const handleCreateBackup = async () => {
    try {
      const taskId = await maintenanceApi.createBackup();
      if (taskId) {
        backupTask.startTracking(taskId);
      } else {
        await queryClient.invalidateQueries({
          queryKey: ['maintenance', 'backups'],
        });
      }
    } catch {
      void queryClient.invalidateQueries({
        queryKey: ['maintenance', 'backups'],
      });
      notifications.show({
        color: 'red',
        message: t('maintenance.backups.createError'),
      });
    }
  };

  const handleDeleteBackup = (backup: MaintenancePackageFile) => {
    openConfirmModal({
      title: t('maintenance.backups.deleteTitle'),
      children: (
        <Text size="sm">
          {t('maintenance.backups.confirmDelete', { name: backup.url })}
        </Text>
      ),
      labels: {
        confirm: t('maintenance.backups.delete'),
        cancel: t('common.cancel'),
      },
      confirmProps: { color: 'red' },
      onConfirm: async () => {
        try {
          await maintenanceApi.deleteBackup(backup.url);
          await queryClient.invalidateQueries({
            queryKey: ['maintenance', 'backups'],
          });
          notifications.show({
            color: 'green',
            message: t('maintenance.backups.deleteSuccess'),
          });
        } catch {
          notifications.show({
            color: 'red',
            message: t('maintenance.backups.deleteError'),
          });
        }
      },
    });
  };

  const handleDeleteAllBackups = () => {
    openConfirmModal({
      title: t('maintenance.backups.deleteAllTitle'),
      children: (
        <Text size="sm">{t('maintenance.backups.confirmDeleteAll')}</Text>
      ),
      labels: {
        confirm: t('maintenance.backups.deleteAll'),
        cancel: t('common.cancel'),
      },
      confirmProps: { color: 'red' },
      onConfirm: async () => {
        try {
          await maintenanceApi.deleteAllBackups();
          await queryClient.invalidateQueries({
            queryKey: ['maintenance', 'backups'],
          });
          notifications.show({
            color: 'green',
            message: t('maintenance.backups.deleteAllSuccess'),
          });
        } catch {
          notifications.show({
            color: 'red',
            message: t('maintenance.backups.deleteAllError'),
          });
        }
      },
    });
  };

  const handleRestoreBackup = (backup: MaintenancePackageFile) => {
    openConfirmModal({
      title: t('maintenance.backups.restoreTitle'),
      children: (
        <Text size="sm">
          {t('maintenance.backups.confirmRestore', {
            date: formatBackupDate(backup.modificationDate, i18n.language),
          })}
        </Text>
      ),
      labels: {
        confirm: t('maintenance.backups.restore'),
        cancel: t('common.cancel'),
      },
      confirmProps: { color: 'orange' },
      onConfirm: async () => {
        try {
          const taskId = await maintenanceApi.restoreBackup(backup.url);
          if (taskId) {
            restoreTask.startTracking(taskId);
          }
        } catch {
          notifications.show({
            color: 'red',
            message: t('maintenance.backups.restoreError'),
          });
        }
      },
    });
  };

  const handleUploadBackup = async (file: File | null) => {
    if (!file) return;
    setUploading(true);
    setUploadProgress(0);
    try {
      await maintenanceApi.uploadBackup(file, setUploadProgress);
      await queryClient.invalidateQueries({
        queryKey: ['maintenance', 'backups'],
      });
      notifications.show({
        color: 'green',
        message: t('maintenance.backups.uploadSuccess'),
      });
    } catch {
      notifications.show({
        color: 'red',
        message: t('maintenance.backups.uploadError'),
      });
    } finally {
      setUploading(false);
      setUploadProgress(0);
      resetFileRef.current?.();
    }
  };

  return (
    <Paper shadow="xs" p="md" pos="relative">
      <LoadingOverlay
        visible={isLoading}
        overlayProps={{ radius: 'sm', blur: 2 }}
      />
      <Stack gap="md">
        <Title order={4}>{t('maintenance.backups.title')}</Title>

        <Group gap="sm" wrap="wrap">
          <Button
            leftSection={<IconDatabaseExport size={16} />}
            onClick={handleCreateBackup}
            disabled={isBusy}
          >
            {t('maintenance.backups.create')}
          </Button>
          <Button
            color="red"
            variant="light"
            leftSection={<IconTrash size={16} />}
            onClick={handleDeleteAllBackups}
            disabled={backups.length === 0 || isBusy}
          >
            {t('maintenance.backups.deleteAll')}
          </Button>
          <FileButton
            resetRef={resetFileRef}
            onChange={handleUploadBackup}
            accept=".zip"
          >
            {(props) => (
              <Button
                {...props}
                variant="light"
                leftSection={<IconUpload size={16} />}
                loading={uploading}
              >
                {t('maintenance.backups.upload')}
              </Button>
            )}
          </FileButton>
        </Group>

        <TaskProgress
          task={backupTask.task}
          inProgress={backupTask.isInProgress}
          defaultMessage={t('maintenance.backups.inProgress')}
        />
        <TaskProgress
          task={restoreTask.task}
          inProgress={restoreTask.isInProgress}
          defaultMessage={t('maintenance.backups.restoreInProgress')}
        />

        {uploading && (
          <Box maw={420}>
            <Progress value={uploadProgress} size="sm" animated />
            <Text size="xs" c="dimmed" mt={4}>
              {t('maintenance.backups.uploading', {
                percent: uploadProgress,
              })}
            </Text>
          </Box>
        )}

        {backups.length === 0 ? (
          <Text size="sm" c="dimmed">
            {t('maintenance.backups.empty')}
          </Text>
        ) : (
          <Table highlightOnHover>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{t('maintenance.backups.dateColumn')}</Table.Th>
                <Table.Th>{t('maintenance.backups.sizeColumn')}</Table.Th>
                <Table.Th>{t('maintenance.backups.actionsColumn')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {backups.map((backup) => (
                <Table.Tr key={backup.url}>
                  <Table.Td>
                    {formatBackupDate(backup.modificationDate, i18n.language)}
                  </Table.Td>
                  <Table.Td>
                    {formatBackupSize(backup.size, i18n.language)}
                  </Table.Td>
                  <Table.Td>
                    <Group gap="xs">
                      <Tooltip label={t('maintenance.backups.download')}>
                        <ActionIcon
                          variant="light"
                          color="blue"
                          aria-label={t('maintenance.backups.download')}
                          onClick={() =>
                            triggerPackageDownload('backups', backup.url)
                          }
                        >
                          <IconDownload size={16} />
                        </ActionIcon>
                      </Tooltip>
                      <Tooltip label={t('maintenance.backups.restore')}>
                        <ActionIcon
                          variant="light"
                          color="orange"
                          aria-label={t('maintenance.backups.restore')}
                          disabled={isBusy}
                          onClick={() => handleRestoreBackup(backup)}
                        >
                          <IconRestore size={16} />
                        </ActionIcon>
                      </Tooltip>
                      <Tooltip label={t('maintenance.backups.delete')}>
                        <ActionIcon
                          variant="light"
                          color="red"
                          aria-label={t('maintenance.backups.delete')}
                          onClick={() => handleDeleteBackup(backup)}
                        >
                          <IconTrash size={16} />
                        </ActionIcon>
                      </Tooltip>
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        )}
      </Stack>
    </Paper>
  );
}

export default BackupsSection;
