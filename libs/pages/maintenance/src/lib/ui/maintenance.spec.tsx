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
    t: (key: string, options?: Record<string, unknown>) =>
      options?.date ? `${key}:${String(options.date)}` : key,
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
  });

  it('renders the 3 maintenance blocks and backup rows with restore confirmation', async () => {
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
});
