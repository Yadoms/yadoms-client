import { axiosInstance } from '@yadoms/shared';

interface SystemInformationsResponse {
  platform: string;
  platformFamily: string;
  yadomsVersion: string;
  startupTime: string;
  executablePath: string;
  serverReady: boolean;
  database: {
    version: string;
    size: number;
  };
  databaseEngine: {
    type: string;
    version: string;
  };
  backupSupported: boolean;
  developerMode: boolean;
}

export interface ServerLocation {
  status?: string;
  latitude: number;
  longitude: number;
  altitude: number;
  timezone?: string;
}

export interface ServerConfigurationResponse {
  firstStart?: boolean;
  location: ServerLocation;
  basicAuthentication?: {
    active: boolean;
    user: string;
    password?: string;
  };
}

export async function loadSystemInformations(): Promise<SystemInformationsResponse> {
  try {
    const response = await axiosInstance.get<SystemInformationsResponse>(
      `/system/information`
    );
    return response.data;
  } catch (error) {
    console.error('Error fetching system information:', error);
    throw error;
  }
}

export async function loadServerConfiguration(): Promise<ServerConfigurationResponse> {
  try {
    const response = await axiosInstance.get<ServerConfigurationResponse>(
      `/configurations/server`
    );
    return response.data;
  } catch (error) {
    console.error('Error fetching server configuration:', error);
    throw error;
  }
}

export async function updateServerLocation(
  location: Pick<ServerLocation, 'latitude' | 'longitude' | 'altitude'>
): Promise<void> {
  try {
    await axiosInstance.patch(`/configurations/server`, { location });
  } catch (error) {
    console.error('Error updating server location:', error);
    throw error;
  }
}
