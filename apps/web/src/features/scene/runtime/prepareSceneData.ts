import { Box3, Vector3 } from 'three';
import { projectLngLat, projectLngLatLine } from '../adapters/coordinate';
import type { DeviceSummary, PipelineSummary } from '../types';

export type PipelineLodLevel = 'main' | 'branch';

export type RenderPipeline = {
  id: string;
  raw: PipelineSummary;
  vectorPoints: Vector3[];
  center: Vector3;
  bbox: {
    min: Vector3;
    max: Vector3;
  };
  length: number;
  lodLevel: PipelineLodLevel;
  radius: number;
  segments: number;
  isAlarm: boolean;
};

export type RenderDevice = {
  id: string;
  raw: DeviceSummary;
  position: Vector3;
  type: string;
  status: DeviceSummary['status'];
  isAlarm: boolean;
};

export type PreparedSceneData = {
  pipelines: RenderPipeline[];
  devices: RenderDevice[];
  pipelineById: Map<string, RenderPipeline>;
  deviceById: Map<string, RenderDevice>;
};

function getPipelineLength(points: Vector3[]) {
  let length = 0;

  for (let index = 1; index < points.length; index += 1) {
    length += points[index - 1].distanceTo(points[index]);
  }

  return length;
}

function inferPipelineLodLevel(pipeline: PipelineSummary, length: number): PipelineLodLevel {
  // 当前接口没有 main/branch 字段，用“管径 + 空间长度”推导主干管线。
  if (pipeline.diameter >= 260 || length >= 220) {
    return 'main';
  }

  return 'branch';
}

function preparePipeline(pipeline: PipelineSummary): RenderPipeline {
  const vectorPoints = projectLngLatLine(pipeline.points, 7).map(
    (point) => new Vector3(point[0], point[1], point[2]),
  );
  const bbox = new Box3().setFromPoints(vectorPoints);
  const center = vectorPoints.length > 0 ? bbox.getCenter(new Vector3()) : new Vector3();
  const length = getPipelineLength(vectorPoints);
  const lodLevel = inferPipelineLodLevel(pipeline, length);
  const isAlarm = pipeline.status === 'warning';

  return {
    id: pipeline.id,
    raw: pipeline,
    vectorPoints,
    center,
    bbox: {
      min: bbox.min.clone(),
      max: bbox.max.clone(),
    },
    length,
    lodLevel,
    radius: Math.max(0.45, pipeline.diameter / 320),
    segments:
      lodLevel === 'main'
        ? Math.max(8, Math.min(24, vectorPoints.length * 6))
        : Math.max(4, Math.min(10, vectorPoints.length * 3)),
    isAlarm,
  };
}

function prepareDevice(device: DeviceSummary): RenderDevice {
  const [x, y, z] = projectLngLat(device.position);

  return {
    id: device.id,
    raw: device,
    position: new Vector3(x, y + 8, z),
    type: device.type,
    status: device.status,
    isAlarm: device.status === 'warning',
  };
}

export function prepareSceneData(pipelines: PipelineSummary[], devices: DeviceSummary[]): PreparedSceneData {
  const renderPipelines = pipelines.map(preparePipeline);
  const renderDevices = devices.map(prepareDevice);

  return {
    pipelines: renderPipelines,
    devices: renderDevices,
    pipelineById: new Map(renderPipelines.map((pipeline) => [pipeline.id, pipeline])),
    deviceById: new Map(renderDevices.map((device) => [device.id, device])),
  };
}
