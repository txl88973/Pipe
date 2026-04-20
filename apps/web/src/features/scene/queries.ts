import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { httpClient } from '../../services/api/client';
import type { DeviceDetail, DeviceSummary, PipelineDetail, PipelineQuery, PipelineSummary } from './types';

export const sceneQueryKeys = {
  pipelines: (query: PipelineQuery) => ['pipelines', query] as const,
  pipelineDetail: (id: string) => ['pipeline-detail', id] as const,
  devices: ['devices'] as const,
  deviceDetail: (id: string) => ['device-detail', id] as const,
};

type CreatePipelineInput = {
  name: string;
  type: string;
  diameter: number;
  material: string;
  points: [number, number, number][];
};


type CreateDeviceInput = {
  name: string;
  type: string;
  status: 'normal' | 'warning';
  position: [number, number, number];
  pipelineId: string;
  manufacturer?: string;
  installDate?: string;
};

export function usePipelinesQuery(query: PipelineQuery) {
  return useQuery({
    queryKey: sceneQueryKeys.pipelines(query),
    queryFn: () => httpClient.get<PipelineSummary[]>('/pipelines', { params: query }),
    staleTime: 10_000,
  });
}

export function usePipelineDetailQuery(id: string | null) {
  return useQuery({
    queryKey: id ? sceneQueryKeys.pipelineDetail(id) : ['pipeline-detail', 'idle'],
    queryFn: () => httpClient.get<PipelineDetail>(`/pipelines/${id}`),
    enabled: Boolean(id),
  });
}

export function useDevicesQuery() {
  return useQuery({
    queryKey: sceneQueryKeys.devices,
    queryFn: () => httpClient.get<DeviceSummary[]>('/devices'),
    staleTime: 10_000,
  });
}

export function useDeviceDetailQuery(id: string | null) {
  return useQuery({
    queryKey: id ? sceneQueryKeys.deviceDetail(id) : ['device-detail', 'idle'],
    queryFn: () => httpClient.get<DeviceDetail>(`/devices/${id}`),
    enabled: Boolean(id),
  });
}

export function useCreatePipelineMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreatePipelineInput) => httpClient.post<PipelineDetail, CreatePipelineInput>('/pipelines', input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pipelines'] });
    },
  });
}

export function useCreateDeviceMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateDeviceInput) => httpClient.post<DeviceDetail, CreateDeviceInput>('/devices', input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['devices'] });
    },
  });
}

