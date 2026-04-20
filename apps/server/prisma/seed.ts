/// <reference types="node" />
import { PrismaClient } from '@prisma/client';
import { hash } from 'bcryptjs';

/**
 * 基线数据脚本（seed）
 *
 * 用途：
 * 1) 一键重置开发数据库到可演示状态
 * 2) 生成固定 ID 的样例数据，便于联调与文档对照
 *
 * 注意：该脚本会先清空业务表再重建数据，不可用于生产环境。
 */

// 兜底本地连接串，方便直接在本机执行 seed。
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = 'postgresql://pipeops:pipeops@localhost:55433/pipeops?schema=public';
}

const prisma = new PrismaClient();

// 登录用户基线：一个管理员、一个巡检员。
const users = [
  {
    id: 'u_admin',
    username: 'admin',
    password: '123456',
    role: 'admin',
  },
  {
    id: 'u_inspector',
    username: 'inspector',
    password: '123456',
    role: 'inspector',
  },
] as const;

// 管线基线：用于 3D 场景与告警目标关联。
const pipelines = [
  {
    id: 'p-101',
    name: 'West Gas Main',
    type: 'gas',
    status: 'warning',
    diameter: 320,
    material: 'steel',
    depth: 2.3,
    length: 134.5,
    points: [
      [106.1087, 38.5022, -2.0],
      [106.1091, 38.50235, -2.1],
      [106.10965, 38.50247, -2.2],
      [106.1102, 38.50258, -2.1],
    ],
    latestAlarmId: 'a-2001',
  },
  {
    id: 'p-102',
    name: 'North Water Branch',
    type: 'water',
    status: 'normal',
    diameter: 220,
    material: 'PE',
    depth: 1.6,
    length: 92.0,
    points: [
      [106.10905, 38.5018, -1.4],
      [106.10945, 38.50195, -1.5],
      [106.11005, 38.50205, -1.6],
    ],
    latestAlarmId: 'a-2003',
  },
  {
    id: 'p-103',
    name: 'Campus Electric Line',
    type: 'electric',
    status: 'warning',
    diameter: 140,
    material: 'PVC',
    depth: 1.2,
    length: 76.3,
    points: [
      [106.1092, 38.5030, -1.0],
      [106.1096, 38.50295, -1.1],
      [106.1102, 38.50286, -1.2],
    ],
    latestAlarmId: 'a-2004',
  },
] as const;

// 设备基线：挂载在 pipeline 下，支持设备级告警与巡检。
const devices = [
  {
    id: 'd-101',
    name: 'Valve Chamber A',
    type: 'valve',
    status: 'warning',
    position: [106.1091, 38.50235, -1.3],
    pipelineId: 'p-101',
    manufacturer: 'ABC',
    installDate: '2024-03-01',
    latestAlarmId: 'a-2002',
  },
  {
    id: 'd-102',
    name: 'Flow Meter B',
    type: 'meter',
    status: 'normal',
    position: [106.10955, 38.50196, -1.4],
    pipelineId: 'p-102',
    manufacturer: 'MeterCo',
    installDate: '2023-12-08',
    latestAlarmId: null,
  },
  {
    id: 'd-103',
    name: 'Switch Cabinet C',
    type: 'cabinet',
    status: 'warning',
    position: [106.10982, 38.50293, -1.0],
    pipelineId: 'p-103',
    manufacturer: 'ElecSys',
    installDate: '2024-06-18',
    latestAlarmId: null,
  },
  {
    id: 'd-104',
    name: 'Pressure Sensor A2',
    type: 'sensor',
    status: 'normal',
    position: [106.10986, 38.50246, -1.2],
    pipelineId: 'p-101',
    manufacturer: 'SenseLab',
    installDate: '2024-09-12',
    latestAlarmId: null,
  },
] as const;

// 告警基线：覆盖 open/ack/closed + assigned/unassigned 多种状态。
const alarms = [
  {
    id: 'a-2001',
    level: 'high',
    status: 'open',
    targetType: 'pipeline',
    targetId: 'p-101',
    content: 'pipeline pressure fluctuation beyond threshold',
    comment: '已指派巡检员现场核查',
    assigneeId: 'u_inspector',
    assignedById: 'u_admin',
    assignedAt: new Date('2026-03-16T01:10:00.000Z'),
    assignmentStatus: 'assigned',
    createdAt: new Date('2026-03-16T01:00:00.000Z'),
    updatedAt: new Date('2026-03-16T01:10:00.000Z'),
  },
  {
    id: 'a-2002',
    level: 'medium',
    status: 'ack',
    targetType: 'device',
    targetId: 'd-101',
    content: 'valve vibration exceeds baseline',
    comment: '巡检中',
    assigneeId: 'u_inspector',
    assignedById: 'u_admin',
    assignedAt: new Date('2026-03-15T08:20:00.000Z'),
    assignmentStatus: 'assigned',
    createdAt: new Date('2026-03-15T08:00:00.000Z'),
    updatedAt: new Date('2026-03-15T08:35:00.000Z'),
  },
  {
    id: 'a-2003',
    level: 'low',
    status: 'closed',
    targetType: 'pipeline',
    targetId: 'p-102',
    content: 'flow fluctuation recovered',
    comment: '已恢复',
    assigneeId: null,
    assignedById: null,
    assignedAt: null,
    assignmentStatus: 'unassigned',
    createdAt: new Date('2026-03-14T09:00:00.000Z'),
    updatedAt: new Date('2026-03-14T09:30:00.000Z'),
  },
  {
    id: 'a-2004',
    level: 'critical',
    status: 'open',
    targetType: 'pipeline',
    targetId: 'p-103',
    content: 'power duct overheating risk detected',
    comment: null,
    assigneeId: null,
    assignedById: null,
    assignedAt: null,
    assignmentStatus: 'unassigned',
    createdAt: new Date('2026-03-16T02:20:00.000Z'),
    updatedAt: new Date('2026-03-16T02:20:00.000Z'),
  },
] as const;

