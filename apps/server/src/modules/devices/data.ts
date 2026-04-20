import type { Device as DeviceModel, Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';

/**
 * 设备模块数据层
 *
 * 职责：
 * - 访问 Device / Inspection 表
 * - 输出设备列表、设备详情 DTO
 * - 提供新建设备能力
 */

// 列表 DTO：设备基础信息。
export type DeviceSummary = {
  id: string;
  name: string;
  type: string;
  status: 'normal' | 'warning';
  position: [number, number, number];
  pipelineId: string;
};

// 详情 DTO：在基础信息上追加厂商/安装信息/最新巡检等。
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

type CreateDeviceInput = {
  name: string;
  type: string;
  status: 'normal' | 'warning';
  position: [number, number, number];
  pipelineId: string;
  manufacturer?: string;
  installDate?: string;
};

// 安全解析 position JSON 字段，异常值回退到 [0,0,0]。
function parsePosition(value: Prisma.JsonValue): [number, number, number] {
  if (!Array.isArray(value) || value.length < 2) {
    return [0, 0, 0];
  }

  const [lngRaw, latRaw, altRaw = 0] = value;
  const lng = Number(lngRaw);
  const lat = Number(latRaw);
  const alt = Number(altRaw);

  if (!Number.isFinite(lng) || !Number.isFinite(lat) || !Number.isFinite(alt)) {
    return [0, 0, 0];
  }

  return [lng, lat, alt];
}

// 数据库模型 -> 列表 DTO。
function mapDeviceSummary(device: DeviceModel): DeviceSummary {
  return {
    id: device.id,
    name: device.name,
    type: device.type,
    status: device.status as DeviceSummary['status'],
    position: parsePosition(device.position),
    pipelineId: device.pipelineId,
  };
}

// 数据库模型 -> 详情 DTO。
function mapDeviceDetail(device: DeviceModel): DeviceDetail {
  const summary = mapDeviceSummary(device);

  return {
    ...summary,
    manufacturer: device.manufacturer ?? undefined,
    installDate: device.installDate ?? undefined,
    latestAlarmId: device.latestAlarmId ?? undefined,
    updatedAt: device.updatedAt.toISOString(),
  };
}

/**
 * 生成业务 ID（d-xxx）
 *
 * 当前实现为扫描最大值 +1；高并发场景建议使用序列。
 */
async function generateNextDeviceId() {
  const ids = await prisma.device.findMany({
    where: {
      id: {
        startsWith: 'd-',
      },
    },
    select: {
      id: true,
    },
  });

  const maxId = ids.reduce((max, item) => {
    const suffix = Number(item.id.replace('d-', ''));
    return Number.isFinite(suffix) ? Math.max(max, suffix) : max;
  }, 0);

  return `d-${String(maxId + 1).padStart(3, '0')}`;
}

// 查询设备列表（按更新时间倒序，便于优先看到最新变更）。
export async function listDevices() {
  const devices = await prisma.device.findMany({
    orderBy: {
      updatedAt: 'desc',
    },
  });

  return devices.map(mapDeviceSummary);
}

/**
 * 查询设备详情
 *
 * 这里并行查两份数据：
 * 1) Device 主记录
 * 2) 该设备最新一条巡检记录（若存在）
 */
export async function getDeviceById(id: string) {
  const [device, latestInspection] = await Promise.all([
    prisma.device.findUnique({
      where: { id },
    }),
    prisma.inspection.findFirst({
      where: {
        targetType: 'device',
        targetId: id,
      },
      orderBy: {
        createdAt: 'desc',
      },
      select: {
        id: true,
        riskScore: true,
        result: true,
        createdAt: true,
      },
    }),
  ]);

  if (!device) {
    return null;
  }

  const detail = mapDeviceDetail(device);

  return {
    ...detail,
    latestInspection: latestInspection
      ? {
          id: latestInspection.id,
          riskScore: latestInspection.riskScore,
          result: latestInspection.result,
          createdAt: latestInspection.createdAt.toISOString(),
        }
      : undefined,
  };
}

// 新建设备：写入主表并返回详情 DTO。
export async function createDevice(input: CreateDeviceInput) {
  const nextId = await generateNextDeviceId();

  const device = await prisma.device.create({
    data: {
      id: nextId,
      name: input.name,
      type: input.type,
      status: input.status,
      position: input.position,
      pipelineId: input.pipelineId,
      manufacturer: input.manufacturer,
      installDate: input.installDate,
      latestAlarmId: null,
    },
  });

  return mapDeviceDetail(device);
}
