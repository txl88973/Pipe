import type { FastifyInstance } from 'fastify';
import { ensureAuth, ensureRole } from '../../common/auth.js';
import { fail, ok } from '../../common/response.js';
import { prisma } from '../../lib/prisma.js';
import {
  createInspection,
  listInspections,
  type InspectionResult,
  type InspectionTargetType,
} from './data.js';

/**
 * 巡检模块路由层（HTTP 入口）
 *
 * 这层负责：
 * 1) 请求参数校验（格式、必填项、取值范围）
 * 2) 权限校验（admin/inspector）
 * 3) 调用 data.ts 执行数据库操作
 *
 * 这层不负责：
 * - SQL 细节与事务（交给 data.ts）
 */

// 列表查询参数：targetId 用于筛目标对象，inspectorId 仅 admin 可按人筛选。
type ListInspectionsQuery = {
  targetId?: string;
  inspectorId?: string;
};

// 创建巡检请求体（运行时还会继续做值域校验）。
type CreateInspectionBody = {
  targetType?: InspectionTargetType;
  targetId?: string;
  riskScore?: number;
  result?: InspectionResult;
  content?: string;
  sourceAlarmId?: string;
};

// 巡检结论枚举：正常、需跟进、严重。
const INSPECTION_RESULTS: InspectionResult[] = ['ok', 'need_follow_up', 'critical'];
const INSPECTION_TARGET_TYPES: InspectionTargetType[] = ['pipeline', 'device'];

export async function inspectionRoutes(app: FastifyInstance) {
  // GET /inspections：查询巡检列表。
  app.get<{ Querystring: ListInspectionsQuery }>(
    '/inspections',
    { preHandler: [ensureAuth] },
    async (request, reply) => {
      const inspections = await listInspections({
        targetId: request.query.targetId,
        inspectorId: request.user.role === 'admin' ? request.query.inspectorId : request.user.sub,
      });

      return reply.send(ok(request.id, inspections));
    },
  );// 登录用户请求 /inspections → 路由层根据角色决定 inspectorId 过滤范围 → 调 data.ts 查数据 → 返回列表

  // POST /inspections：提交巡检记录（仅 inspector 可调用）。
  app.post<{ Body: CreateInspectionBody }>(
    '/inspections',
    { preHandler: [ensureAuth, ensureRole(['inspector'])] },
    async (request, reply) => {
      const { targetType, targetId, riskScore, result, content, sourceAlarmId } = request.body ?? {};

      // 请求体基础校验：类型、范围、必填字段。
      if (
        !targetType ||
        !INSPECTION_TARGET_TYPES.includes(targetType) ||
        !targetId ||
        typeof riskScore !== 'number' ||
        riskScore < 0 ||
        riskScore > 100 ||
        !result ||
        !INSPECTION_RESULTS.includes(result) ||
        !content?.trim()
      ) {
        return reply.code(400).send(fail(request.id, 40008, 'Invalid inspection payload'));
      }

      // 目标存在性校验：targetType 为 pipeline 时检查管线存在。
      if (targetType === 'pipeline') {
        const pipeline = await prisma.pipeline.findUnique({
          where: { id: targetId },
          select: { id: true },
        });

        if (!pipeline) {
          return reply.code(404).send(fail(request.id, 40401, 'Pipeline not found'));
        }
      } else {
        // targetType 为 device 时检查设备存在。
        const device = await prisma.device.findUnique({
          where: { id: targetId },
          select: { id: true },
        });

        if (!device) {
          return reply.code(404).send(fail(request.id, 40402, 'Device not found'));
        }
      }

      const normalizedSourceAlarmId = sourceAlarmId?.trim() || undefined;

      // 若携带 sourceAlarmId，必须满足：告警存在，且目标对象与本次巡检目标一致。
      if (normalizedSourceAlarmId) {
        const sourceAlarm = await prisma.alarm.findUnique({
          where: { id: normalizedSourceAlarmId },
          select: {
            id: true,
            targetType: true,
            targetId: true,
          },
        });

        if (!sourceAlarm) {
          return reply.code(404).send(fail(request.id, 40403, 'Alarm not found'));
        }

        if (sourceAlarm.targetType !== targetType || sourceAlarm.targetId !== targetId) {
          return reply.code(400).send(fail(request.id, 40010, 'sourceAlarmId does not match inspection target'));
        }
      }

      // 通过全部校验后，写入巡检记录。
      const created = await createInspection({
        targetType,
        targetId,
        riskScore,
        result,
        content: content.trim(),
        inspectorId: request.user.sub,
        sourceAlarmId: normalizedSourceAlarmId,
      });

      return reply.code(201).send(ok(request.id, created));
    },
  );
}// inspector 发起巡检提交 → 路由层先做登录和角色校验 → 校验请求体字段是否合法 → 校验目标对象存在 → 
//       如果带了 sourceAlarmId，再校验对应告警存在且目标一致 → 一切通过后调用 createInspection 写入数据库 → 返回新建的巡检记录
