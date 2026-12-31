import { axiosInstance, TaskUpdate } from '@yadoms/shared';

export interface MaintenancePackageFile {
  size: number;
  modificationDate: string;
  path: string;
  url: string;
}

export interface BackupsResponse {
  backups: MaintenancePackageFile[];
  inProgress?: string;
}

export interface LogsResponse {
  logs: MaintenancePackageFile[];
  inProgress?: string;
}

export interface AcquisitionsExportsResponse {
  acquisitions: MaintenancePackageFile[];
  inProgress?: string;
}

export interface YadomsUpdateVersions {
  installed?: string;
  newest?: string[];
  newer?: string[];
  older?: string[];
}

export interface UpdatesResponse {
  yadoms?: {
    changelogUrl?: string;
    changelog?: string;
    versions?: YadomsUpdateVersions;
  };
}

export function extractTaskId(locationHeader?: string): string | undefined {
  return locationHeader?.match(/tasks\/([^/?#]+)/)?.[1];
}

export type MaintenanceCategory = 'backups' | 'logs' | 'acquisitions';

export function getPackageDownloadUrl(
  category: MaintenanceCategory,
  url: string
): string {
  const baseUrl = (axiosInstance.defaults.baseURL ?? '/rest/v2').replace(
    /\/+$/,
    ''
  );
  return `${baseUrl}/maintenance/${category}/${encodeURIComponent(
    url
  )}/download`;
}

export function triggerPackageDownload(
  category: MaintenanceCategory,
  url: string
): void {
  const link = document.createElement('a');
  link.href = getPackageDownloadUrl(category, url);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

class MaintenanceApi {
  async getBackups(): Promise<BackupsResponse> {
    const response = await axiosInstance.get<BackupsResponse>(
      '/maintenance/backups'
    );
    if (response.status === 204) {
      return { backups: [] };
    }
    return {
      backups: response.data.backups ?? [],
      inProgress: response.data.inProgress,
    };
  }

  async createBackup(): Promise<string | undefined> {
    const response = await axiosInstance.post('/maintenance/backups');
    return extractTaskId(response.headers?.['location']);
  }

  async deleteBackup(url: string): Promise<void> {
    await axiosInstance.delete(
      `/maintenance/backups/${encodeURIComponent(url)}`
    );
  }

  async deleteAllBackups(): Promise<void> {
    await axiosInstance.delete('/maintenance/backups');
  }

  async restoreBackup(url: string): Promise<string | undefined> {
    const response = await axiosInstance.put(
      `/maintenance/backups/${encodeURIComponent(url)}/restore`
    );
    return extractTaskId(response.headers?.['location']);
  }

  async uploadBackup(
    file: File,
    onProgress?: (percent: number) => void
  ): Promise<void> {
    const formData = new FormData();
    formData.append('backup-file', file);
    await axiosInstance.post('/maintenance/backups/upload', formData, {
      onUploadProgress: (progressEvent) => {
        if (onProgress && progressEvent.total) {
          const percent = Math.round(
            (progressEvent.loaded * 100) / progressEvent.total
          );
          onProgress(percent);
        }
      },
    });
  }

  async getLogs(): Promise<LogsResponse> {
    const response = await axiosInstance.get<LogsResponse>('/maintenance/logs');
    if (response.status === 204) {
      return { logs: [] };
    }
    return {
      logs: response.data.logs ?? [],
      inProgress: response.data.inProgress,
    };
  }

  async createLogsPackage(): Promise<string | undefined> {
    const response = await axiosInstance.post('/maintenance/logs');
    return extractTaskId(response.headers?.['location']);
  }

  async deleteLogsPackage(url?: string): Promise<void> {
    const endpoint = url
      ? `/maintenance/logs/${encodeURIComponent(url)}`
      : '/maintenance/logs';
    await axiosInstance.delete(endpoint);
  }

  async getAcquisitionsExports(): Promise<AcquisitionsExportsResponse> {
    const response = await axiosInstance.get<AcquisitionsExportsResponse>(
      '/maintenance/acquisitions'
    );
    if (response.status === 204) {
      return { acquisitions: [] };
    }
    return {
      acquisitions: response.data.acquisitions ?? [],
      inProgress: response.data.inProgress,
    };
  }

  async createAcquisitionsExport(
    keywordId: number
  ): Promise<string | undefined> {
    const body = new URLSearchParams({ id: String(keywordId) });
    const response = await axiosInstance.post(
      '/maintenance/acquisitions',
      body.toString(),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      }
    );
    return extractTaskId(response.headers?.['location']);
  }

  async deleteAcquisitionsExport(url?: string): Promise<void> {
    const endpoint = url
      ? `/maintenance/acquisitions/${encodeURIComponent(url)}`
      : '/maintenance/acquisitions';
    await axiosInstance.delete(endpoint);
  }

  async getTask(taskId: string): Promise<TaskUpdate | undefined> {
    try {
      const response = await axiosInstance.get<
        TaskUpdate | { tasks: TaskUpdate[] }
      >(`/tasks/${encodeURIComponent(taskId)}`);
      if (response.status === 204) return undefined;
      return 'tasks' in response.data
        ? response.data.tasks[0]
        : (response.data as TaskUpdate);
    } catch (error) {
      console.error('Error getting task:', error);
      return undefined;
    }
  }

  async getAvailableUpdates(
    includePrereleases: boolean
  ): Promise<UpdatesResponse | null> {
    const endpoint = includePrereleases
      ? '/updates?include-prereleases'
      : '/updates';
    const response = await axiosInstance.get<UpdatesResponse>(endpoint);
    if (response.status === 204 || !response.data) {
      return null;
    }
    return response.data;
  }

  async getSystemVersion(): Promise<string | undefined> {
    const response = await axiosInstance.get<{ yadomsVersion?: string }>(
      '/system/information'
    );
    return response.data?.yadomsVersion;
  }

  async forceCheckUpdates(): Promise<void> {
    await axiosInstance.post('/updates/forcecheck');
  }

  async updateYadoms(version: string): Promise<string | undefined> {
    const response = await axiosInstance.post(
      `/updates/yadoms/${encodeURIComponent(version)}`
    );
    return extractTaskId(response.headers?.['location']);
  }

  async getChangelog(changelogSource: string): Promise<string> {
    if (
      !/^https?:\/\//i.test(changelogSource) &&
      !changelogSource.startsWith('/')
    ) {
      return changelogSource;
    }
    const response = await fetch(changelogSource);
    if (!response.ok) {
      throw new Error(`Failed to fetch changelog: ${response.status}`);
    }
    return response.text();
  }
}

export const maintenanceApi = new MaintenanceApi();
