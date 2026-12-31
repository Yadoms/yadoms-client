import { axiosInstance } from '@yadoms/shared';
import { PluginsInstancesResponse } from '../model/PluginsInstancesResponse';
import { AvailablePluginsResponse } from '../model/AvailablePluginsResponse';
import type { PluginTask } from '../model/plugin-task.model';
import type { PluginsInstancesEntity } from '../slices/plugins-instances.slice';
import type { AvailablePluginsEntity } from '../slices/available-plugins.slice';

export interface PluginUpdateVersions {
  installed?: string;
  newest?: string[];
  newer?: string[];
  older?: string[];
}

export interface PluginUpdateInfo {
  iconUrl?: string;
  changelogUrl?: string;
  changelog?: string;
  obsolete?: boolean;
  versions?: PluginUpdateVersions;
}

export interface PluginUpdatesResponse {
  plugins?: {
    updateable?: Record<string, PluginUpdateInfo>;
  };
}

class PluginsApi {
  async loadPluginsInstances(
    currentPage = 0,
    pageSize = 10
  ): Promise<PluginsInstancesResponse> {
    try {
      const response = await axiosInstance.get<PluginsInstancesResponse>(
        `/plugins-instances`,
        {
          params: {
            page: currentPage,
            perPage: pageSize,
          },
        }
      );
      if (response.status === 204) {
        return {
          instances: [],
          paging: {
            currentPage: 1,
            totalPage: 1,
            pageSize: 0,
          },
        };
      }
      return response.data;
    } catch (error) {
      console.error('Error fetching plugins instances : ', error);
      throw error;
    }
  }

  async getAllPluginsInstances(): Promise<PluginsInstancesEntity[]> {
    const response = await axiosInstance.get<{
      instances: PluginsInstancesEntity[];
    }>(`/plugins-instances`);
    if (response.status === 204) return [];
    return response.data.instances;
  }

  async getAvailablePlugins(): Promise<AvailablePluginsEntity[]> {
    const response = await axiosInstance.get<AvailablePluginsResponse>(
      `/plugins`,
      { params: { prop: 'type|name|description|version|extraQueries' } }
    );
    if (response.status === 204) return [];
    return response.data.plugins;
  }

  async getAvailablePluginUpdates(): Promise<Record<string, PluginUpdateInfo>> {
    const response = await axiosInstance.get<PluginUpdatesResponse>('/updates');
    if (response.status === 204 || !response.data) {
      return {};
    }
    return response.data.plugins?.updateable ?? {};
  }

  async updatePlugin(
    pluginType: string,
    version: string
  ): Promise<string | undefined> {
    const response = await axiosInstance.post(
      `/updates/plugins/${encodeURIComponent(pluginType)}/${encodeURIComponent(
        version
      )}`
    );
    const location: string | undefined = response.headers?.['location'];
    return location?.match(/tasks\/([^/?#]+)/)?.[1];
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

  async deletePluginsInstance(instanceId: number) {
    await axiosInstance.delete('/plugins-instances/' + instanceId);
  }

  async loadAvailablePlugins(): Promise<AvailablePluginsResponse> {
    try {
      const response = await axiosInstance.get<AvailablePluginsResponse>(
        `/plugins`
        // {
        //   params: {
        //     prop: 'configurationSchema'
        //   }
        // }
      );
      return response.data;
    } catch (error) {
      console.error('Error fetching available plugins : ', error);
      throw error;
    }
  }

  async createPluginsInstance(
    type: string,
    displayName: string,
    configuration: object
  ) {
    try {
      await axiosInstance.post('/plugins-instances', {
        type,
        displayName,
        configuration,
      });
    } catch (error) {
      console.error('Error creating plugin instance : ', error);
      throw error;
    }
  }

  async savePluginsInstance(instanceId: number, data: object) {
    try {
      await axiosInstance.patch('/plugins-instances/' + instanceId, data);
    } catch (error) {
      console.error('Error saving plugin instance : ', error);
      throw error;
    }
  }

  async startStopPluginsInstance(instanceId: number, start: boolean) {
    try {
      await axiosInstance.post(
        '/plugins-instances/' + instanceId + (start ? '/start' : '/stop')
      );
    } catch (error) {
      console.error('Error starting/stoping plugin instance : ', error);
      throw error;
    }
  }

  /**
   * @returns The ID of the created task (undefined if the server didn't provide it)
   */
  async sendExtraQuery(
    instanceId: number,
    query: string,
    data?: object
  ): Promise<string | undefined> {
    try {
      const response = await axiosInstance.post(
        '/plugins-instances/' + instanceId + '/extra-query/' + query,
        data ?? {}
      );
      // Location header format : "tasks/{GUID}"
      const location: string | undefined = response.headers?.['location'];
      const taskId = location?.match(/tasks\/([^/?#]+)/)?.[1];
      if (!taskId)
        console.warn(
          'No task id found in the extra query response (Location header: ' +
            `${location ?? 'not readable'}). ` +
            'Cross-origin requests need "Access-Control-Expose-Headers: Location" on the server.'
        );
      return taskId;
    } catch (error) {
      console.error('Error sending extra query to plugin instance : ', error);
      throw error;
    }
  }

  async getTask(taskId: string): Promise<PluginTask | undefined> {
    try {
      const response = await axiosInstance.get<
        PluginTask | { tasks: PluginTask[] }
      >('/tasks/' + taskId);
      if (response.status === 204) return undefined;
      // Once completed, the server redirects to /tasks/{id}/result
      return 'tasks' in response.data
        ? response.data.tasks[0]
        : (response.data as PluginTask);
    } catch (error) {
      console.error('Error getting task : ', error);
      return undefined;
    }
  }
}

export const pluginsApi = new PluginsApi();
