import type { PropsWithChildren } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuthStore, type Role } from '../../features/auth';

type RequireRoleProps = PropsWithChildren<{
  allow: Role[];
}>;

/**
 * 登录守卫
 *
 * 未登录时跳转 /login，并带上 from 路径供登录后回跳。
 */
export function RequireAuth({ children }: PropsWithChildren) {
  const location = useLocation();// 拿当前访问路径
  const user = useAuthStore((state) => state.user);// 把当前登录状态存在auth store里

  if (!user) {
    // Navigate 默认是往浏览器历史记录里“再压入一条”。
    // replace 则是：用新地址替换当前地址，这样用户被重定向到 /login 后，点浏览器后退，不会又退回刚才那个无权限页面然后再被重定向一次，体验更干净。
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return <>{children}</>;// 守卫本质上就是个条件包装器
}

/**
 * 角色守卫
 *
 * 仅允许 allow 白名单中的角色访问。
 */
export function RequireRole({ allow, children }: RequireRoleProps) {
  const user = useAuthStore((state) => state.user);

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!allow.includes(user.role)) {// 角色不对送回workspace
    return <Navigate to="/workspace" replace />;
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

  if (user) {
    return <Navigate to="/workspace" replace />;
  }

  return <>{children}</>;
}
