import { httpClient } from '../../services/api/client';
import type { AuthUser, LoginRequest, LoginResponse } from './types';

/**
 * auth 模块接口封装层
 *
 * 作用：
 * - 把“认证相关 HTTP 接口”收口到一个地方
 * - 页面和 provider 不直接拼接口地址
 * - 后面如果认证流程调整，只需要改这里和 client.ts
 */

/**
 * 登录
 *
 * 成功后后端会做两件事：
 * 1) 在响应体里返回 accessToken + user
 * 2) 在响应头里通过 Set-Cookie 写入 HttpOnly refresh_token
 */
export function login(payload: LoginRequest) {
  return httpClient.post<LoginResponse, LoginRequest>('/auth/login', payload);
}

/**
 * 获取当前登录用户
 *
 * 这条接口仍然可以保留。
 * 但在新的认证链路里，前端启动恢复更依赖 /auth/refresh，
 * 因为 refresh 不仅能拿 user，还能顺便拿到新的 accessToken。
 */
export function getMe() {
  return httpClient.get<AuthUser>('/auth/me');
}

/**
 * 恢复会话 / 刷新 access token
 *
 * 用途：
 * 1) 应用启动时恢复登录
 * 2) access token 过期后静默刷新
 *
 * 说明：
 * - 前端不会手动传 refresh token
 * - 浏览器会自动带上 HttpOnly Cookie
 * - 成功后后端返回新的 accessToken + user
 */
export function refreshSession() {
  return httpClient.post<LoginResponse>('/auth/refresh');
}

/**
 * 退出登录
 *
 * 作用：
 * - 通知后端清掉 HttpOnly refresh cookie
 * - 前端后续再清本地内存态 auth store
 */
export function logoutSession() {
  return httpClient.post<{ success: true }>('/auth/logout');
}
