import axios, {
  AxiosError,
  type AxiosRequestConfig,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';
import { useAuthStore } from '../../features/auth/store';

/**
 * API 基础地址
 */
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:13001/api/v1';

/**
 * 后端统一响应壳
 *
 * 当前后端返回格式：
 * { code, message, data, requestId }
 */
type ApiEnvelope<T> = {
  code: number;
  message: string;
  data: T;
  requestId: string;
};

/**
 * 用于“原请求重放”的扩展配置
 *
 * _retry 用来标记：
 * 这个请求是否已经因为 401 被重试过一次，
 * 防止 refresh 失败后出现无限重试。
 */
type RetryableRequestConfig = InternalAxiosRequestConfig & {
  _retry?: boolean;
};

/**
 * 等待 refresh 完成的挂起请求
 *
 * 当多个请求同时 401 时：
 * - 第一个请求去执行 refresh
 * - 后续请求先挂起
 * - refresh 成功后统一重放
 */
type PendingRequest = {
  resolve: (token: string) => void;
  reject: (error: unknown) => void;
};

/**
 * 普通业务请求客户端
 *
 * 特点：
 * - 带 Authorization
 * - 带 401 无感刷新逻辑
 * - 带 withCredentials，允许浏览器自动携带 refresh cookie
 */
export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  withCredentials: true,
});

/**
 * refresh 专用客户端
 *
 * 为什么单独建一个：
 * - 如果在 apiClient 的 401 拦截器里再用 apiClient 自己调 /auth/refresh，
 *   refresh 一旦再次 401，就会递归进入同一个拦截器，造成套娃。
 * - 所以 refresh 要用一个“没有这套 401 自动刷新逻辑”的独立客户端。
 */
const refreshClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  withCredentials: true,
});

/**
 * 当前是否已有 refresh 请求在执行
 */
let isRefreshing = false;

/**
 * 当前等待 refresh 结果的请求队列
 */
let pendingRequests: PendingRequest[] = [];

/**
 * 统一解壳：
 * - 支持 ApiEnvelope<T>
 * - 也兼容后端直接返回 T
 */
function unwrap<T>(response: AxiosResponse<ApiEnvelope<T> | T>): T {
  const payload = response.data;

  if (payload && typeof payload === 'object' && 'data' in (payload as Record<string, unknown>)) {
    return (payload as ApiEnvelope<T>).data;
  }

  return payload as T;
}

/**
 * 把 refresh 结果广播给挂起请求
 *
 * - 成功：把新 token 发给每个挂起请求，继续重放
 * - 失败：让每个挂起请求都失败
 */
function flushPendingRequests(error: unknown, token: string | null) {
  pendingRequests.forEach(({ resolve, reject }) => {
    if (error || !token) {
      reject(error);
      return;
    }

    resolve(token);
  });

  pendingRequests = [];
}

/**
 * 调用后端 refresh 接口
 *
 * 注意：
 * - 这里不能用 apiClient
 * - 必须用独立的 refreshClient
 * - 浏览器会自动带上 HttpOnly refresh cookie
 */
async function refreshSession() {
  const response = await refreshClient.post('/auth/refresh');
  return unwrap<{
    accessToken: string;
    user: {
      id: string;
      name: string;
      role: 'admin' | 'inspector';
    };
  }>(response);
}

/**
 * 请求拦截器：从 Zustand 内存态读取 access token
 *
 * 现在不再从 localStorage 读，因为 access token 不再持久化存储。
 */
apiClient.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

/**
 * 响应拦截器：处理 401 -> refresh -> 重放原请求
 */
apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const status = error.response?.status;
    const originalRequest = error.config as RetryableRequestConfig | undefined;

    // 不是 401，或者拿不到原始请求，直接抛出
    if (!originalRequest || status !== 401) {
      return Promise.reject(error);
    }

    // refresh 接口自己如果 401，不能再尝试 refresh
    if (originalRequest.url === '/auth/refresh') {
      useAuthStore.getState().clearSession();

      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }

      return Promise.reject(error);
    }

    // 同一个请求只允许自动重试一次，避免无限循环
    if (originalRequest._retry) {
      useAuthStore.getState().clearSession();

      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }

      return Promise.reject(error);
    }

    // 如果已经有 refresh 在进行，当前请求先挂起等待
    if (isRefreshing) {
      return new Promise((resolve, reject) => {
        pendingRequests.push({
          resolve: (token: string) => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            resolve(apiClient(originalRequest));
          },
          reject,
        });
      });
    }

    originalRequest._retry = true;
    isRefreshing = true;

    try {
      // 发起一次 refresh
      const data = await refreshSession();

      // refresh 成功后，把新的 accessToken + user 写回 Zustand
      useAuthStore.getState().setSession(data.accessToken, data.user);

      // 唤醒所有等待中的请求
      flushPendingRequests(null, data.accessToken);

      // 当前失败的这个请求也立刻重放
      originalRequest.headers.Authorization = `Bearer ${data.accessToken}`;
      return apiClient(originalRequest);
    } catch (refreshError) {
      // refresh 失败，所有等待请求一起失败
      flushPendingRequests(refreshError, null);

      // 清空前端会话，真正退回登录态
      useAuthStore.getState().clearSession();

      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }

      return Promise.reject(refreshError);
    } finally {
      isRefreshing = false;
    }
  },
);

/**
 * 轻量 HTTP Client 封装
 *
 * 对上层统一返回“解壳后的 data”，
 * 避免每个调用点都手写 response.data.data。
 */
export const httpClient = {
  async get<T>(url: string, config?: AxiosRequestConfig) {
    const response = await apiClient.get<ApiEnvelope<T> | T>(url, config);
    return unwrap<T>(response);
  },

  async post<T, D = unknown>(url: string, data?: D, config?: AxiosRequestConfig<D>) {
    const response = await apiClient.post<ApiEnvelope<T> | T>(url, data, config);
    return unwrap<T>(response);
  },

  async patch<T, D = unknown>(url: string, data?: D, config?: AxiosRequestConfig<D>) {
    const response = await apiClient.patch<ApiEnvelope<T> | T>(url, data, config);
    return unwrap<T>(response);
  },
};
