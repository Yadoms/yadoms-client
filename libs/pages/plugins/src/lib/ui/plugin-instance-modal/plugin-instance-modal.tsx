import {
  ActionIcon,
  Alert,
  Anchor,
  Button,
  Checkbox,
  Divider,
  Flex,
  Group,
  Loader,
  Modal,
  Progress,
  Stack,
  Text,
  TextInput,
  Title,
  TypographyStylesProvider,
} from '@mantine/core';
import { useForm } from '@mantine/form';
import { openConfirmModal } from '@mantine/modals';
import { notifications } from '@mantine/notifications';
import {
  IconDevices2,
  IconDownload,
  IconPlayerPlay,
  IconPlayerStop,
  IconTrash,
} from '@tabler/icons-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Markdown from 'react-markdown';
import { useNavigate } from 'react-router-dom';
import { InlineEdit, PluginIcon, YadomsConnectionContext } from '@yadoms/shared';
import {
  AvailablePluginsEntity,
  getFromInitialValuesTest,
  PluginConfigurationSchema,
  PluginExtraQuery,
  pluginsApi,
  PluginsInstancesEntity,
  PluginTask,
  PuginsInstancesState,
} from '@yadoms/domain/plugins';
import LinkifyText from '../linkify-text/linkify-text';
import renderPluginField from '../render-plugin-field/render-plugin-field';
import { validateForm } from '../plugin-configuration-modal/plugins-configuration-forms';
import {
  PluginStateBadge,
  pluginStateHasMessage,
} from '../plugins-page/plugin-state';
import ExtraQueryModal from '../extra-query-modal/extra-query-modal';
import ExtraQueryTaskStatus from './extra-query-task-status';
import { useExtraQueryTasks } from './use-extra-query-tasks';
import classes from './plugin-instance-modal.module.css';

export interface PluginInstanceModalProps {
  instance: PluginsInstancesEntity;
  plugin?: AvailablePluginsEntity;
  onClose: () => void;
  onInstanceChanged: () => Promise<void>;
}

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

