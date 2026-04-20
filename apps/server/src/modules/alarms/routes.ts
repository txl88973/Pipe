import type { FastifyInstance } from 'fastify';
import { ensureAuth, ensureRole } from '../../common/auth.js';// 表示这模块所有操作都会先做登录/角色校验
import { fail, ok } from '../../common/response.js';
import { prisma } from '../../lib/prisma.js';
import {
  assignAlarm,
  createAlarm,
  getAlarmById,
  listAlarms,
  listAlarmEvents,
  updateAlarmStatus,
  type AlarmAssignmentStatus,
  type AlarmLevel,
  type AlarmStatus,
  type AlarmTargetType,
} from './data.js';
import { publishAlarmEvent } from './stream.js';// 表示HTTP改完数据后要推送给WS客户端

// 该文件为“告警模块的后端控制器”
// 负责：接收前端请求、做校验、调用业务逻辑、返回结果、推送WebSocket

type AlarmQuery = {
  level?: AlarmLevel;
  status?: AlarmStatus;
  assignmentStatus?: AlarmAssignmentStatus;
  assigneeId?: string;
};

type UpdateBody = {
  status?: AlarmStatus;
  comment?: string;
};

type AssignBody = {
  assigneeId?: string | null;
  comment?: string;
};

type MockAlarmBody = {
  level?: AlarmLevel;
  targetType?: AlarmTargetType;
  targetId?: string;
  content?: string;
};

// 状态枚举
const ALARM_STATUS: AlarmStatus[] = ['open', 'ack', 'closed'];
const ALARM_LEVELS: AlarmLevel[] = ['low', 'medium', 'high', 'critical'];
const ALARM_TARGET_TYPES: AlarmTargetType[] = ['pipeline', 'device'];
const ALARM_ASSIGNMENT_STATUS: AlarmAssignmentStatus[] = ['unassigned', 'assigned'];

// 状态机规则
const ALARM_STATUS_TRANSITIONS: Record<AlarmStatus, AlarmStatus[]> = {
  open: ['open', 'ack', 'closed'],
  ack: ['ack', 'closed'],
  closed: ['closed'],
};

const MOCK_CONTENTS: string[] = [
  'pressure anomaly',
  'flow fluctuation beyond threshold',
  'device vibration exceeds baseline',
  'leak risk detected from inspection rule',
  'temperature exceeds warning threshold',
];

function pickRandom<T>(items: T[]): T {
  const index = Math.floor(Math.random() * items.length);
  return items[index];
}

function buildAutoContent(level: AlarmLevel, targetType: AlarmTargetType, targetId: string) {
  const sentence = pickRandom(MOCK_CONTENTS);
  return `[${level}] ${targetType}:${targetId} ${sentence}`;
}

// 校验函数，判断from到to是否合法
function canTransitStatus(from: AlarmStatus, to: AlarmStatus) {
  return ALARM_STATUS_TRANSITIONS[from].includes(to);
}

