import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { httpClient } from '../../services/api/client';
/**
 * 告警模块 Query/Mutation 封装
 *
 * 约束：
 * - 服务端数据统一走 TanStack Query，不放进 Zustand 列表 store
 * - 所有 mutation 成功后都通过 invalidateQueries 驱动列表与轨迹一致性
 */

import type {
  AlarmAssigneeItem,
  AlarmEventItem,
  AlarmItem,
  AlarmLevel,
  AlarmQuery,
  AlarmStatus,
} from './types';

// query key 工厂：保证 key 结构稳定，便于精准失效。
export const alarmQueryKeys = {// 给“缓存中的每一类数据”起一个标准名字
  list: (query: AlarmQuery) => ['alarms', query] as const,
  events: (alarmId: string) => ['alarm-events', alarmId] as const,
  assignees: () => ['alarm-assignees'] as const,
};

export type MockAlarmInput = {
  level?: AlarmLevel;
  targetType?: 'pipeline' | 'device';
  targetId?: string;
  content?: string;
};

type AlarmQueryOptions = {// 对 query 行为的附加控制
  refetchInterval?: number;// 多久轮询一次
  enabled?: boolean;// 要不要启用这条query
};

// 告警列表查询：支持筛选条件和可选轮询（兜底实时）。
export function useAlarmsQuery(query: AlarmQuery, options?: AlarmQueryOptions) {
  return useQuery({
    queryKey: alarmQueryKeys.list(query),
    queryFn: () => httpClient.get<AlarmItem[]>('/alarms', { params: query }),
    staleTime: 5_000,
    refetchOnWindowFocus: true,// 当用户切走页面再切回来时，自动重新拉一次数据
    refetchInterval: options?.refetchInterval,
    enabled: options?.enabled ?? true,
  });
}

// 单条告警轨迹查询：只有选中告警时才启用。
export function useAlarmEventsQuery(alarmId: string | null) {
  return useQuery({
    queryKey: alarmId ? alarmQueryKeys.events(alarmId) : ['alarm-events', 'idle'],
    queryFn: () => httpClient.get<AlarmEventItem[]>(`/alarms/${alarmId}/events`),
    enabled: Boolean(alarmId),
    staleTime: 5_000,
  });
}

// 巡检员候选列表：告警指派面板使用。
export function useAlarmAssigneesQuery() {
  return useQuery({
    queryKey: alarmQueryKeys.assignees(),
    queryFn: () => httpClient.get<AlarmAssigneeItem[]>('/users', { params: { role: 'inspector' } }),
    staleTime: 30_000,
  });
}

// 状态更新 mutation：成功后刷新告警列表与当前告警轨迹。
export function useUpdateAlarmStatusMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: { id: string; status: AlarmStatus; comment?: string }) => {
      return httpClient.patch<AlarmItem, { status: AlarmStatus; comment?: string }>(
        `/alarms/${input.id}/status`,
        {
          status: input.status,
          comment: input.comment,
        },
      );
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: ['alarms'],
      });

      queryClient.invalidateQueries({
        queryKey: alarmQueryKeys.events(variables.id),
      });
    },
  });
}

// 指派 mutation：支持设置 assigneeId 或清空指派。
export function useAssignAlarmMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: { id: string; assigneeId: string | null; comment?: string }) => {
      return httpClient.patch<AlarmItem, { assigneeId: string | null; comment?: string }>(
        `/alarms/${input.id}/assignee`,
        {
          assigneeId: input.assigneeId,
          comment: input.comment,
        },
      );
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['alarms'] });
      queryClient.invalidateQueries({ queryKey: alarmQueryKeys.events(variables.id) });
    },
  });
}

// 演示/联调专用：快速生成一条模拟告警。
export function useCreateMockAlarmMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input?: MockAlarmInput) => {
      return httpClient.post<AlarmItem, MockAlarmInput | undefined>('/alarms/mock', input);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['alarms'],
      });
    },
  });
}
