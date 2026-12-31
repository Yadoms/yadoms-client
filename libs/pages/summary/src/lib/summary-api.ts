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

interface UpdatesApiResponse {
  yadoms?: {
    versions?: {
      newest?: string[];
      newer?: string[];
    };
  };
}

function pickFirstValidVersion(node: unknown): string | null {
  if (typeof node === 'string') {
    return node.length > 0 ? node : null;
  }
  if (Array.isArray(node)) {
    return (
      node.find((v): v is string => typeof v === 'string' && v.length > 0) ??
      null
    );
  }
  if (node && typeof node === 'object') {
    return Object.keys(node).find((k) => k.length > 0) ?? null;
  }
  return null;
}

export async function loadAvailableUpdateVersion(): Promise<string | null> {
  try {
    const response = await axiosInstance.get<UpdatesApiResponse>('/updates');
    if (
      response.status === 204 ||
      !response.data ||
      typeof response.data !== 'object'
    ) {
      return null;
    }
    const versions = response.data.yadoms?.versions as
      | { installed?: string; newest?: unknown }
      | undefined;
    return pickFirstValidVersion(versions?.newest);
  } catch (error) {
    console.error('Error fetching available updates:', error);
    return null;
  }
}
