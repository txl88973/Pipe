import type { Alarm as AlarmModel, AlarmEvent as AlarmEventModel, Prisma, User as UserModel } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';

/**
 * 告警模块数据层（Data Access Layer）
 *
 * 职责边界：
 * 1) 只负责数据库读写与事务，不处理 HTTP 参数校验与权限（那是 routes.ts 的职责）
 * 2) 将 Prisma 模型转换为前端可直接消费的 DTO（AlarmItem / AlarmEventItem）
 * 3) 保证“主表 Alarm + 事件表 AlarmEvent”在关键写操作中原子一致
 */

export type AlarmLevel = 'low' | 'medium' | 'high' | 'critical';
export type AlarmStatus = 'open' | 'ack' | 'closed';
export type AlarmTargetType = 'pipeline' | 'device';
export type AlarmAssignmentStatus = 'unassigned' | 'assigned';

export type AlarmItem = {
  id: string;
  level: AlarmLevel;
  status: AlarmStatus;
  targetType: AlarmTargetType;
  targetId: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  comment?: string;
  assignmentStatus: AlarmAssignmentStatus;
  assigneeId?: string;
  assigneeName?: string;
  assignedById?: string;
  assignedByName?: string;
  assignedAt?: string;
};

export type AlarmEventItem = { // 事件结构
  id: string;
  alarmId: string;
  eventType: string;
  fromStatus?: AlarmStatus;
  toStatus?: AlarmStatus;
  comment?: string;
  operatorId?: string;
  createdAt: string;
};

type CreateAlarmInput = {// 输入结构，限制创建告警所需字段
  level: AlarmLevel;
  targetType: AlarmTargetType;
  targetId: string;
  content: string;
};

type AlarmWithUsers = AlarmModel & {// 关键类型
  assignee: Pick<UserModel, 'id' | 'username'> | null;// 从UserModel只取
  assignedBy: Pick<UserModel, 'id' | 'username'> | null;
};

// 数据库里 assignmentStatus 可能历史上有其他值；对外统一只暴露两态。
function toAssignmentStatus(value: string): AlarmAssignmentStatus {
  return value === 'assigned' ? 'assigned' : 'unassigned';
}

// 将 Prisma Alarm 记录映射为对外 DTO，避免上层依赖数据库字段细节。
function mapAlarm(alarm: AlarmWithUsers): AlarmItem {
  return {
    id: alarm.id,
    level: alarm.level as AlarmLevel,
    status: alarm.status as AlarmStatus,
    targetType: alarm.targetType as AlarmTargetType,
    targetId: alarm.targetId,
    content: alarm.content,
    createdAt: alarm.createdAt.toISOString(),
    updatedAt: alarm.updatedAt.toISOString(),
    comment: alarm.comment ?? undefined,
    assignmentStatus: toAssignmentStatus(alarm.assignmentStatus),
    assigneeId: alarm.assigneeId ?? undefined,
    assigneeName: alarm.assignee?.username ?? undefined,
    assignedById: alarm.assignedById ?? undefined,
    assignedByName: alarm.assignedBy?.username ?? undefined,
    assignedAt: alarm.assignedAt?.toISOString(),
  };
}

// 事件表映射为前端可读结构；null 统一转为 undefined，便于 JSON 输出简洁。
function mapAlarmEvent(event: AlarmEventModel): AlarmEventItem {
  return {
    id: event.id,
    alarmId: event.alarmId,
    eventType: event.eventType,
    fromStatus: (event.fromStatus as AlarmStatus | null) ?? undefined,
    toStatus: (event.toStatus as AlarmStatus | null) ?? undefined,
    comment: event.comment ?? undefined,
    operatorId: event.operatorId ?? undefined,
    createdAt: event.createdAt.toISOString(),
  };
}

/**
 * 生成业务 ID（a-xxxx）
 *
 * 说明：
 * - 通过扫描现有 ID 取最大值 + 1
 * - 适用于当前单库演示场景
 * - 高并发/多实例场景应改为数据库序列或雪花算法，避免竞争
 */
