import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { httpClient } from '../../services/api/client';
import type { CreateInspectionBody, InspectionItem, InspectionQuery } from './types';

/**
 * 巡检模块 Query/Mutation 封装
 *
 * 设计点：
 * - 列表查询按 queryKey(list + query) 缓存
 * - 提交巡检后只做失效刷新，不手写本地拼接
 */

// query key 工厂
export const inspectionQueryKeys = {
  list: (query: InspectionQuery) => ['inspections', query] as const,
};

// 巡检记录查询
export function useInspectionsQuery(query: InspectionQuery) {
  return useQuery({
    queryKey: inspectionQueryKeys.list(query),
    queryFn: () => httpClient.get<InspectionItem[]>('/inspections', { params: query }),
  });
}

// 新建巡检记录 mutation
export function useCreateInspectionMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateInspectionBody) => {
      return httpClient.post<InspectionItem, CreateInspectionBody>('/inspections', input);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['inspections'],
      });
    },
  });
}
