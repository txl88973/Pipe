import type { Pipeline as PipelineModel, Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';

/**
 * 管线模块数据层
 *
 * 职责：
 * - 访问 Pipeline 表
 * - 解析/校验点位 JSON 字段
 * - 输出给前端的 Summary / Detail DTO
 */

// 列表场景 DTO：用于工作台图层、筛选等轻量展示。
export type PipelineSummary = {
  id: string;
  name: string;
  type: string;
  status: 'normal' | 'warning';
  diameter: number;
  material: string;
  points: [number, number, number][];
};

// 详情场景 DTO：在 Summary 基础上追加深度、长度、关联设备等信息。
export type PipelineDetail = PipelineSummary & {
  depth: number;
  length: number;
  connectedDeviceIds: string[];
  latestAlarmId?: string;
  updatedAt: string;
};

type ListPipelineParams = {
  type?: string;
  keyword?: string;
};

type CreatePipelineInput = Omit<PipelineSummary, 'id' | 'status'>;// Omit是TS的工具类型，意思是：从T里去掉某些字段K

type PipelineWithDevices = PipelineModel & {
  devices: Array<{
    id: string;
  }>;
};

// 单点解析：将任意 JSON 安全转换为 [lng, lat, alt]。
function parsePoint(point: unknown): [number, number, number] | null {
  if (!Array.isArray(point) || point.length < 2) {
    return null;
  }

  const [lngRaw, latRaw, altRaw = 0] = point;
  const lng = Number(lngRaw);
  const lat = Number(latRaw);
  const alt = Number(altRaw);

  if (!Number.isFinite(lng) || !Number.isFinite(lat) || !Number.isFinite(alt)) {// 不合法
    return null;
  }

  return [lng, lat, alt];
}

// 点位数组解析：过滤掉非法点，避免脏数据污染前端渲染。
function parsePoints(value: Prisma.JsonValue): [number, number, number][] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map(parsePoint).filter((point): point is [number, number, number] => Boolean(point));
}

// 数据库模型 -> 列表 DTO。
function mapPipelineSummary(pipeline: PipelineModel): PipelineSummary {
  return {
    id: pipeline.id,
    name: pipeline.name,
    type: pipeline.type,
    status: pipeline.status as PipelineSummary['status'],
    diameter: pipeline.diameter,
    material: pipeline.material,
    points: parsePoints(pipeline.points),
  };
}

// 数据库模型 -> 详情 DTO。
function mapPipelineDetail(pipeline: PipelineWithDevices): PipelineDetail {
  const summary = mapPipelineSummary(pipeline);

  return {
    ...summary,
    depth: pipeline.depth,
    length: pipeline.length,
    connectedDeviceIds: pipeline.devices.map((device) => device.id),
    latestAlarmId: pipeline.latestAlarmId ?? undefined,
    updatedAt: pipeline.updatedAt.toISOString(),
  };
}

/**
 * 生成业务 ID（p-xxx）
 *
 * 说明：当前通过扫描最大值 +1。
 * 在高并发场景建议改为数据库序列。
 */
async function generateNextPipelineId() {
  const ids = await prisma.pipeline.findMany({
    where: {
      id: {
        startsWith: 'p-',
      },
    },
    select: {
      id: true,
    },
  });

  const maxId = ids.reduce((max, item) => {
    const suffix = Number(item.id.replace('p-', ''));
    return Number.isFinite(suffix) ? Math.max(max, suffix) : max;
  }, 0);

  return `p-${String(maxId + 1).padStart(3, '0')}`;
}

/**
 * 查询管线列表
 * - type: 精确按类型过滤
 * - keyword: 对 id/name 做不区分大小写模糊匹配
 */
export async function listPipelines(params: ListPipelineParams) {
  const where: Prisma.PipelineWhereInput = {};

  if (params.type) {
    where.type = params.type;
  }

  if (params.keyword) {
    where.OR = [
      {
        id: {
          contains: params.keyword,// 表示包含这个子串
          mode: 'insensitive',// 表示忽略大小写
        },
      },
      {
        name: {
          contains: params.keyword,
          mode: 'insensitive',
        },
      },
    ];
  }

  const pipelines = await prisma.pipeline.findMany({
    where,
    orderBy: {
      updatedAt: 'desc',
    },
  });

  return pipelines.map(mapPipelineSummary);
}// 根据可选参数组装 where → 按类型精确筛、按 id/name 模糊搜 → 查管线表 → 按更新时间倒序 → 映射成 PipelineSummary 数组返回

// 查询管线详情，同时返回关联设备 ID 列表。
export async function getPipelineById(id: string) {
  const pipeline = await prisma.pipeline.findUnique({
    where: { id },
    include: {
      devices: {
        select: {
          id: true,
        },
      },
    },
  });

  if (!pipeline) {
    return null;
  }

  return mapPipelineDetail(pipeline);
}

// 新建管线：写入主表后返回详情 DTO。
export async function createPipeline(input: CreatePipelineInput) {
  const nextId = await generateNextPipelineId();

  const pipeline = await prisma.pipeline.create({
    data: {
      id: nextId,
      name: input.name,
      type: input.type,
      status: 'normal',
      diameter: input.diameter,
      material: input.material,
      // 当前项目使用固定默认埋深，后续可改为由前端输入或算法估算。
      depth: 1.5,
      // 当前长度为近似值（按点位数量估算），演示足够；严谨方案应做地理距离累加。
      length: Math.round(input.points.length * 32.4 * 10) / 10,
      points: input.points,
      latestAlarmId: null,
    },
    include: {
      devices: {
        select: {
          id: true,
        },
      },
    },
  });

  return mapPipelineDetail(pipeline);
}
// pipelines/data.ts 是管线模块的数据层，负责访问 Pipeline 表，并通过 PipelineSummary 和 PipelineDetail 两类 DTO 区分列表与详情场景。
// 它对 JSON 类型的 points 字段做了专门的解析和清洗，避免非法点位污染前端渲染；
// 同时提供了管线列表查询、详情查询和新建管线的能力，其中新建时会自动生成业务 ID、设置默认状态与埋深，并返回完整详情结构