async function generateNextAlarmId() {
  const ids = await prisma.alarm.findMany({// 查询所有id
    where: {
      id: {
        startsWith: 'a-',
      },
    },
    select: {
      id: true,
    },
  });

  const maxId = ids.reduce((max, item) => {// 计算最大编号
    const suffix = Number(item.id.replace('a-', ''));
    return Number.isFinite(suffix) ? Math.max(max, suffix) : max;
  }, 1000);

  return `a-${String(maxId + 1).padStart(4, '0')}`;// 生成新ID
}

// 统一 include 关系，避免在每个查询里重复拼接 assignee / assignedBy。
const ALARM_RELATION_INCLUDE = {
  assignee: {// 被指派的人
    select: {
      id: true,
      username: true,
    },
  },
  assignedBy: {// 执行指派操作的人
    select: {
      id: true,
      username: true,
    },
  },
} satisfies Prisma.AlarmInclude;// satisfies 为 TypeScript 的语法，检查这个对象是否符合 Prisma.AlarmInclude 这个类型要求。

async function getAlarmRecordById(id: string) {
  return prisma.alarm.findUnique({
    where: {
      id,
    },
    include: ALARM_RELATION_INCLUDE,
  });
}

// 对外查询单条告警详情（已完成 DTO 映射）。
export async function getAlarmById(id: string) {
  const alarm = await getAlarmRecordById(id);// 查数据库

  return alarm ? mapAlarm(alarm) : null;// 转换结构
}

/**
 * 列表查询
 *
 * 过滤说明：
 * - 不传过滤项时返回全量（由调用层决定权限范围）
 * - assigneeId 由 routes.ts 注入：admin 可查任意，inspector 被强制为自己
 */
export async function listAlarms(filters: {
  level?: AlarmLevel;
  status?: AlarmStatus;
  assignmentStatus?: AlarmAssignmentStatus;
  assigneeId?: string;
}) {
  const where: Prisma.AlarmWhereInput = {
    level: filters.level || undefined,
    status: filters.status || undefined,
    assignmentStatus: filters.assignmentStatus || undefined,
    assigneeId: filters.assigneeId || undefined,
  };

  const alarms = await prisma.alarm.findMany({// finMany查多条
    where,
    orderBy: [
      {
        createdAt: 'desc',
      },
    ],
    include: ALARM_RELATION_INCLUDE,
  });

  return alarms.map(mapAlarm);
}

// 查询某条告警的事件流水（按时间倒序，最新操作在前）。
export async function listAlarmEvents(alarmId: string) {
  const events = await prisma.alarmEvent.findMany({
    where: {
      alarmId,
    },
    orderBy: {
      createdAt: 'desc',
    },
  });

  return events.map(mapAlarmEvent);
}

/**
 * 新建告警（事务）
 *
 * 原子步骤：
 * 1) 写 Alarm 主记录（默认状态 open）
 * 2) 写 AlarmEvent(created) 审计记录
 * 3) 回查完整记录并映射 DTO 返回
 *
 * 使用事务的原因：避免“主记录写成功但事件写失败”导致链路不一致。
 */
export async function createAlarm(input: CreateAlarmInput, operatorId?: string): Promise<AlarmItem> {
  const nextId = await generateNextAlarmId();// 这是先查询当前已有的最大ID，生成一个新的告警 ID

  return prisma.$transaction(async (tx) => {// 进入事务，tx是事务上下文
    const created = await tx.alarm.create({
      data: {
        id: nextId,
        level: input.level,
        status: 'open',// open写死
        targetType: input.targetType,// 决定告警对应哪类对象
        targetId: input.targetId,// 决定告警对应哪个对象
        content: input.content,// 告警内容
      },
    });

    await tx.alarmEvent.create({
      data: {
        alarmId: created.id,// 对应哪条告警
        eventType: 'created',// 这是一个创建事件
        fromStatus: null,// 创建前没有旧状态
        toStatus: 'open',
        comment: input.content,// 把告警内容顺手写进去
        operatorId: operatorId ?? null,// 谁触发了创建
      },
    });

    const latest = await tx.alarm.findUnique({// 查一次刚刚创建的告警，拿到完整记录
      where: {
        id: created.id,
      },
      include: ALARM_RELATION_INCLUDE,
    });

    if (!latest) {
      throw new Error('Alarm create failed: record missing after create');
    }

    return mapAlarm(latest);
  });
}// 生成新 ID → 开事务 → 写 alarm 主记录 → 写 alarmEvent 创建记录 → 回查完整告警 → 映射后返回

