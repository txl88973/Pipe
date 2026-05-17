import { Suspense, lazy, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { GuestOnly, RequireAuth, RequireRole } from './guards';
import { AppShell } from '../layout/AppShell';

// 非首屏页面按路由懒加载，降低首包体积。
const WorkspacePage = lazy(() =>
  import('../../pages/workspace/WorkspacePage').then((module) => ({ default: module.WorkspacePage })),
);
const AlarmsPage = lazy(() =>
  import('../../pages/alarms/AlarmsPage').then((module) => ({ default: module.AlarmsPage })),
);
const DashboardPage = lazy(() =>
  import('../../pages/dashboard/DashboardPage').then((module) => ({ default: module.DashboardPage })),
);
const InspectionsPage = lazy(() =>
  import('../../pages/inspections/InspectionsPage').then((module) => ({ default: module.InspectionsPage })),
);
const LoginPage = lazy(() =>
  import('../../pages/login/LoginPage').then((module) => ({ default: module.LoginPage })),
);

const routeFallback = <RouteLoading />;

/**
 * 路由加载占位组件
 *
 * 延迟 180ms 后再展示，避免极快切页时出现闪烁。
 */
function RouteLoading() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), 180);
    return () => window.clearTimeout(timer);
  }, []);

  if (!visible) {
    return null;
  }

  return (
    <div style={{ minHeight: '30vh', display: 'grid', placeItems: 'center', color: '#8c8c8c' }}>
      页面加载中...
    </div>
  );
}

/**
 * 受保护布局：必须登录后才可访问。
 * AppShell 负责主框架（侧栏、顶部、右侧面板），Outlet 渲染子页面。
 */
function ProtectedLayout() {
  return (
    <RequireAuth>
      <AppShell>
        <Outlet />
      </AppShell>
    </RequireAuth>
  );
}

function WorkspaceRoute() {
  return (
    <Suspense fallback={routeFallback}>
      <WorkspacePage />
    </Suspense>
  );
}

/**
 * 全局路由定义
 *
 * 权限策略：
 * - /login 仅游客可进
 * - /alarms、/dashboard 仅 admin
 * - 其他工作台页面登录即可
 */
export function AppRouter() {
  return (
    <BrowserRouter>
      <Suspense fallback={routeFallback}>
        <Routes>
          <Route
            path="/login"
            element={
              <GuestOnly>
                <LoginPage />
              </GuestOnly>
            }
          />

          <Route element={<ProtectedLayout />}>
            <Route path="/" element={<WorkspaceRoute />} />
            <Route path="/workspace" element={<WorkspaceRoute />} />
            <Route path="/inspections" element={<InspectionsPage />} />
            <Route
              path="/alarms"
              element={
                <RequireRole allow={['admin']}>
                  <AlarmsPage />
                </RequireRole>
              }
            />
            <Route
              path="/dashboard"
              element={
                <RequireRole allow={['admin']}>
                  <DashboardPage />
                </RequireRole>
              }
            />
          </Route>

          <Route path="*" element={<Navigate to="/workspace" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
