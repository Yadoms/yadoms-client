import { Badge, Box } from '@mantine/core';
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

function StatePrefix({ state }: { state: PuginsInstancesState }) {
  return (
    <Box component="span" tt="uppercase">
      {state}
    </Box>
  );
}

function getStateLabel(state: PuginsInstancesState, message?: string) {
  if (!message) {
    return <StatePrefix state={state} />;
  }
  switch (state) {
    case PuginsInstancesState.Error:
      return (
        <>
          <StatePrefix state={state} /> : {message}
        </>
      );
    case PuginsInstancesState.Custom:
      return message;
    default:
      return <StatePrefix state={state} />;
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
    <Badge color={stateColors[state] ?? 'gray'} variant="light" tt="none">
      {getStateLabel(state, message)}
    </Badge>
  );
}

export default PluginStateBadge;