/**
 * 更新告警状态（事务）
 *
 * comment 规则：
 * - comment 未传（undefined）：保留原 comment
 * - comment 传空字符串：清空 comment（存 null）
 * - comment 传非空：更新为新值
 *
 * 同时写入 AlarmEvent(status_changed) 形成可追溯流水。
 */
export async function updateAlarmStatus(id: string, status: AlarmStatus, comment?: string, operatorId?: string) {
  return prisma.$transaction(async (tx) => {
    const target = await tx.alarm.findUnique({// 先查告警目标
      where: {
        id,
      },
      include: ALARM_RELATION_INCLUDE,
    });

    if (!target) {
      return null;
    }

    // 实现comment规则
    const normalizedComment = comment?.trim();
    const resolvedComment = 
                            normalizedComment === undefined 
                              ? target.comment 
                              : normalizedComment || null;

    await tx.alarm.update({// 更新主表，同时改status和comment
      where: {
        id,
      },
      data: {
        status,
        comment: resolvedComment,
      },
    });

    await tx.alarmEvent.create({// 接着写事件表
      data: {
        alarmId: target.id,
        eventType: 'status_changed',
        fromStatus: target.status,
        toStatus: status,
        comment: resolvedComment,
        operatorId: operatorId ?? null,
      },
    });

    const latest = await tx.alarm.findUnique({
      where: {
        id,
      },
      include: ALARM_RELATION_INCLUDE,
    });

    if (!latest) {
      return null;
    }

    return mapAlarm(latest);
  });
}// 开事务 → 查目标 → 处理 comment 规则 → 更新 alarm 主表 → 写 status_changed 事件 → 回查完整记录 → 返回

/**
 * 指派/改派/取消指派（事务）
 *
 * 业务规则：
 * - closed 告警禁止指派
 * - assignee 没变化则直接返回，避免重复写事件
 * - 根据目标状态自动写事件类型：
 *   assigned / reassigned / unassigned
 *
 * 写库字段：
 * - assigneeId：当前被指派人
 * - assignedById：执行指派的人（取消指派时清空）
 * - assignedAt：指派时间（取消指派时清空）
 * - assignmentStatus：assigned/unassigned
 */
export async function assignAlarm(
  id: string,
  assigneeId: string | null,
  operatorId: string,
  comment?: string,
): Promise<AlarmItem | null> {
  return prisma.$transaction(async (tx) => {
    const target = await tx.alarm.findUnique({// 查表，取原来的值
      where: {
        id,
      },
      include: ALARM_RELATION_INCLUDE,
    });

    if (!target) {
      return null;
    }

    if (target.status === 'closed') {// 已关闭的告警不能再指派
      throw new Error('CLOSED_ALARM_CANNOT_ASSIGN');
    }

    if (target.assigneeId === assigneeId) {// 如果当前负责人和目标负责人一样，就什么都不做，直接返回当前记录
      return mapAlarm(target);
    }

    // 推导事件类型
    let eventType = 'assigned';// 默认指定

    if (!assigneeId) {
      eventType = 'unassigned';// 取消指派
    } else if (target.assigneeId) {
      eventType = 'reassigned';// 原来有人，又指定给另一人
    }

    const now = new Date();
    const normalizedComment = comment?.trim() || undefined;

    await tx.alarm.update({// 更新主表
      where: {
        id,
      },
      data: {
        assigneeId,
        assignedById: assigneeId ? operatorId : null,
        assignedAt: assigneeId ? now : null,
        assignmentStatus: assigneeId ? 'assigned' : 'unassigned',
      },
    });

    await tx.alarmEvent.create({// 写事件表
      data: {
        alarmId: target.id,
        eventType,
        fromStatus: null,
        toStatus: null,
        comment: normalizedComment ?? null,
        operatorId,
      },
    });

    const latest = await tx.alarm.findUnique({
      where: {
        id,
      },
      include: ALARM_RELATION_INCLUDE,
    });

    if (!latest) {
      return null;
    }

    return mapAlarm(latest);
  });
}// 开事务 → 查目标 → 禁止 closed 指派 → 如果 assignee 没变就直接返回 → 推导事件类型 → 
//           更新 alarm 主表里的指派相关字段 → 写 alarmEvent 指派事件 → 回查完整记录 → 返回
