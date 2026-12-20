import axios from 'axios';

const API_URL = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '');

export const apiBaseUrl = API_URL || null;
export const isApiConfigured = Boolean(API_URL);

export const httpClient = axios.create({
  baseURL: API_URL,
  timeout: 15_000,
});

let accessToken: string | null = null;
let unauthorizedHandler: ((code?: string) => void) | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function setUnauthorizedHandler(handler: ((code?: string) => void) | null) {
  unauthorizedHandler = handler;
}

httpClient.interceptors.request.use((config) => {
  if (accessToken && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

httpClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isAxiosError(error) && error.response?.status === 401 && accessToken) {
      const url = error.config?.url ?? '';
      const isLoginEndpoint =
        url.includes('/auth/google') || url.includes('/auth/login');
      if (!isLoginEndpoint) {
        const code =
          typeof error.response.data?.code === 'string'
            ? error.response.data.code
            : undefined;
        unauthorizedHandler?.(code);
      }
    }
    return Promise.reject(error);
  },
);