// 告警事件基线：用于演示告警全生命周期审计流水。
const alarmEvents = [
  {
    id: 'ae-2001',
    alarmId: 'a-2001',
    eventType: 'created',
    fromStatus: null,
    toStatus: 'open',
    comment: 'pipeline pressure fluctuation beyond threshold',
    operatorId: 'u_admin',
    createdAt: new Date('2026-03-16T01:00:00.000Z'),
  },
  {
    id: 'ae-2002',
    alarmId: 'a-2001',
    eventType: 'assigned',
    fromStatus: null,
    toStatus: null,
    comment: '指派给 inspector',
    operatorId: 'u_admin',
    createdAt: new Date('2026-03-16T01:10:00.000Z'),
  },
  {
    id: 'ae-2003',
    alarmId: 'a-2002',
    eventType: 'created',
    fromStatus: null,
    toStatus: 'open',
    comment: 'valve vibration exceeds baseline',
    operatorId: 'u_admin',
    createdAt: new Date('2026-03-15T08:00:00.000Z'),
  },
  {
    id: 'ae-2004',
    alarmId: 'a-2002',
    eventType: 'assigned',
    fromStatus: null,
    toStatus: null,
    comment: '指派给 inspector',
    operatorId: 'u_admin',
    createdAt: new Date('2026-03-15T08:20:00.000Z'),
  },
  {
    id: 'ae-2005',
    alarmId: 'a-2002',
    eventType: 'status_changed',
    fromStatus: 'open',
    toStatus: 'ack',
    comment: '已确认告警，等待巡检结果',
    operatorId: 'u_admin',
    createdAt: new Date('2026-03-15T08:35:00.000Z'),
  },
  {
    id: 'ae-2006',
    alarmId: 'a-2003',
    eventType: 'created',
    fromStatus: null,
    toStatus: 'open',
    comment: 'flow fluctuation recovered',
    operatorId: 'u_admin',
    createdAt: new Date('2026-03-14T09:00:00.000Z'),
  },
  {
    id: 'ae-2007',
    alarmId: 'a-2003',
    eventType: 'status_changed',
    fromStatus: 'open',
    toStatus: 'closed',
    comment: '已恢复，关闭告警',
    operatorId: 'u_admin',
    createdAt: new Date('2026-03-14T09:30:00.000Z'),
  },
  {
    id: 'ae-2008',
    alarmId: 'a-2004',
    eventType: 'created',
    fromStatus: null,
    toStatus: 'open',
    comment: 'power duct overheating risk detected',
    operatorId: 'u_admin',
    createdAt: new Date('2026-03-16T02:20:00.000Z'),
  },
] as const;

// 巡检基线：包含一条来源告警巡检 + 一条手工巡检。
const inspections = [
  {
    id: 'in-201',
    targetType: 'device',
    targetId: 'd-101',
    riskScore: 68,
    result: 'need_follow_up',
    content: '阀门振动偏高，建议 24 小时内复检并紧固支撑。',
    inspectorId: 'u_inspector',
    sourceAlarmId: 'a-2002',
    createdAt: new Date('2026-03-15T09:00:00.000Z'),
    updatedAt: new Date('2026-03-15T09:00:00.000Z'),
  },
  {
    id: 'in-202',
    targetType: 'pipeline',
    targetId: 'p-101',
    riskScore: 42,
    result: 'ok',
    content: '例行巡检未发现泄漏，继续监测压力波动。',
    inspectorId: 'u_inspector',
    sourceAlarmId: null,
    createdAt: new Date('2026-03-15T10:30:00.000Z'),
    updatedAt: new Date('2026-03-15T10:30:00.000Z'),
  },
] as const;

// 按依赖顺序清表：先子表再主表，避免外键约束冲突。
async function wipeDatabase() {
  await prisma.alarmEvent.deleteMany();
  await prisma.inspection.deleteMany();
  await prisma.alarm.deleteMany();
  await prisma.device.deleteMany();
  await prisma.pipeline.deleteMany();
  await prisma.user.deleteMany();
}

// 主流程：清库 -> 处理用户密码 -> 批量写入基线数据。
async function main() {
  await wipeDatabase();

  // 用户密码统一转 bcrypt 哈希，避免明文入库。
  const userRows = await Promise.all(
    users.map(async (user) => ({
      id: user.id,
      username: user.username,
      passwordHash: await hash(user.password, 10),
      role: user.role,
    })),
  );

  // 写入顺序保持与外键依赖一致。
  await prisma.user.createMany({ data: userRows });
  await prisma.pipeline.createMany({ data: pipelines.map((item) => ({ ...item })) });
  await prisma.device.createMany({ data: devices.map((item) => ({ ...item })) });
  await prisma.alarm.createMany({ data: alarms.map((item) => ({ ...item })) });
  await prisma.alarmEvent.createMany({ data: alarmEvents.map((item) => ({ ...item })) });
  await prisma.inspection.createMany({ data: inspections.map((item) => ({ ...item })) });

  console.log('seed completed: database cleaned and reset with fresh baseline data');
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
