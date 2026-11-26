import { axiosInstance, parseYadomsDate } from '@yadoms/shared';
import {
  KeywordsResponse,
  Acquisition,
  AcquisitionsResponse,
} from '../model/KeywordsResponse';
import type { AccessMode, KeywordEntity } from '../slices/keywords.slice';

export function formatKeywordLabel(
  keyword: Pick<KeywordEntity, 'deviceId' | 'friendlyName'>,
  deviceFriendlyName?: string
): string {
  return `${deviceFriendlyName ?? keyword.deviceId} - ${keyword.friendlyName}`;
}

class KeywordsApi {
  async loadKeywords(
    currentPage?: number,
    pageSize?: number,
    capacityNames?: string[]
  ): Promise<KeywordsResponse> {
    try {
      const response = await axiosInstance.get<KeywordsResponse>(`/keywords`, {
        params: {
          page: currentPage,
          perPage: pageSize,
          'from-capacity-name': capacityNames?.length
            ? capacityNames.join('|')
            : undefined,
        },
      });
      if (response.status === 204) {
        return {
          keywords: [],
          paging: {
            currentPage: 1,
            totalPage: 1,
            pageSize: 0,
          },
        };
      }
      return response.data;
    } catch (error) {
      console.error('Error fetching keywords : ', error);
      throw error;
    }
  }

  async sendCommand(keywordId: number, command: string) {
    try {
      await axiosInstance.post(
        '/keywords/' + keywordId + '/command/' + encodeURIComponent(command)
      );
    } catch (error) {
      console.error('Error starting/stoping plugin instance : ', error);
      throw error;
    }
  }

  async getKeywords(keywordIds: number[]): Promise<KeywordEntity[]> {
    if (keywordIds.length === 0) return [];

    const response = await axiosInstance.get(
      `/keywords/${keywordIds.join('|')}`
    );
    if (response.status === 204) return [];

    // Server returns the keyword itself when only one is requested
    return response.data.keywords ?? [response.data];
  }

  async getPluginStateKeywords(
    capacityNames: string[]
  ): Promise<KeywordEntity[]> {
    // Server excludes plugin state keywords unless explicitly requested
    const response = await axiosInstance.get<KeywordsResponse>(`/keywords`, {
      params: {
        'from-capacity-name': capacityNames.join('|'),
        withPluginStateKeywords: true,
      },
    });
    if (response.status === 204) return [];
    return response.data.keywords;
  }

  async getDeviceKeywords(
    deviceId: number,
    capacityNames: string[],
    accessMode?: AccessMode
  ): Promise<KeywordEntity[]> {
    const response = await axiosInstance.get<KeywordsResponse>(`/keywords`, {
      params: {
        'from-device-id': deviceId,
        'from-capacity-name': capacityNames.length
          ? capacityNames.join('|')
          : undefined,
        'from-access-mode': accessMode,
      },
    });
    if (response.status === 204) return [];
    return response.data.keywords;
  }

  async renameKeyword(keywordId: number, friendlyName: string) {
    await axiosInstance.patch(`/keywords/${keywordId}`, {
      'friendly-name': friendlyName,
    });
  }

  async getFriendlyNames(keywordIds: number[]): Promise<Map<number, string>> {
    const friendlyNames = new Map<number, string>();
    for (const keyword of await this.getKeywords(keywordIds)) {
      friendlyNames.set(keyword.id, keyword.friendlyName);
    }
    return friendlyNames;
  }

  async getLatestAcquisitions(
    keywordIds: number[],
    limit = 1
  ): Promise<AcquisitionsResponse> {
    try {
      const ids = keywordIds.join('|');
      const response = await axiosInstance.get<AcquisitionsResponse>(
        `/keywords/${ids}/acquisitions`,
        {
          params: {
            limit,
          },
        }
      );

      // Adapt date format from API to Acquisition type
      console.debug('Raw acquisitions response from API : ', response.data);
      for (const item of response.data.acquisitions) {
        for (const acq of item.acquisitions) {
          if (typeof acq.date === 'string') {
            acq.date = parseYadomsDate(acq.date);
          }
        }
      }

      return response.data;
    } catch (error) {
      console.error('Error fetching latest acquisitions:', error);
      throw error;
    }
  }

  async getLatestAcquisition(
    keywordId: number
  ): Promise<Acquisition | undefined> {
    const acquisitions = await keywordsApi.getLatestAcquisitions([keywordId]);
    const keywordAcquisitions = acquisitions.acquisitions.find(
      (item) => item.keywordId === keywordId
    );
    return keywordAcquisitions?.acquisitions[0] || undefined;
  }
}

export const keywordsApi = new KeywordsApi();
