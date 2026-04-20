import { useQuery } from '@tanstack/react-query';
import { httpClient } from '../../services/api/client';
import type { DashboardOverview, DashboardOverviewQuery } from './types';

/**
 * 看板模块 Query 封装
 *
 * 说明：
 * - 看板是聚合数据查询，核心就是一个 overview 接口
 * - query key 带上 from/to，保证不同时间范围缓存隔离
 */

// query key 工厂
export const dashboardQueryKeys = {
  overview: (query: DashboardOverviewQuery) => ['dashboard', 'overview', query] as const,
};

// 看板总览查询
export function useDashboardOverviewQuery(query: DashboardOverviewQuery) {
  return useQuery({
    queryKey: dashboardQueryKeys.overview(query),
    queryFn: () => httpClient.get<DashboardOverview>('/dashboard/overview', { params: query }),
  });
}
