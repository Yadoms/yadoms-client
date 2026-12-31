import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { openConfirmModal } from '@mantine/modals';
import { YadomsConnectionContext } from '@yadoms/shared';
import { devicesApi, keywordsApi } from '@yadoms/domain/keywords';
import { maintenanceApi } from '../maintenance-api';
import { Maintenance } from './maintenance';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) => {
      if (options?.date) return `${key}:${String(options.date)}`;
      if (options?.version) return `${key}:${String(options.version)}`;
      return key;
    },
    i18n: { language: 'en' },
  }),
}));

vi.mock('@mantine/modals', () => ({
  openConfirmModal: vi.fn(),
}));

vi.mock('@yadoms/domain/keywords', () => ({
  devicesApi: {
    getDevices: vi.fn(),
  },
  keywordsApi: {
    getDeviceKeywords: vi.fn(),
  },
}));

vi.mock('../maintenance-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../maintenance-api')>();
  return {
    ...actual,
    triggerPackageDownload: vi.fn(),
    maintenanceApi: {
      getBackups: vi.fn(),
      createBackup: vi.fn(),
      deleteBackup: vi.fn(),
      deleteAllBackups: vi.fn(),
      restoreBackup: vi.fn(),
      uploadBackup: vi.fn(),
      getLogs: vi.fn(),
      createLogsPackage: vi.fn(),
      getAcquisitionsExports: vi.fn(),
      createAcquisitionsExport: vi.fn(),
      getTask: vi.fn(),
      getAvailableUpdates: vi.fn(),
      getSystemVersion: vi.fn(),
      forceCheckUpdates: vi.fn(),
      updateYadoms: vi.fn(),
      getChangelog: vi.fn(),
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

const mockNotifyBlockingTaskStarted = vi.fn();

function renderMaintenance() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MantineProvider>
        <YadomsConnectionContext.Provider
          value={{
            connected: true,
            serverCurrentTime: new Date(),
            blockingTask: null,
            blockingTaskError: null,
            clearBlockingTaskError: vi.fn(),
            notifyBlockingTaskStarted: mockNotifyBlockingTaskStarted,
            subscribeToKeywordAcquisitions: vi.fn(),
            subscribeToTaskUpdates: vi.fn(() => () => undefined),
          }}
        >
          <Maintenance />
        </YadomsConnectionContext.Provider>
      </MantineProvider>
    </QueryClientProvider>
  );
}

