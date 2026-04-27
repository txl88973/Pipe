import type { PropsWithChildren } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuthStore, type Role } from '../../features/auth';

type RequireRoleProps = PropsWithChildren<{
  allow: Role[];
}>;

/**
 * 守卫加载态
 *
 * 用于认证恢复中的过渡阶段：
 * - 不立刻跳登录
 * - 不贸然放行页面
 */
function GuardLoading() {
  return (
    <div
      style={{
        minHeight: '30vh',
        display: 'grid',
        placeItems: 'center',
        color: '#8c8c8c',
      }}
    >
      页面加载中...
    </div>
  );
}

/**
 * 登录守卫
 *
 * 目标：
 * - bootstrapping：等待恢复登录结果
 * - anonymous：送去 /login，并带上 from 路径供登录后回跳。
 * - authenticated：放行
 */
export function RequireAuth({ children }: PropsWithChildren) {
  const location = useLocation();
  const user = useAuthStore((state) => state.user);
  const status = useAuthStore((state) => state.status);

  // 应用刚启动时，先等待 refresh 恢复结果，不要立刻误跳登录页
  if (status === 'bootstrapping') {
    return <GuardLoading />;
  }

  // 已经确认当前没有有效会话，才真正跳登录页
  if (status === 'anonymous' || !user) {
    // Navigate 默认是往浏览器历史记录里“再压入一条”。
    // replace 则是：用新地址替换当前地址，这样用户被重定向到 /login 后，点浏览器后退，不会又退回刚才那个无权限页面然后再被重定向一次，体验更干净。
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return <>{children}</>;
}


/**
 * 角色守卫
 *
 * 目标：
 * - bootstrapping：等待恢复完成
 * - anonymous：送去 /login
 * - authenticated 但角色不符：送回 /workspace
 */
export function RequireRole({ allow, children }: RequireRoleProps) {
  const user = useAuthStore((state) => state.user);
  const status = useAuthStore((state) => state.status);

  // 先等认证恢复完成，再判断角色
  if (status === 'bootstrapping') {
    return <GuardLoading />;
  }

  if (status === 'anonymous' || !user) {
    return <Navigate to="/login" replace />;
  }

  // 登录了，但角色不匹配，送回默认工作台
  if (!allow.includes(user.role)) {
    return <Navigate to="/workspace" replace state={{ from: location.pathname }}/>;
  }

  return <>{children}</>;
}


/**
 * 游客守卫
 *
 * 已登录用户访问登录页时，直接重定向到工作台。
 */
export function GuestOnly({ children }: PropsWithChildren) {
  const user = useAuthStore((state) => state.user);
  const status = useAuthStore((state) => state.status);

  // 启动恢复阶段先不要决定是否显示登录页
  if (status === 'bootstrapping') {
    return <GuardLoading />;
  }

  // 已登录用户访问登录页，直接送回工作台
  if (status === 'authenticated' && user) {
    return <Navigate to="/workspace" replace />;
  }

  return <>{children}</>;
}

