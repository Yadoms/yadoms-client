import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { openConfirmModal } from '@mantine/modals';
import { MemoryRouter } from 'react-router-dom';
import { TaskUpdate, YadomsConnectionContext } from '@yadoms/shared';
import {
  AvailablePluginsEntity,
  pluginsApi,
  PluginsInstancesEntity,
  PuginsInstancesState,
} from '@yadoms/domain/plugins';
import { PluginInstanceModal } from './plugin-instance-modal';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) => {
      if (options?.version && options?.name) {
        return `${key}:${String(options.name)}:${String(options.version)}`;
      }
      if (options?.version) return `${key}:${String(options.version)}`;
      return key;
    },
    i18n: { language: 'en' },
  }),
}));

vi.mock('@mantine/modals', () => ({
  openConfirmModal: vi.fn(),
}));

vi.mock('@mantine/notifications', () => ({
  notifications: {
    show: vi.fn(),
  },
}));

vi.mock('@yadoms/domain/plugins', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@yadoms/domain/plugins')>();
  return {
    ...actual,
    pluginsApi: {
      getAvailablePluginUpdates: vi.fn(),
      updatePlugin: vi.fn(),
      getChangelog: vi.fn(),
      getTask: vi.fn(),
      savePluginsInstance: vi.fn(),
      startStopPluginsInstance: vi.fn(),
      deletePluginsInstance: vi.fn(),
      sendExtraQuery: vi.fn(),
    },
  };
});

beforeAll(() => {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  window.ResizeObserver = vi.fn().mockImplementation(() => ({
    observe: vi.fn(),
    unobserve: vi.fn(),
    disconnect: vi.fn(),
  }));
});

const baseInstance: PluginsInstancesEntity = {
  id: 1,
  displayName: 'My IPX800',
  type: 'IPX800',
  autoStart: true,
  state: PuginsInstancesState.Running,
  fullState: '',
  configuration: {},
};

const basePlugin: AvailablePluginsEntity = {
  name: 'IPX800',
  description: 'IPX800 plugin description',
  type: 'IPX800',
  version: '1.0.0',
  author: 'Yadoms',
  url: '',
  supportManuallyCreatedDevice: false,
  supportDeviceRemovedNotification: false,
  configuration: {},
};

function renderModal(
  subscribeToTaskUpdates?: (
    listener: (task: TaskUpdate) => void
  ) => () => void
) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <MantineProvider>
          <YadomsConnectionContext.Provider
            value={{
              connected: true,
              serverCurrentTime: new Date(),
              blockingTask: null,
              blockingTaskError: null,
              clearBlockingTaskError: vi.fn(),
              notifyBlockingTaskStarted: vi.fn(),
              subscribeToKeywordAcquisitions: vi.fn(),
              subscribeToTaskUpdates:
                subscribeToTaskUpdates ?? vi.fn(() => () => undefined),
            }}
          >
            <PluginInstanceModal
              instance={baseInstance}
              plugin={basePlugin}
              onClose={vi.fn()}
              onInstanceChanged={vi.fn().mockResolvedValue(undefined)}
            />
          </YadomsConnectionContext.Provider>
        </MantineProvider>
      </QueryClientProvider>
    </MemoryRouter>
  );
}

describe('PluginInstanceModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(pluginsApi.getTask).mockResolvedValue(undefined);
  });

  it('displays current version and up-to-date message with disabled update button when no update is available', async () => {
    vi.mocked(pluginsApi.getAvailablePluginUpdates).mockResolvedValue({
      IPX800: {
        versions: {
          installed: '1.0.0',
        },
      },
    });

    renderModal();

    await waitFor(() => {
      expect(
        screen.getByText('plugins.modal.instance.currentVersion:1.0.0')
      ).toBeTruthy();
      expect(screen.getByText('plugins.modal.instance.upToDate')).toBeTruthy();
    });

    const updateBtn = screen.getByRole('button', {
      name: 'plugins.modal.instance.update',
    });
    expect(updateBtn.hasAttribute('disabled')).toBe(true);
  });

  it('displays available update, opens changelog modal on click, and triggers update on confirm', async () => {
    let taskListener: ((task: TaskUpdate) => void) | undefined;
    vi.mocked(pluginsApi.getAvailablePluginUpdates).mockResolvedValue({
      IPX800: {
        changelogUrl: 'https://www.yadoms.com/plugins/ipx800/changelog.md',
        versions: {
          installed: '1.0.0',
          newest: ['5.0.0'],
        },
      },
    });
    vi.mocked(pluginsApi.getChangelog).mockResolvedValue(
      '## Release 5.0.0\n\n- New features'
    );
    vi.mocked(pluginsApi.updatePlugin).mockResolvedValue('plugin-task-1');
    vi.mocked(openConfirmModal).mockImplementation((modalConfig) => {
      modalConfig.onConfirm?.();
      return '';
    });

    renderModal((listener) => {
      taskListener = listener;
      return () => undefined;
    });

    const availableBtn = await screen.findByRole('button', {
      name: 'plugins.modal.instance.updateAvailable:5.0.0',
    });
    fireEvent.click(availableBtn);

    await waitFor(() => {
      expect(pluginsApi.getChangelog).toHaveBeenCalledWith(
        'https://www.yadoms.com/plugins/ipx800/changelog.md'
      );
      expect(screen.getByText('Release 5.0.0')).toBeTruthy();
      expect(screen.getByText('New features')).toBeTruthy();
    });

    const updateBtn = screen.getByRole('button', {
      name: 'plugins.modal.instance.update',
    });
    expect(updateBtn.hasAttribute('disabled')).toBe(false);

    fireEvent.click(updateBtn);
    expect(openConfirmModal).toHaveBeenCalledTimes(1);

    await waitFor(() => {
      expect(pluginsApi.updatePlugin).toHaveBeenCalledWith('IPX800', '5.0.0');
    });

    taskListener?.({
      uuid: 'plugin-task-1',
      status: 'Success',
      progression: 100,
    });

    await waitFor(() => {
      expect(updateBtn.hasAttribute('data-loading')).toBe(false);
    });
  });
});
