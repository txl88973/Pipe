export type PipelineSummary = {
  id: string;
  name: string;
  type: string;
  status: 'normal' | 'warning';
  diameter: number;
  material: string;
  points: [number, number, number][];
};

export type PipelineDetail = PipelineSummary & {
  depth: number;
  length: number;
  connectedDeviceIds: string[];
  latestAlarmId?: string;
  updatedAt: string;
};

export type DeviceSummary = {
  id: string;
  name: string;
  type: string;
  status: 'normal' | 'warning';
  position: [number, number, number];
  pipelineId: string;
};

export type DeviceDetail = DeviceSummary & {
  manufacturer?: string;
  installDate?: string;
  latestInspection?: {
    id: string;
    riskScore: number;
    result: string;
    createdAt: string;
  };
  latestAlarmId?: string;
  updatedAt: string;
};

export type PipelineQuery = {
  type?: string;
  keyword?: string;
};
