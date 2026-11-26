import { axiosInstance } from '@yadoms/shared';
import { PluginsInstancesResponse } from '../model/PluginsInstancesResponse';
import { AvailablePluginsResponse } from '../model/AvailablePluginsResponse';
import type { PluginsInstancesEntity } from '../slices/plugins-instances.slice';
import type { AvailablePluginsEntity } from '../slices/available-plugins.slice';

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
      { params: { prop: 'type|name|description|extraQueries' } }
    );
    if (response.status === 204) return [];
    return response.data.plugins;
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

  async sendExtraQuery(instanceId: number, query: string, data?: object) {
    try {
      await axiosInstance.post(
        '/plugins-instances/' + instanceId + '/extra-query/' + query,
        data ?? {}
      );
    } catch (error) {
      console.error('Error sending extra query to plugin instance : ', error);
      throw error;
    }
  }
}

export const pluginsApi = new PluginsApi();
