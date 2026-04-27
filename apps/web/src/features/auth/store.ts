import { create } from 'zustand';
import type { AuthUser } from './types';

/**
 * 认证状态机
 *
 * - bootstrapping：应用刚启动，正在尝试通过 refresh cookie 恢复登录
 * - authenticated：已经恢复成功，或刚登录成功
 * - anonymous：确认当前没有有效登录态
 */
export type AuthStatus = 'bootstrapping' | 'authenticated' | 'anonymous';

type AuthState = {
  /**
   * 当前 access token
   *
   * 注意：
   * - 现在只放内存，不再写 localStorage
   * - 页面刷新后会丢失，之后要靠 /auth/refresh 恢复
   */
  accessToken: string | null;

  /**
   * 当前登录用户
   *
   * 只放内存，不再从 localStorage 直接恢复。
   * 页面刷新后会在 bootstrap 阶段通过后端 refresh 接口重新拿回。
   */
  user: AuthUser | null;

  /**
   * 当前认证状态
   *
   * 这个字段是路由守卫后续要重点依赖的：
   * - bootstrapping：还在恢复登录，先不要立刻跳 /login
   * - authenticated：已经确认登录成功
   * - anonymous：已经确认没有有效会话
   */
  status: AuthStatus;

  /**
   * 登录成功 / refresh 成功后写入新会话
   */
  setSession: (token: string, user: AuthUser) => void;

  /**
   * 明确清空当前会话
   *
   * 用于：
   * - logout 成功后
   * - refresh 失败后
   * - 401 且刷新失败后
   */
  clearSession: () => void;

  /**
   * 把状态切回“恢复中”
   *
   * 用于：
   * - 应用启动时
   * - 手动触发 refresh 前
   */
  setBootstrapping: () => void;
};

/**
 * Zustand 认证 store
 *
 * 这一版和旧版最大的区别：
 * 1. 不再从 localStorage 初始化 token / user
 * 2. accessToken / user 只保存在内存中
 * 3. 增加 status 状态机，配合“恢复登录”和“无感刷新”
 */
export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  user: null,
  status: 'bootstrapping',

  setSession: (token, user) => {
    set({
      accessToken: token,
      user,
      status: 'authenticated',
    });
  },

  clearSession: () => {
    set({
      accessToken: null,
      user: null,
      status: 'anonymous',
    });
  },

  setBootstrapping: () => {
    set({
      status: 'bootstrapping',
    });
  },
}));
