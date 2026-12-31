import { Progress, Stack, Text } from '@mantine/core';
import { TaskUpdate } from '@yadoms/shared';

interface TaskProgressProps {
  task?: TaskUpdate;
  inProgress: boolean;
  defaultMessage?: string;
}

export function TaskProgress({
  task,
  inProgress,
  defaultMessage,
}: TaskProgressProps) {
  if (!inProgress) return null;

  const progression = task?.progression ?? 0;
  const message = task?.message || defaultMessage;

  return (
    <Stack gap={4} mt="sm" maw={420}>
      <Progress
        value={progression > 0 ? Math.min(progression, 100) : 100}
        size="sm"
        animated
        aria-label={message}
      />
      {message && (
        <Text size="xs" c="dimmed">
          {message}
        </Text>
      )}
    </Stack>
  );
}

export default TaskProgress;