// 第一个接口：GET /alarms
export async function alarmRoutes(app: FastifyInstance) {
  // 只做登录鉴权
  app.get<{ Querystring: AlarmQuery }>('/alarms', { preHandler: [ensureAuth] }, async (request, reply) => {
    const { level, status, assignmentStatus, assigneeId } = request.query;// 对象解构赋值

    if (assignmentStatus && !ALARM_ASSIGNMENT_STATUS.includes(assignmentStatus)) {// 防止传非法值
      return reply.code(400).send(fail(request.id, 40011, 'Invalid assignment status'));
    }

    const alarms = await listAlarms({
      level,
      status,
      assignmentStatus,
      assigneeId: request.user.role === 'admin' ? assigneeId : request.user.sub,// 权限过滤
    });// admin可以查全部，inspector强制只能查自己

    return reply.send(ok(request.id, alarms));
  });

// 第二个接口：GET /alarms/:id/events（查轨迹）
  app.get<{ Params: { id: string } }>('/alarms/:id/events', { preHandler: [ensureAuth] }, async (request, reply) => {
    const exists = await getAlarmById(request.params.id);// 先确认告警存在

    if (!exists) {
      return reply.code(404).send(fail(request.id, 40403, 'Alarm not found'));
    }

    if (request.user.role !== 'admin' && exists.assigneeId !== request.user.sub) {// 非admin且不是被人指派
      return reply.code(403).send(fail(request.id, 40301, 'Forbidden'));
    }

    const events = await listAlarmEvents(request.params.id);
    return reply.send(ok(request.id, events));
  });

// 第三个接口：PATCH /alarms/:id/status (状态流转)
  app.patch<{ Params: { id: string }; Body: UpdateBody }>(
    '/alarms/:id/status',
    { preHandler: [ensureAuth, ensureRole(['admin'])] },// 仅限admin控制
    async (request, reply) => {
      const { status, comment } = request.body ?? {};

      // 三层校验
      if (!status || !ALARM_STATUS.includes(status)) {//status是否是合法枚举
        return reply.code(400).send(fail(request.id, 40002, 'Invalid alarm status'));
      }

      const current = await getAlarmById(request.params.id);

      if (!current) {// 告警是否存在
        return reply.code(404).send(fail(request.id, 40403, 'Alarm not found'));
      }

      if (!canTransitStatus(current.status, status)) {// 状态机校验，状态迁移是否符合状态机
        return reply
          .code(409)// 409状态冲突，业务规则不允许
          .send(fail(request.id, 40901, `Invalid alarm status transition: ${current.status} -> ${status}`));
      }

      // 更新数据，改库写事件
      const updated = await updateAlarmStatus(request.params.id, status, comment, request.user.sub);

      if (!updated) {
        return reply.code(404).send(fail(request.id, 40403, 'Alarm not found'));
      }

      publishAlarmEvent('alarm_updated', updated);// WebSocket推送，主动推送给所有客户端
      return reply.send(ok(request.id, updated));
    },
  );

// 第四个接口：PATCH /alarms/:id/assignee，把某个告警分配个某个巡检员（或取消分配）
// 执行流程：
// 1.校验参数是否合法
// 2.校验 assignee 是否存在 + 是否是 inspector
// 3.查告警是否存在
// 4.执行指派逻辑（assignAlarm）
// 5.推送 WebSocket
// 6.返回结果
app.patch<{ Params: { id: string }; Body: AssignBody }>(
    '/alarms/:id/assignee',
    { preHandler: [ensureAuth, ensureRole(['admin'])] },
    async (request, reply) => {
      const body = request.body ?? {};// ？？空值合并运算符

      if (!Object.prototype.hasOwnProperty.call(body, 'assigneeId')) {
        return reply.code(400).send(fail(request.id, 40012, 'assigneeId is required'));
      }

      const rawAssigneeId = body.assigneeId;

      if (rawAssigneeId !== null && rawAssigneeId !== undefined && typeof rawAssigneeId !== 'string') {
        return reply.code(400).send(fail(request.id, 40013, 'Invalid assigneeId'));
      }

      // 清洗数据
      const assigneeId = 
                          typeof rawAssigneeId === 'string' && rawAssigneeId.trim() 
                            ? rawAssigneeId.trim() : 
                            null;

      if (assigneeId) {
        const assignee = await prisma.user.findUnique({// 查数据库
          where: {
            id: assigneeId,
          },
          select: {
            id: true,
            role: true,
          },
        });

        if (!assignee) {// 用户必须存在
          return reply.code(404).send(fail(request.id, 40405, 'Assignee not found'));
        }

        if (assignee.role !== 'inspector') {// 用户角色必须是inspector
          return reply.code(400).send(fail(request.id, 40014, 'Assignee must be inspector'));
        }
      }

      const current = await getAlarmById(request.params.id);

      if (!current) {// 检查告警是否存在
        return reply.code(404).send(fail(request.id, 40403, 'Alarm not found'));
      }

      try {// 核心逻辑，
        const updated = await assignAlarm(request.params.id, assigneeId, request.user.sub, body.comment);

        if (!updated) {
          return reply.code(404).send(fail(request.id, 40403, 'Alarm not found'));
        }

        // 确保“别取消指派的人”也能收到更新
        const alsoAllowUserIds = 
          current.assigneeId && current.assigneeId !== updated.assigneeId 
            ? [current.assigneeId] 
            : undefined;

        publishAlarmEvent('alarm_updated', updated, { alsoAllowUserIds });
        return reply.send(ok(request.id, updated));
      } catch (error) {
        // 如果告警已经closed就不能再指派
        if (error instanceof Error && error.message === 'CLOSED_ALARM_CANNOT_ASSIGN') {
          return reply.code(409).send(fail(request.id, 40902, 'Closed alarm cannot be assigned'));
        }

        throw error;
      }
    },
  );

// 第五个接口：POST /alarms/mock，随机生成一条告警（用于测试/演示）
// 1. 读取前端参数（可选）
// 2. 校验参数是否合法
// 3. 查数据库（pipeline + device）
// 4. 决定告警目标（target）
// 5. 决定 level / content
// 6. 调用 createAlarm 写入数据库
// 7. WebSocket 推送
// 8. 返回结果
  app.post<{ Body: MockAlarmBody }>(
    '/alarms/mock',
    { preHandler: [ensureAuth, ensureRole(['admin'])] },
    async (request, reply) => {
      const { level, targetType, targetId, content } = request.body ?? {};

      if (level && !ALARM_LEVELS.includes(level)) { // 校验level
        return reply.code(400).send(fail(request.id, 40004, 'Invalid alarm level'));
      }

      if (targetType && !ALARM_TARGET_TYPES.includes(targetType)) {
        return reply.code(400).send(fail(request.id, 40005, 'Invalid alarm target type'));
      }

      const [pipelines, devices] = await Promise.all([// 查数据库，promise.all并行执行多个异步任务
        prisma.pipeline.findMany({ select: { id: true } }),
        prisma.device.findMany({ select: { id: true } }),
      ]);

      const idsByType: Record<AlarmTargetType, string[]> = {// 整理数据结构
        pipeline: pipelines.map((item) => item.id),
        device: devices.map((item) => item.id),
      };

      const availableTypes = ALARM_TARGET_TYPES.filter((type) => idsByType[type].length > 0);

      if (availableTypes.length === 0) {
        return reply.code(400).send(fail(request.id, 40006, 'No available target for mock alarm'));
      }

      const finalTargetType = targetType ?? pickRandom(availableTypes);

      if (idsByType[finalTargetType].length === 0) {
        return reply
          .code(400)
          .send(fail(request.id, 40007, `No available ${finalTargetType} target for mock alarm`));
      }

      if (targetId && !idsByType[finalTargetType].includes(targetId)) {
        return reply.code(404).send(fail(request.id, 40404, 'Mock alarm target not found'));
      }

      const finalTargetId = targetId ?? pickRandom(idsByType[finalTargetType]);
      const finalLevel = level ?? pickRandom(ALARM_LEVELS);
      const finalContent = content?.trim() || buildAutoContent(finalLevel, finalTargetType, finalTargetId);

      const created = await createAlarm(
        {
          level: finalLevel,
          targetType: finalTargetType,
          targetId: finalTargetId,
          content: finalContent,
        },
        request.user.sub,
      );

      publishAlarmEvent('alarm_created', created);
      return reply.code(201).send(ok(request.id, created));
    },
  );
}