export function PluginInstanceModal({
  instance,
  plugin,
  onClose,
  onInstanceChanged,
}: PluginInstanceModalProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const connection = useContext(YadomsConnectionContext);
  const connectionRef = useRef(connection);
  connectionRef.current = connection;

  const [startingOrStopping, setStartingOrStopping] = useState(false);
  const [savingConfiguration, setSavingConfiguration] = useState(false);
  const [runningExtraQuery, setRunningExtraQuery] = useState<string>();
  const [extraQueryToFill, setExtraQueryToFill] = useState<{
    query: string;
    extraQuery: PluginExtraQuery;
  }>();
  const [changelogModalOpen, setChangelogModalOpen] = useState(false);
  const [changelogContent, setChangelogContent] = useState<string | null>(null);
  const [changelogLoading, setChangelogLoading] = useState(false);
  const [changelogError, setChangelogError] = useState(false);
  const [updatingPlugin, setUpdatingPlugin] = useState(false);
  const [updateTask, setUpdateTask] = useState<PluginTask>();
  const updateTaskIdRef = useRef<string>();
  const updateTargetVersionRef = useRef<string>();

  const { data: pluginUpdates, isLoading: updatesLoading } = useQuery({
    queryKey: ['plugins', 'updates'],
    queryFn: () => pluginsApi.getAvailablePluginUpdates(),
  });

  const pluginUpdateInfo = pluginUpdates?.[instance.type];
  const currentVersion =
    pluginUpdateInfo?.versions?.installed ?? plugin?.version;
  const availableVersion = pickFirstValidVersion(
    pluginUpdateInfo?.versions?.newest
  );
  const changelogSource =
    pluginUpdateInfo?.changelogUrl ?? pluginUpdateInfo?.changelog;

  const extraQueryTasks = useExtraQueryTasks();

  const handleUpdateTaskProgress = useCallback(
    (task: PluginTask) => {
      if (task.uuid !== updateTaskIdRef.current) return;
      setUpdateTask(task);
      const status = task.status?.toLowerCase();
      if (status === 'success') {
        updateTaskIdRef.current = undefined;
        const targetVersion = updateTargetVersionRef.current;
        updateTargetVersionRef.current = undefined;
        setUpdatingPlugin(false);
        setUpdateTask(undefined);
        notifications.show({
          color: 'green',
          message: t('plugins.modal.instance.updateSuccess', {
            version: targetVersion ?? '',
          }),
        });
        void queryClient.invalidateQueries({ queryKey: ['plugins', 'updates'] });
        void queryClient.invalidateQueries({
          queryKey: ['maintenance', 'updates'],
        });
        void queryClient.invalidateQueries({ queryKey: ['plugins', 'all'] });
        void onInstanceChanged();
      } else if (
        status === 'fail' ||
        status === 'error' ||
        status === 'canceled'
      ) {
        updateTaskIdRef.current = undefined;
        updateTargetVersionRef.current = undefined;
        setUpdatingPlugin(false);
        setUpdateTask(undefined);
        notifications.show({
          color: 'red',
          message: task.message || t('plugins.modal.instance.updateError'),
        });
      }
    },
    [onInstanceChanged, queryClient, t]
  );

  const connected = connection?.connected;
  useEffect(
    () =>
      connectionRef.current?.subscribeToTaskUpdates(handleUpdateTaskProgress),
    [handleUpdateTaskProgress, connected]
  );

  const configuration = (instance.configuration ??
    {}) as PluginConfigurationSchema;
  const form = useForm({
    initialValues: {
      type: instance.type,
      displayName: instance.displayName,
      configuration: configuration as Record<string, unknown>,
    },
    validate: (values) => validateForm(values),
  });

  const isStopped =
    instance.state === PuginsInstancesState.Stopped ||
    instance.state === PuginsInstancesState.Error;

  const runAction = async (action: () => Promise<void>, errorKey: string) => {
    try {
      await action();
    } catch (err) {
      console.error('Plugin instance action failed', err);
      notifications.show({ color: 'red', message: t(errorKey) });
      throw err;
    } finally {
      await onInstanceChanged();
    }
  };

  const rename = async (displayName: string) => {
    if (!displayName.trim()) {
      notifications.show({
        color: 'red',
        message: t('plugins.modal.instance.emptyName'),
      });
      throw new Error('Empty plugin instance name');
    }
    await runAction(
      () => pluginsApi.savePluginsInstance(instance.id, { displayName }),
      'plugins.modal.instance.renameError'
    );
  };

  const toggleStartStop = async () => {
    setStartingOrStopping(true);
    try {
      await runAction(
        () => pluginsApi.startStopPluginsInstance(instance.id, isStopped),
        isStopped
          ? 'plugins.modal.instance.startError'
          : 'plugins.modal.instance.stopError'
      );
    } catch {
      // Error already notified
    } finally {
      setStartingOrStopping(false);
    }
  };

  const setAutoStart = (autoStart: boolean) =>
    runAction(
      () => pluginsApi.savePluginsInstance(instance.id, { autoStart }),
      'plugins.modal.instance.saveError'
    ).catch(() => undefined);

  const saveConfiguration = form.onSubmit(async (values) => {
    setSavingConfiguration(true);
    try {
      await runAction(
        () =>
          pluginsApi.savePluginsInstance(instance.id, {
            configuration: values.configuration,
          }),
        'plugins.modal.instance.saveError'
      );
      form.resetDirty();
      notifications.show({
        color: 'green',
        message: t('plugins.modal.instance.configurationSaved'),
      });
    } catch {
      // Error already notified
    } finally {
      setSavingConfiguration(false);
    }
  });

  const sendExtraQuery = async (
    query: string,
    extraQuery: PluginExtraQuery,
    data?: Record<string, unknown>
  ) => {
    extraQueryTasks.querySent(query);
    try {
      const taskId = await pluginsApi.sendExtraQuery(instance.id, query, data);
      if (taskId) extraQueryTasks.taskCreated(query, taskId);
      notifications.show({
        color: 'green',
        message: t('plugins.modal.instance.extraQuerySent', {
          name: extraQuery.name ?? query,
        }),
      });
    } catch (err) {
      extraQueryTasks.querySendFailed(query);
      notifications.show({
        color: 'red',
        message: t('plugins.modal.instance.extraQueryError', {
          name: extraQuery.name ?? query,
        }),
      });
      throw err;
    }
  };

  const runExtraQuery = async (query: string, extraQuery: PluginExtraQuery) => {
    if (extraQuery.commandData && Object.keys(extraQuery.commandData).length) {
      setExtraQueryToFill({ query, extraQuery });
      return;
    }
    setRunningExtraQuery(query);
    try {
      await sendExtraQuery(query, extraQuery);
    } catch {
      // Error already notified
    } finally {
      setRunningExtraQuery(undefined);
    }
  };

  const handleOpenChangelog = async () => {
    setChangelogModalOpen(true);
    setChangelogContent(null);
    setChangelogError(false);

    if (!changelogSource) {
      return;
    }

    setChangelogLoading(true);
    try {
      const content = await pluginsApi.getChangelog(changelogSource);
      setChangelogContent(content);
    } catch {
      setChangelogError(true);
    } finally {
      setChangelogLoading(false);
    }
  };

  const handleUpdatePlugin = () => {
    if (!availableVersion) return;

    openConfirmModal({
      title: t('plugins.modal.instance.updateConfirmTitle'),
      centered: true,
      children: (
        <Text size="sm">
          {t('plugins.modal.instance.updateConfirmMessage', {
            name: plugin?.name ?? instance.type,
            version: availableVersion,
          })}
        </Text>
      ),
      labels: {
        confirm: t('plugins.modal.instance.update'),
        cancel: t('common.cancel'),
      },
      onConfirm: async () => {
        setUpdatingPlugin(true);
        setUpdateTask(undefined);
        updateTargetVersionRef.current = availableVersion;
        try {
          const taskId = await pluginsApi.updatePlugin(
            instance.type,
            availableVersion
          );
          if (taskId) {
            updateTaskIdRef.current = taskId;
            void pluginsApi.getTask(taskId).then((task) => {
              if (task) handleUpdateTaskProgress(task);
            });
          } else {
            updateTargetVersionRef.current = undefined;
            setUpdatingPlugin(false);
            notifications.show({
              color: 'green',
              message: t('plugins.modal.instance.updateSuccess', {
                version: availableVersion,
              }),
            });
            void queryClient.invalidateQueries({
              queryKey: ['plugins', 'updates'],
            });
            void queryClient.invalidateQueries({
              queryKey: ['maintenance', 'updates'],
            });
            void queryClient.invalidateQueries({
              queryKey: ['plugins', 'all'],
            });
            await onInstanceChanged();
          }
        } catch {
          updateTaskIdRef.current = undefined;
          updateTargetVersionRef.current = undefined;
          setUpdatingPlugin(false);
          notifications.show({
            color: 'red',
            message: t('plugins.modal.instance.updateError'),
          });
        }
      },
    });
  };

  const confirmDelete = () =>
    openConfirmModal({
      title: t('plugins.modal.instance.delete'),
      centered: true,
      children: (
        <Text size="sm">
          {t('plugins.modal.instance.confirmDelete', {
            name: instance.displayName,
          })}
        </Text>
      ),
      labels: {
        confirm: t('plugins.modal.instance.delete'),
        cancel: t('common.cancel'),
      },
      confirmProps: { color: 'red' },
      onConfirm: () =>
        void runAction(
          () => pluginsApi.deletePluginsInstance(instance.id),
          'plugins.modal.instance.deleteError'
        )
          .then(onClose)
          .catch(() => undefined),
    });

  const configurationFields = getFromInitialValuesTest(configuration);
  const extraQueries = Object.entries(plugin?.extraQueries ?? {});

  return (
    <Modal
      opened
      onClose={onClose}
      size="xl"
      title={
        <InlineEdit
          display={
            <Text fw={600} size="lg">
              {instance.displayName}
            </Text>
          }
          initialValue={instance.displayName}
          editLabel={t('plugins.modal.instance.rename')}
          onSave={rename}
          renderInput={(value, onChange) => (
            <TextInput
              autoFocus
              value={value}
              onChange={(event) => onChange(event.currentTarget.value)}
            />
          )}
          actions={
            <ActionIcon
              variant="subtle"
              color="red"
              size="sm"
              aria-label={t('plugins.modal.instance.delete')}
              title={t('plugins.modal.instance.delete')}
              onClick={confirmDelete}
            >
              <IconTrash size={16} stroke={1.5} />
            </ActionIcon>
          }
        />
      }
    >
      <Stack>
        <Group justify="space-between" align="flex-start" wrap="nowrap">
          <Stack gap="sm" className={classes.description}>
            <Text size="sm" c="dimmed">
              <LinkifyText text={plugin?.description} />
            </Text>

            <Group gap="sm" align="center" wrap="wrap">
              <Text size="sm">
                {t('plugins.modal.instance.currentVersion', {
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
                    onClick={() => void handleOpenChangelog()}
                  >
                    {t('plugins.modal.instance.updateAvailable', {
                      version: availableVersion,
                    })}
                  </Anchor>
                ) : (
                  <Text size="sm" c="dimmed">
                    {t('plugins.modal.instance.upToDate')}
                  </Text>
                ))}
            </Group>

            <Group gap="sm" align="center" wrap="wrap">
              <Button
                size="xs"
                leftSection={<IconDownload size={16} />}
                onClick={handleUpdatePlugin}
                loading={updatingPlugin}
                disabled={!availableVersion || updatingPlugin}
              >
                {t('plugins.modal.instance.update')}
              </Button>
              {updatingPlugin &&
                updateTask?.progression !== undefined &&
                updateTask.progression > 0 && (
                  <Stack gap={2} style={{ minWidth: '10rem', flex: 1 }}>
                    <Progress
                      value={Math.min(updateTask.progression, 100)}
                      size="sm"
                      animated
                      aria-label={updateTask.message}
                    />
                    {updateTask.message && (
                      <Text size="xs" c="dimmed" lineClamp={1}>
                        {updateTask.message}
                      </Text>
                    )}
                  </Stack>
                )}
            </Group>
          </Stack>
          <Stack align="center" gap="xs">
            <PluginIcon pluginType={instance.type} size={128} />
            <Text size="sm">{plugin?.name ?? instance.type}</Text>
          </Stack>
        </Group>

        <Divider />
        <Title order={4}>{t('plugins.modal.instance.state')}</Title>
        <Group gap="xs">
          <PluginStateBadge
            state={instance.state}
            message={instance.fullState}
          />
          {instance.fullState && !pluginStateHasMessage(instance.state) && (
            <Text size="sm" c="dimmed">
              {instance.fullState}
            </Text>
          )}
        </Group>
        <Group>
          <Button
            variant="light"
            color={isStopped ? 'green' : 'red'}
            loading={startingOrStopping}
            leftSection={
              isStopped ? (
                <IconPlayerPlay size={18} stroke={1.5} />
              ) : (
                <IconPlayerStop size={18} stroke={1.5} />
              )
            }
            onClick={() => void toggleStartStop()}
          >
            {t(
              isStopped
                ? 'plugins.modal.instance.start'
                : 'plugins.modal.instance.stop'
            )}
          </Button>
        </Group>

        <Checkbox
          label={t('plugins.home.start-automatically')}
          checked={instance.autoStart}
          onChange={(event) => void setAutoStart(event.currentTarget.checked)}
        />

        <Group>
          <Button
            variant="light"
            leftSection={<IconDevices2 size={18} stroke={1.5} />}
            onClick={() => navigate(`/devices?pluginInstance=${instance.id}`)}
          >
            {t('plugins.modal.instance.attachedDevices')}
          </Button>
        </Group>

        {extraQueries.length > 0 && (
          <>
            <Divider />
            <Title order={4}>{t('plugins.modal.instance.commands')}</Title>
            <Stack gap="xs">
              {extraQueries.map(([query, extraQuery]) => (
                <Group key={query} wrap="nowrap">
                  <Button
                    variant="light"
                    className={classes.extraQueryButton}
                    loading={runningExtraQuery === query}
                    disabled={isStopped}
                    onClick={() => void runExtraQuery(query, extraQuery)}
                  >
                    {extraQuery.name ?? query}
                  </Button>
                  <Text
                    size="sm"
                    c="dimmed"
                    className={classes.extraQueryDescription}
                  >
                    {extraQuery.description}
                  </Text>
                  {extraQueryTasks.states[query] && (
                    <div className={classes.extraQueryStatus}>
                      <ExtraQueryTaskStatus
                        state={extraQueryTasks.states[query]}
                      />
                    </div>
                  )}
                </Group>
              ))}
            </Stack>
          </>
        )}

        {configurationFields.length > 0 && (
          <>
            <Divider />
            <Title order={4}>{t('plugins.modal.instance.configuration')}</Title>
            <form onSubmit={saveConfiguration}>
              <Flex direction="column" gap={10}>
                {configurationFields.map(({ key, path, field }) =>
                  renderPluginField({
                    field,
                    path,
                    pluginKey: key,
                    form,
                  })
                )}
              </Flex>
              <Group justify="flex-end" mt="md">
                <Button
                  type="submit"
                  loading={savingConfiguration}
                  disabled={!form.isDirty()}
                >
                  {t('common.save')}
                </Button>
              </Group>
            </form>
          </>
        )}
      </Stack>

      {extraQueryToFill && (
        <ExtraQueryModal
          query={extraQueryToFill.query}
          extraQuery={extraQueryToFill.extraQuery}
          onClose={() => setExtraQueryToFill(undefined)}
          onSend={(data) =>
            sendExtraQuery(
              extraQueryToFill.query,
              extraQueryToFill.extraQuery,
              data
            )
          }
        />
      )}

      <Modal
        opened={changelogModalOpen}
        onClose={() => setChangelogModalOpen(false)}
        title={t('plugins.modal.instance.changelogTitle', {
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
            <Alert color="red">{t('plugins.modal.instance.changelogError')}</Alert>
            {changelogSource && /^https?:\/\//i.test(changelogSource) && (
              <Anchor
                href={changelogSource}
                target="_blank"
                rel="noopener noreferrer"
                size="sm"
              >
                {t('plugins.modal.instance.openChangelogExternal')}
              </Anchor>
            )}
          </Stack>
        ) : changelogContent ? (
          <TypographyStylesProvider>
            <Markdown>{changelogContent}</Markdown>
          </TypographyStylesProvider>
        ) : (
          <Text size="sm" c="dimmed">
            {t('plugins.modal.instance.noChangelog')}
          </Text>
        )}
      </Modal>
    </Modal>
  );
}

export default PluginInstanceModal;
