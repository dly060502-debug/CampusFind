import axios, { type AxiosRequestConfig } from "axios";

export const TOKEN_KEY = "campusfind-token";
export const API_BASE = import.meta.env.VITE_API_BASE || "/api/v1";

interface ApiEnvelope<T> {
  code: number;
  message: string;
  data: T;
}

export class ApiError extends Error {
  code: number;
  status?: number;
  data?: unknown;

  constructor(message: string, code = 5000, status?: number, data?: unknown) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.data = data;
  }
}

export const http = axios.create({
  baseURL: API_BASE,
  timeout: 30_000,
});

http.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

http.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      window.dispatchEvent(new CustomEvent("campusfind:unauthorized"));
    }
    return Promise.reject(error);
  },
);

export async function request<T>(config: AxiosRequestConfig): Promise<T> {
  try {
    const response = await http.request<ApiEnvelope<T>>(config);
    const body = response.data;
    if (!body || body.code !== 0) {
      throw new ApiError(body?.message || "请求失败", body?.code ?? 5000, response.status, body?.data);
    }
    return body.data;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (axios.isAxiosError(error)) {
      const body = error.response?.data as Partial<ApiEnvelope<unknown>> | undefined;
      if (body?.code !== undefined) {
        throw new ApiError(
          body.message || "请求失败",
          body.code,
          error.response?.status,
          body.data,
        );
      }
      if (error.code === "ECONNABORTED") {
        throw new ApiError("请求超时，请稍后再试", 5000);
      }
      throw new ApiError("无法连接服务器，请确认后端已启动", 5000, error.response?.status);
    }
    throw error;
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "发生未知错误，请稍后重试";
}
