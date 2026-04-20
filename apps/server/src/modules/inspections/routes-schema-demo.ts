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
 * 学习版：schema-first 路由写法示例
 *
 * 说明：
 * 1. 这个文件不接入 app.ts，只供你对照学习
 * 2. 演示目标：把 inspections 这一组接口改成更典型的 Fastify schema 写法
 * 3. 演示重点：
 *    - query/body 的运行时校验交给 schema
 *    - response 的输出边界也交给 schema
 *    - “查库/状态匹配/角色规则”这类业务规则依然保留在 handler
 */

type ListInspectionsQuery = {
  targetId?: string;
  inspectorId?: string;
};

type CreateInspectionBody = {
  targetType: InspectionTargetType;
  targetId: string;
  riskScore: number;
  result: InspectionResult;
  content: string;
  sourceAlarmId?: string;
};

const inspectionTargetTypeSchema = {
  type: 'string',
  enum: ['pipeline', 'device'],
} as const;

const inspectionResultSchema = {
  type: 'string',
  enum: ['ok', 'need_follow_up', 'critical'],
} as const;

const inspectionItemSchema = {
  type: 'object',
  required: [
    'id',
    'targetType',
    'targetId',
    'riskScore',
    'result',
    'content',
    'inspectorId',
    'inspectorName',
    'createdAt',
    'updatedAt',
  ],
  properties: {
    id: { type: 'string' },
    targetType: inspectionTargetTypeSchema,
    targetId: { type: 'string' },
    riskScore: { type: 'number', minimum: 0, maximum: 100 },
    result: inspectionResultSchema,
    content: { type: 'string' },
    inspectorId: { type: 'string' },
    inspectorName: { type: 'string' },
    sourceAlarmId: { type: 'string' },
    createdAt: { type: 'string' },
    updatedAt: { type: 'string' },
  },
  additionalProperties: false,
} as const;

const apiErrorSchema = {
  type: 'object',
  required: ['code', 'message', 'data', 'requestId'],
  properties: {
    code: { type: 'number' },
    message: { type: 'string' },
    data: { type: 'null' },
    requestId: { type: 'string' },
  },
  additionalProperties: false,
} as const;

const inspectionListSuccessSchema = {
  type: 'object',
  required: ['code', 'message', 'data', 'requestId'],
  properties: {
    code: { type: 'number', enum: [0] },
    message: { type: 'string', enum: ['ok'] },
    requestId: { type: 'string' },
    data: {
      type: 'array',
      items: inspectionItemSchema,
    },
  },
  additionalProperties: false,
} as const;

const inspectionCreateSuccessSchema = {
  type: 'object',
  required: ['code', 'message', 'data', 'requestId'],
  properties: {
    code: { type: 'number', enum: [0] },
    message: { type: 'string', enum: ['ok'] },
    requestId: { type: 'string' },
    data: inspectionItemSchema,
  },
  additionalProperties: false,
} as const;

const listInspectionsQuerySchema = {
  type: 'object',
  properties: {
    targetId: { type: 'string', minLength: 1 },
    inspectorId: { type: 'string', minLength: 1 },
  },
  additionalProperties: false,
} as const;

const createInspectionBodySchema = {
  type: 'object',
  required: ['targetType', 'targetId', 'riskScore', 'result', 'content'],
  properties: {
    targetType: inspectionTargetTypeSchema,
    targetId: { type: 'string', minLength: 1 },
    riskScore: { type: 'number', minimum: 0, maximum: 100 },
    result: inspectionResultSchema,
    content: { type: 'string', minLength: 1 },
    sourceAlarmId: { type: 'string', minLength: 1 },
  },
  additionalProperties: false,
} as const;

export async function inspectionRoutesSchemaDemo(app: FastifyInstance) {
  /**
   * GET /inspections
   *
   * schema 在这里做的事：
   * - querystring 结构校验
   * - 成功响应结构约束
   *
   * schema 做不了的事：
   * - “admin 可按 inspectorId 查，inspector 只能看自己”这种角色规则
   *   这仍然属于业务逻辑，放在 handler 里处理
   */
  app.get<{ Querystring: ListInspectionsQuery }>(
    '/inspections',
    {
      preHandler: [ensureAuth],
      schema: {
        querystring: listInspectionsQuerySchema,
        response: {
          200: inspectionListSuccessSchema,
          400: apiErrorSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const inspections = await listInspections({
        targetId: request.query.targetId,
        inspectorId: request.user.role === 'admin' ? request.query.inspectorId : request.user.sub,
      });

      return reply.send(ok(request.id, inspections));
    },
  );

  /**
   * POST /inspections
   *
   * schema 在这里做的事：
   * - body 必填项校验
   * - 枚举校验（targetType/result）
   * - 数值范围校验（riskScore 0~100）
   * - 成功响应结构约束
   *
   * schema 做不了的事：
   * - pipeline/device 是否真实存在
   * - sourceAlarmId 是否存在
   * - sourceAlarmId 是否和当前目标匹配
   * 这些必须查数据库，所以仍保留在 handler
   */
  app.post<{ Body: CreateInspectionBody }>(
    '/inspections',
    {
      preHandler: [ensureAuth, ensureRole(['inspector'])],
      schema: {
        body: createInspectionBodySchema,
        response: {
          201: inspectionCreateSuccessSchema,
          400: apiErrorSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
          404: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const { targetType, targetId, riskScore, result, content, sourceAlarmId } = request.body;

      if (targetType === 'pipeline') {
        const pipeline = await prisma.pipeline.findUnique({
          where: { id: targetId },
          select: { id: true },
        });

        if (!pipeline) {
          return reply.code(404).send(fail(request.id, 40401, 'Pipeline not found'));
        }
      } else {
        const device = await prisma.device.findUnique({
          where: { id: targetId },
          select: { id: true },
        });

        if (!device) {
          return reply.code(404).send(fail(request.id, 40402, 'Device not found'));
        }
      }

      const normalizedSourceAlarmId = sourceAlarmId?.trim() || undefined;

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
}
