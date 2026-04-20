import axios, { AxiosError, type AxiosRequestConfig, type AxiosResponse } from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3001/api/v1';

/**
 * 后端统一响应壳
 *
 * 当前后端常见格式：
 * { code, message, data, requestId }
 */
type ApiEnvelope<T> = {
  code: number;
  message: string;
  data: T;
  requestId: string;
};

/**
 * Axios 实例（统一基础配置）
 */
export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
});

/**
 * 请求拦截器：自动注入 JWT。
 */
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token');
  if (token) {// 如果有token就加到请求头
    config.headers.Authorization = `Bearer ${token}`;// 常见的JWT认证头格式
  }
  return config;
});

/**
 * 响应拦截器：统一处理 401。
 *
 * token 失效时清理本地登录态并跳回登录页。
 */
apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    const status = error.response?.status;
    if (status === 401) {
      localStorage.removeItem('access_token');
      localStorage.removeItem('auth_user');
      if (window.location.pathname !== '/login') {// token失效强制跳转
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);// 把错误继续上抛
  },
);

/**
 * 兼容两种响应体：
 * - 统一壳结构（ApiEnvelope）
 * - 直接返回业务数据
 */
function unwrap<T>(response: AxiosResponse<ApiEnvelope<T> | T>): T {// 统一解壳
  const payload = response.data;
  if (payload && typeof payload === 'object' && 'data' in (payload as Record<string, unknown>)) {
    return (payload as ApiEnvelope<T>).data;
  }
  return payload as T;
}

/**
 * 轻量 HTTP Client 封装
 *
 * 对上层统一返回“解壳后的 data”，避免每个调用点重复写 response.data.data。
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
