import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { useEffect, type PropsWithChildren } from 'react';
import { refreshSession } from '../../features/auth/api';
import { alarmQueryKeys } from '../../features/alarms';
import { useAuthStore } from '../../features/auth';
import { createAlarmSocketClient } from '../../services/websocket/alarmSocket';
import { useUIStore } from '../store/uiStore';

/* 
全局能力注入层，把一些全局可用的能力包在应用外面，让里面所有组件都能用
提供 React Query 的全局服务端状态能力
把 WebSocket 告警流桥接到前端状态系统里
*/

// QueryClient 全局单例：统一管理服务端状态缓存、失效与重拉。全应用共享一份实例
const queryClient = new QueryClient();

/**
 * 启动恢复登录桥接器
 *
 * 逻辑：
 * 1) 应用启动时，先尝试用 refresh cookie 恢复登录
 * 2) 成功：把新的 accessToken + user 写回 Zustand
 * 3) 失败：明确标记为 anonymous，后续由路由守卫决定是否跳登录页
 */
function AuthBootstrap() {
  const status = useAuthStore((state) => state.status);
  const setSession = useAuthStore((state) => state.setSession);
  const clearSession = useAuthStore((state) => state.clearSession);

  useEffect(() => {
    // 只有在“恢复中”阶段才需要做启动恢复
    if (status !== 'bootstrapping') {
      return;
    }

    let cancelled = false;

    async function bootstrap() {

      try {
        const data = await refreshSession();

        if (cancelled) {
          return;
        }

        setSession(data.accessToken, data.user);
      } catch {
        if (cancelled) {
          return;
        }

        clearSession();
      }
    }

    void bootstrap();

    return () => {
      cancelled = true;
    };
  }, [clearSession, setSession, status]);

  return null;
}

/**
 * 告警 WS -> 前端状态桥接器
 *
 * 逻辑：
 * 1) 认证成功后建立告警 WebSocket 连接
 * 2) 收到告警事件后让 alarms 查询失效并重拉
 * 3) 若是新告警，联动右侧详情与场景高亮
 */
function AlarmStreamBridge() {
  const queryClient = useQueryClient(); // 拿到 react query 的全局查询客户端
  const status = useAuthStore((state) => state.status);
  const accessToken = useAuthStore((state) => state.accessToken); // 从鉴权 store 里拿 access token
  const setHighlightedAlarmId = useUIStore((state) => state.setHighlightedAlarmId);
  const setSelectedEntity = useUIStore((state) => state.setSelectedEntity);
  const setDetailDrawerOpen = useUIStore((state) => state.setDetailDrawerOpen);

  useEffect(() => {
    // 只有在明确认证成功后，才允许建立告警 WS 连接
    if (status !== 'authenticated' || !accessToken) {
      return;
    }

    const socketClient = createAlarmSocketClient(() => useAuthStore.getState().accessToken, {
      onAlarmEvent: ({ event, alarmId, data }) => {
        // WS 只做“有变化”通知，权威数据仍然由 HTTP 查询返回。
        // eventId 去重已经在 alarmSocket 内完成，重复事件不会走到这里。
        void queryClient.invalidateQueries({ queryKey: ['alarms'] });
        void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
        void queryClient.invalidateQueries({ queryKey: alarmQueryKeys.events(alarmId) });

        // 新告警到达时，触发明显的 UI 联动。
        if (event === 'alarm_created') {
          setHighlightedAlarmId(data.id);
          setSelectedEntity({ type: data.targetType, id: data.targetId });
          setDetailDrawerOpen(true);
        }
      },
    });

    return () => {
      socketClient.close();
    };
  }, [accessToken, queryClient, setDetailDrawerOpen, setHighlightedAlarmId, setSelectedEntity, status]);

  return null;
}

/**
 * 全局 Provider 组合
 *
 * 当前包含：
 * - QueryClientProvider：服务端状态层
 * - AuthBootstrap：启动恢复登录
 * - AlarmStreamBridge：实时告警桥接层
 */
export function AppProviders({ children }: PropsWithChildren) {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthBootstrap />
      <AlarmStreamBridge />
      {children}
    </QueryClientProvider>
  );
}
