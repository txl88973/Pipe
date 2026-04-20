import { AppProviders } from './providers/AppProviders';
import { AppRouter } from './router';

/**
 * 应用根组件
 *
 * 结构：
 * - 外层 Providers：放全局上下文（QueryClient、WS 桥接等）
 * - 内层 Router：放页面路由与权限守卫
 */
export function App() {
  return (
    <AppProviders>
      <AppRouter />
    </AppProviders>
  );
}