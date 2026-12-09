import { Progress, Stack, Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { ExtraQueryTaskState } from './use-extra-query-tasks';

export interface ExtraQueryTaskStatusProps {
  state: ExtraQueryTaskState;
}

export function ExtraQueryTaskStatus({ state }: ExtraQueryTaskStatusProps) {
  const { t } = useTranslation();
  const { task } = state;
  const status = task?.status;
  const normalizedStatus = status?.toLowerCase();
  const progression = task?.progression ?? 0;

  if (normalizedStatus === 'success') {
    return (
      <Text size="sm" c="green" lineClamp={2}>
        {task?.message || status}
      </Text>
    );
  }

  if (normalizedStatus === 'error' || normalizedStatus === 'fail') {
    return (
      <Text size="sm" c="red" lineClamp={2}>
        {task?.message || status}
      </Text>
    );
  }

  if (normalizedStatus === 'started' && progression > 0) {
    return (
      <Stack gap={2}>
        <Progress
          value={Math.min(progression, 100)}
          size="sm"
          animated
          aria-label={task?.message}
        />
        {task?.message && (
          <Text size="xs" c="dimmed" lineClamp={1}>
            {task.message}
          </Text>
        )}
      </Stack>
    );
  }

  // Query just sent, no information yet about the task, or task started with no progression
  return (
    <Text size="sm" c="dimmed">
      {t('plugins.modal.instance.extraQueryTaskSent')}
    </Text>
  );
}

export default ExtraQueryTaskStatus;
