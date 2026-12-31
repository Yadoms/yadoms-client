import {
  Alert,
  Anchor,
  Button,
  Checkbox,
  Group,
  Loader,
  LoadingOverlay,
  Modal,
  Paper,
  Stack,
  Text,
  Title,
  TypographyStylesProvider,
} from '@mantine/core';
import { openConfirmModal } from '@mantine/modals';
import { notifications } from '@mantine/notifications';
import { IconDownload, IconRefresh } from '@tabler/icons-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { YadomsConnectionContext } from '@yadoms/shared';
import { useContext, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Markdown from 'react-markdown';
import { maintenanceApi } from '../maintenance-api';

function pickFirstValidVersion(node: unknown): string | undefined {
  if (typeof node === 'string') {
    return node.length > 0 ? node : undefined;
  }
  if (Array.isArray(node)) {
    return node.find((v): v is string => typeof v === 'string' && v.length > 0);
  }
  if (node && typeof node === 'object') {
    return Object.keys(node).find((k) => k.length > 0);
  }
  return undefined;
}

export function UpdatesSection() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const connection = useContext(YadomsConnectionContext);
  const [includePrereleases, setIncludePrereleases] = useState(false);
  const [checking, setChecking] = useState(false);
  const [changelogModalOpen, setChangelogModalOpen] = useState(false);
  const [changelogContent, setChangelogContent] = useState<string | null>(null);
  const [changelogLoading, setChangelogLoading] = useState(false);
  const [changelogError, setChangelogError] = useState(false);

  const { data: updates, isLoading: updatesLoading } = useQuery({
    queryKey: ['maintenance', 'updates', includePrereleases],
    queryFn: () => maintenanceApi.getAvailableUpdates(includePrereleases),
  });

  const installedFromUpdates = updates?.yadoms?.versions?.installed;

  const { data: systemVersion, isLoading: systemVersionLoading } = useQuery({
    queryKey: ['maintenance', 'systemVersion'],
    queryFn: () => maintenanceApi.getSystemVersion(),
    enabled: !installedFromUpdates,
  });

  const currentVersion = installedFromUpdates ?? systemVersion;
  const availableVersion = pickFirstValidVersion(
    updates?.yadoms?.versions?.newest
  );

  const changelogSource =
    updates?.yadoms?.changelogUrl ?? updates?.yadoms?.changelog;

  const isBusy = Boolean(connection?.blockingTask) || checking;
  const isLoading =
    updatesLoading || (!installedFromUpdates && systemVersionLoading);

  const handleOpenChangelog = async () => {
    setChangelogModalOpen(true);
    setChangelogContent(null);
    setChangelogError(false);

    if (!changelogSource) {
      return;
    }

    setChangelogLoading(true);
    try {
      const content = await maintenanceApi.getChangelog(changelogSource);
      setChangelogContent(content);
    } catch {
      setChangelogError(true);
    } finally {
      setChangelogLoading(false);
    }
  };

  const handleCheckUpdates = async () => {
    setChecking(true);
    try {
      await maintenanceApi.forceCheckUpdates();
      await queryClient.invalidateQueries({
        queryKey: ['maintenance', 'updates'],
      });
    } catch {
      notifications.show({
        color: 'red',
        message: t('maintenance.updates.checkError'),
      });
    } finally {
      setChecking(false);
    }
  };

  const handleUpdateYadoms = () => {
    if (!availableVersion) return;

    openConfirmModal({
      title: t('maintenance.updates.confirmTitle'),
      children: (
        <Text size="sm">
          {t('maintenance.updates.confirmMessage', {
            version: availableVersion,
          })}
        </Text>
      ),
      labels: {
        confirm: t('maintenance.updates.update'),
        cancel: t('common.cancel'),
      },
      onConfirm: async () => {
        try {
          const taskId = await maintenanceApi.updateYadoms(availableVersion);
          if (taskId) {
            connection?.notifyBlockingTaskStarted(
              taskId,
              'common:yadoms.update'
            );
          }
        } catch {
          notifications.show({
            color: 'red',
            message: t('maintenance.updates.updateError'),
          });
        }
      },
    });
  };

  return (
    <Paper shadow="xs" p="md" pos="relative">
      <LoadingOverlay
        visible={isLoading}
        overlayProps={{ radius: 'sm', blur: 2 }}
      />
      <Stack gap="md">
        <Title order={4}>{t('maintenance.updates.title')}</Title>

        <Group gap="sm" align="center" wrap="wrap">
          <Text size="sm">
            {t('maintenance.updates.currentVersion', {
              version: currentVersion ?? '-',
            })}
          </Text>
          {!updatesLoading &&
            (availableVersion ? (
              <Anchor
                component="button"
                type="button"
                size="sm"
                c="green"
                fw={500}
                onClick={handleOpenChangelog}
              >
                {t('maintenance.updates.available', {
                  version: availableVersion,
                })}
              </Anchor>
            ) : (
              <Text size="sm" c="dimmed">
                {t('maintenance.updates.upToDate')}
              </Text>
            ))}
        </Group>

        <Checkbox
          label={t('maintenance.updates.includePrereleases')}
          checked={includePrereleases}
          onChange={(event) =>
            setIncludePrereleases(event.currentTarget.checked)
          }
        />

        <Group gap="sm" wrap="wrap">
          <Button
            leftSection={<IconDownload size={16} />}
            onClick={handleUpdateYadoms}
            disabled={!availableVersion || isBusy}
          >
            {t('maintenance.updates.update')}
          </Button>
          <Button
            variant="light"
            leftSection={<IconRefresh size={16} />}
            onClick={handleCheckUpdates}
            loading={checking}
            disabled={Boolean(connection?.blockingTask)}
          >
            {t('maintenance.updates.checkNow')}
          </Button>
        </Group>
      </Stack>

      <Modal
        opened={changelogModalOpen}
        onClose={() => setChangelogModalOpen(false)}
        title={t('maintenance.updates.changelogTitle', {
          version: availableVersion ?? '',
        })}
        size="lg"
      >
        {changelogLoading ? (
          <Group justify="center" py="md">
            <Loader size="sm" />
          </Group>
        ) : changelogError ? (
          <Stack gap="sm">
            <Alert color="red">
              {t('maintenance.updates.changelogError')}
            </Alert>
            {changelogSource && /^https?:\/\//i.test(changelogSource) && (
              <Anchor
                href={changelogSource}
                target="_blank"
                rel="noopener noreferrer"
                size="sm"
              >
                {t('maintenance.updates.openChangelogExternal')}
              </Anchor>
            )}
          </Stack>
        ) : changelogContent ? (
          <TypographyStylesProvider>
            <Markdown>{changelogContent}</Markdown>
          </TypographyStylesProvider>
        ) : (
          <Text size="sm" c="dimmed">
            {t('maintenance.updates.noChangelog')}
          </Text>
        )}
      </Modal>
    </Paper>
  );
}

export default UpdatesSection;
