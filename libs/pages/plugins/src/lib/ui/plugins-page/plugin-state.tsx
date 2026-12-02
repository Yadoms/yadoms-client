import { Badge } from '@mantine/core';
import { PuginsInstancesState } from '@yadoms/domain/plugins';

const stateColors: Record<PuginsInstancesState, string> = {
  [PuginsInstancesState.Unknown]: 'yellow',
  [PuginsInstancesState.Error]: 'red',
  [PuginsInstancesState.Stopped]: 'blue',
  [PuginsInstancesState.Running]: 'green',
  [PuginsInstancesState.Custom]: 'yellow',
  [PuginsInstancesState.WaitDebugger]: 'yellow',
};

export function pluginStateHasMessage(state: PuginsInstancesState): boolean {
  return (
    state === PuginsInstancesState.Error ||
    state === PuginsInstancesState.Custom
  );
}

function getStateLabel(state: PuginsInstancesState, message?: string): string {
  if (!message) {
    return state;
  }
  switch (state) {
    case PuginsInstancesState.Error:
      return `${state} : ${message}`;
    case PuginsInstancesState.Custom:
      return message;
    default:
      return state;
  }
}

export function PluginStateBadge({
  state,
  message,
}: {
  state: PuginsInstancesState;
  message?: string;
}) {
  return (
    <Badge color={stateColors[state] ?? 'gray'} variant="light">
      {getStateLabel(state, message)}
    </Badge>
  );
}

export default PluginStateBadge;
