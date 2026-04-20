import { create } from 'zustand';
import { clearStoredSession, getStoredToken, getStoredUser, storeSession } from './authStorage';
import type { AuthUser } from './types';

type AuthState = {
  accessToken: string | null;
  user: AuthUser | null;
  setSession: (token: string, user: AuthUser) => void;
  clearSession: () => void;
};

const initialToken = getStoredToken(); // store一创建，就先从localStorage读历史登录态，“登陆态持久化”
const initialUser = getStoredUser();

export const useAuthStore = create<AuthState>((set) => ({  // 创建一个类型为AuthSate的Zustand store，并导出名为useAuthStore的Hook
  accessToken: initialToken,
  user: initialUser,
  setSession: (token, user) => {
    storeSession(token, user);
    set({
      accessToken: token,
      user,
    });
  },
  clearSession: () => {
    clearStoredSession();
    set({
      accessToken: null,
      user: null,
    });
  },
}));
