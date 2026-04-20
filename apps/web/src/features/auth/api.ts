import { httpClient } from '../../services/api/client';
import type { AuthUser, LoginRequest, LoginResponse } from './types';
// auth 模块的接口封装层，把“认证相关接口”整理成清晰的业务函数。

// login() 专门负责登录
export function login(payload: LoginRequest) { // 接收一个类型为LoginRequest的payload参数
  return httpClient.post<LoginResponse, LoginRequest>('/auth/login', payload);
}

// getMe() 专门负责获取当前登录用户信息
export function getMe() {  
  return httpClient.get<AuthUser>('/auth/me');
}