describe('Maintenance', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(devicesApi.getDevices).mockResolvedValue([
      {
        id: 1,
        pluginInstance: 10,
        friendlyName: 'Thermometer',
        model: 'DS18B20',
        type: 'temp',
        blacklisted: false,
        deletable: true,
      },
    ]);
    vi.mocked(keywordsApi.getDeviceKeywords).mockResolvedValue([]);
    vi.mocked(maintenanceApi.getTask).mockResolvedValue(undefined);
    vi.mocked(maintenanceApi.getAvailableUpdates).mockResolvedValue({
      yadoms: {
        versions: {
          installed: '2.5.0',
        },
      },
    });
    vi.mocked(maintenanceApi.getSystemVersion).mockResolvedValue('2.5.0');
  });

  it('renders the 4 maintenance blocks with Update first and backup rows with restore confirmation', async () => {
    vi.mocked(maintenanceApi.getBackups).mockResolvedValue({
      backups: [
        {
          size: 2048,
          modificationDate: '20261228T100000',
          path: 'backups/backup_1.zip',
          url: 'backup_1.zip',
        },
      ],
    });

    renderMaintenance();

    const headings = screen.getAllByRole('heading', { level: 4 });
    expect(headings.map((h) => h.textContent)).toEqual([
      'maintenance.updates.title',
      'maintenance.backups.title',
      'maintenance.logs.title',
      'maintenance.acquisitions.title',
    ]);

    expect(screen.getByText('maintenance.updates.title')).toBeTruthy();
    expect(screen.getByText('maintenance.backups.title')).toBeTruthy();
    expect(screen.getByText('maintenance.logs.title')).toBeTruthy();
    expect(screen.getByText('maintenance.acquisitions.title')).toBeTruthy();

    expect(
      screen.getByRole('button', { name: 'maintenance.backups.create' })
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'maintenance.backups.deleteAll' })
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'maintenance.backups.upload' })
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'maintenance.logs.download' })
    ).toBeTruthy();

    const expectedDate = new Date(2026, 11, 28, 10, 0, 0).toLocaleString('en');

    await waitFor(() => {
      expect(screen.getByText('2 KB')).toBeTruthy();
      expect(screen.getByText(expectedDate)).toBeTruthy();
    });
    expect(screen.queryByText('20261228T100000')).toBeNull();

    const restoreBtn = screen.getByRole('button', {
      name: 'maintenance.backups.restore',
    });
    expect(restoreBtn.hasAttribute('disabled')).toBe(false);

    fireEvent.click(restoreBtn);
    expect(openConfirmModal).toHaveBeenCalledTimes(1);
    const modalArg = vi.mocked(openConfirmModal).mock.calls[0][0];
    const { container: modalContainer } = render(
      <MantineProvider>{modalArg.children}</MantineProvider>
    );
    expect(modalContainer.textContent).toContain(expectedDate);
  });

  it('disables create and restore buttons and displays progression when a backup is already in progress on entry', async () => {
    vi.mocked(maintenanceApi.getBackups).mockResolvedValue({
      backups: [
        {
          size: 1024,
          modificationDate: '20261228T100000',
          path: 'backups/backup_1.zip',
          url: 'backup_1.zip',
        },
      ],
      inProgress: 'tasks/1234-5678',
    });
    vi.mocked(maintenanceApi.getTask).mockResolvedValue({
      uuid: '1234-5678',
      progression: 45,
      message: 'Compressing backup...',
      status: 'Started',
    });

    renderMaintenance();

    await waitFor(() => {
      expect(screen.getByText('1 KB')).toBeTruthy();
      expect(maintenanceApi.getTask).toHaveBeenCalledWith('1234-5678');
      expect(screen.getByText('Compressing backup...')).toBeTruthy();
    });

    const progressBar = screen.getByRole('progressbar', {
      name: 'Compressing backup...',
    });
    expect(progressBar.getAttribute('aria-valuenow')).toBe('45');

    const createBtn = screen.getByRole('button', {
      name: 'maintenance.backups.create',
    });
    const restoreBtn = screen.getByRole('button', {
      name: 'maintenance.backups.restore',
    });

    expect(createBtn.hasAttribute('disabled')).toBe(true);
    expect(restoreBtn.hasAttribute('disabled')).toBe(true);
  });

  it('refreshes backups when creating a backup fails (e.g. another backup is already in progress)', async () => {
    vi.mocked(maintenanceApi.getBackups)
      .mockResolvedValueOnce({ backups: [] })
      .mockResolvedValueOnce({
        backups: [],
        inProgress: 'tasks/other-client-backup',
      });
    vi.mocked(maintenanceApi.createBackup).mockRejectedValueOnce(
      new Error('task already in progress')
    );

    renderMaintenance();

    const createBtn = await screen.findByRole('button', {
      name: 'maintenance.backups.create',
    });
    expect(createBtn.hasAttribute('disabled')).toBe(false);

    fireEvent.click(createBtn);

    await waitFor(() => {
      expect(maintenanceApi.createBackup).toHaveBeenCalledTimes(1);
      expect(maintenanceApi.getBackups).toHaveBeenCalledTimes(2);
      expect(createBtn.hasAttribute('disabled')).toBe(true);
    });
  });

  it('triggers blocking splashscreen when restoring a backup succeeds', async () => {
    vi.mocked(maintenanceApi.getBackups).mockResolvedValue({
      backups: [
        {
          size: 1024,
          modificationDate: '20261230T100000',
          path: '/backups/backup_1.zip',
          url: 'backup_1.zip',
        },
      ],
    });
    vi.mocked(maintenanceApi.restoreBackup).mockResolvedValue('restore-task-1');
    vi.mocked(openConfirmModal).mockImplementation((modalConfig) => {
      modalConfig.onConfirm?.();
      return '';
    });

    renderMaintenance();

    const restoreBtn = await screen.findByRole('button', {
      name: 'maintenance.backups.restore',
    });
    fireEvent.click(restoreBtn);

    await waitFor(() => {
      expect(maintenanceApi.restoreBackup).toHaveBeenCalledWith('backup_1.zip');
      expect(mockNotifyBlockingTaskStarted).toHaveBeenCalledWith(
        'restore-task-1',
        'restoreBackup'
      );
    });
  });

  it('displays current version and up-to-date message with disabled update button when no update is available', async () => {
    vi.mocked(maintenanceApi.getBackups).mockResolvedValue({ backups: [] });
    vi.mocked(maintenanceApi.getAvailableUpdates).mockResolvedValue({
      yadoms: {
        versions: {
          installed: '2.5.1',
        },
      },
    });

    renderMaintenance();

    await waitFor(() => {
      expect(
        screen.getByText('maintenance.updates.currentVersion:2.5.1')
      ).toBeTruthy();
      expect(screen.getByText('maintenance.updates.upToDate')).toBeTruthy();
    });

    const updateBtn = screen.getByRole('button', {
      name: 'maintenance.updates.update',
    });
    expect(updateBtn.hasAttribute('disabled')).toBe(true);
  });

  it('displays available update, enables update button, and triggers confirmation and blocking task on confirm', async () => {
    vi.mocked(maintenanceApi.getBackups).mockResolvedValue({ backups: [] });
    vi.mocked(maintenanceApi.getAvailableUpdates).mockResolvedValue({
      yadoms: {
        versions: {
          installed: '2.5.0',
          newest: ['2.6.0'],
          newer: ['2.6.0'],
        },
      },
    });
    vi.mocked(maintenanceApi.updateYadoms).mockResolvedValue('update-task-1');
    vi.mocked(openConfirmModal).mockImplementation((modalConfig) => {
      modalConfig.onConfirm?.();
      return '';
    });

    renderMaintenance();

    await waitFor(() => {
      expect(
        screen.getByText('maintenance.updates.available:2.6.0')
      ).toBeTruthy();
    });

    const updateBtn = screen.getByRole('button', {
      name: 'maintenance.updates.update',
    });
    expect(updateBtn.hasAttribute('disabled')).toBe(false);

    fireEvent.click(updateBtn);

    expect(openConfirmModal).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(maintenanceApi.updateYadoms).toHaveBeenCalledWith('2.6.0');
      expect(mockNotifyBlockingTaskStarted).toHaveBeenCalledWith(
        'update-task-1',
        'common:yadoms.update'
      );
    });
  });

  it('fetches prerelease updates when checkbox is checked and forces check on button click', async () => {
    vi.mocked(maintenanceApi.getBackups).mockResolvedValue({ backups: [] });
    vi.mocked(maintenanceApi.getAvailableUpdates)
      .mockResolvedValueOnce({
        yadoms: {
          versions: {
            installed: '2.5.0',
          },
        },
      })
      .mockResolvedValueOnce({
        yadoms: {
          versions: {
            installed: '2.5.0',
            newest: ['2.6.0-beta.1'],
          },
        },
      });
    vi.mocked(maintenanceApi.forceCheckUpdates).mockResolvedValue();

    renderMaintenance();

    await waitFor(() => {
      expect(maintenanceApi.getAvailableUpdates).toHaveBeenCalledWith(false);
    });

    const prereleaseCheckbox = screen.getByRole('checkbox', {
      name: 'maintenance.updates.includePrereleases',
    });
    fireEvent.click(prereleaseCheckbox);

    await waitFor(() => {
      expect(maintenanceApi.getAvailableUpdates).toHaveBeenCalledWith(true);
      expect(
        screen.getByText('maintenance.updates.available:2.6.0-beta.1')
      ).toBeTruthy();
    });

    const checkBtn = screen.getByRole('button', {
      name: 'maintenance.updates.checkNow',
    });
    fireEvent.click(checkBtn);

    await waitFor(() => {
      expect(maintenanceApi.forceCheckUpdates).toHaveBeenCalledTimes(1);
    });
  });

  it('opens a modal with rendered markdown changelog when clicking the available update message', async () => {
    vi.mocked(maintenanceApi.getBackups).mockResolvedValue({ backups: [] });
    vi.mocked(maintenanceApi.getAvailableUpdates).mockResolvedValue({
      yadoms: {
        changelogUrl: 'https://www.yadoms.com/changelog.md',
        versions: {
          installed: '2.5.0',
          newest: ['2.5.3'],
        },
      },
    });
    vi.mocked(maintenanceApi.getChangelog).mockResolvedValue(
      '## Release 2.5.3\n\n- Fix bug'
    );

    renderMaintenance();

    const availableBtn = await screen.findByRole('button', {
      name: 'maintenance.updates.available:2.5.3',
    });
    fireEvent.click(availableBtn);

    await waitFor(() => {
      expect(maintenanceApi.getChangelog).toHaveBeenCalledWith(
        'https://www.yadoms.com/changelog.md'
      );
      expect(screen.getByText('Release 2.5.3')).toBeTruthy();
      expect(screen.getByText('Fix bug')).toBeTruthy();
    });
  });
});
