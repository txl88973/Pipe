import type { Inspection as InspectionModel, User as UserModel } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';

/**
 * 巡检模块数据层
 *
 * 职责：
 * - 访问 Inspection 表
 * - 将数据库记录映射为前端 DTO
 * - 对路由层暴露简洁的查询/创建方法
 */

// 巡检结论枚举：正常、需跟进、严重。
export type InspectionResult = 'ok' | 'need_follow_up' | 'critical';
export type InspectionTargetType = 'pipeline' | 'device';

export type InspectionItem = {// 对外返回结构
  id: string;
  targetType: InspectionTargetType;
  targetId: string;
  riskScore: number;
  result: InspectionResult;
  content: string;
  inspectorId: string;
  inspectorName: string;
  sourceAlarmId?: string;
  createdAt: string;
  updatedAt: string;
};

type InspectionWithInspector = InspectionModel & { // 巡检记录 + 关联出来的inspector用户对象
  inspector: UserModel;
};

type ListInspectionsParams = {
  targetId?: string;
  inspectorId?: string;
};

type CreateInspectionInput = { // 创建巡检记录时需要的入参
  targetType: InspectionTargetType;
  targetId: string;
  riskScore: number;
  result: InspectionResult;
  content: string;
  inspectorId: string;
  sourceAlarmId?: string;
};

// 数据库记录 -> 对外 DTO。
function mapInspection(item: InspectionWithInspector): InspectionItem {
  return {
    id: item.id,
    targetType: item.targetType as InspectionTargetType,
    targetId: item.targetId,
    riskScore: item.riskScore,
    result: item.result as InspectionResult,
    content: item.content,
    inspectorId: item.inspectorId,
    inspectorName: item.inspector.username,
    sourceAlarmId: item.sourceAlarmId ?? undefined,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

/**
 * 查询巡检列表
 *
 * 过滤策略由 routes.ts 控制：
 * - admin 可按 inspectorId 过滤
 * - inspector 被强制只看自己的记录
 */
export async function listInspections(params: ListInspectionsParams) {
  const inspections = await prisma.inspection.findMany({
    where: {
      targetId: params.targetId || undefined,
      inspectorId: params.inspectorId || undefined,
    },
    orderBy: {
      createdAt: 'desc',
    },
    include: {
      inspector: true,
    },
  });

  return inspections.map(mapInspection);
}// 根据可选参数组装 where → 查 Inspection 表 → 关联查询 inspector 用户 → 按时间倒序 → 映射成 InspectionItem 数组返回

// 创建巡检记录并连带返回 inspector 信息（用于前端展示巡检人名称）。
export async function createInspection(input: CreateInspectionInput) {
  const created = await prisma.inspection.create({
    data: {
      targetType: input.targetType,
      targetId: input.targetId,
      riskScore: input.riskScore,
      result: input.result,
      content: input.content,
      inspectorId: input.inspectorId,
      sourceAlarmId: input.sourceAlarmId,
    },
    include: {
      inspector: true,
    },
  });

  return mapInspection(created);
}
