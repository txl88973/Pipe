/// <reference types="node" />
import { PrismaClient } from '@prisma/client';
import type { Prisma } from '@prisma/client';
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

type GeoPoint = [number, number, number];
type SeedPipeline = Omit<Prisma.PipelineCreateManyInput, 'points'> & {
  points: GeoPoint[];
};
type SeedDevice = Omit<Prisma.DeviceCreateManyInput, 'position'> & {
  position: GeoPoint;
};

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
const basePipelines: SeedPipeline[] = [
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
      [106.1092, 38.503, -1.0],
      [106.1096, 38.50295, -1.1],
      [106.1102, 38.50286, -1.2],
    ],
    latestAlarmId: 'a-2004',
  },
];

// 设备基线：挂载在 pipeline 下，支持设备级告警与巡检。
const baseDevices: SeedDevice[] = [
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
];

const SCENE_PROJECTION = {
  centerLng: 106.10967213942362,
  centerLat: 38.502444036154806,
  scale: 2_800_000,
  translateX: 400,
  translateY: -285,
} as const;

const EXPECTED_PIPELINE_TOTAL = 800;
const EXPECTED_DEVICE_TOTAL = 500;
const GENERATED_PIPELINE_COUNT = EXPECTED_PIPELINE_TOTAL - basePipelines.length;
const GENERATED_DEVICE_COUNT = EXPECTED_DEVICE_TOTAL - baseDevices.length;

const typeConfig = {
  water: {
    material: 'ductile iron',
    diameter: 240,
    depth: 1.7,
    deviceTypes: ['valve', 'meter', 'sensor', 'hydrant'],
    manufacturers: ['FlowGrid', 'HydroLink', 'SenseLab'],
  },
  gas: {
    material: 'steel',
    diameter: 300,
    depth: 2.2,
    deviceTypes: ['valve', 'regulator', 'meter', 'sensor'],
    manufacturers: ['GasSafe', 'ABC', 'SenseLab'],
  },
  electric: {
    material: 'PVC',
    diameter: 150,
    depth: 1.1,
    deviceTypes: ['cabinet', 'switch', 'junction', 'sensor'],
    manufacturers: ['ElecSys', 'PowerBox', 'SenseLab'],
  },
} as const;

type PipelineType = keyof typeof typeConfig;

type ScenePoint2D = [number, number];

function toRadians(value: number) {
  return (value * Math.PI) / 180;
}

function toDegrees(value: number) {
  return (value * 180) / Math.PI;
}

function mercatorY(lat: number) {
  const phi = toRadians(lat);
  return Math.log(Math.tan(Math.PI / 4 + phi / 2));
}

function inverseMercatorY(value: number) {
  return toDegrees(2 * Math.atan(Math.exp(value)) - Math.PI / 2);
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

// seed 直接按场景坐标规划管网，再反投影为经纬度，避免点位偏出建筑底图。
function sceneToLngLat([x, z]: ScenePoint2D, altitude: number): GeoPoint {
  const rawX = -x;
  const rawY = -z;
  const lng = SCENE_PROJECTION.centerLng + toDegrees((rawX - SCENE_PROJECTION.translateX) / SCENE_PROJECTION.scale);
  const latMercator =
    mercatorY(SCENE_PROJECTION.centerLat) - (rawY - SCENE_PROJECTION.translateY) / SCENE_PROJECTION.scale;
  const lat = inverseMercatorY(latMercator);

  return [Number(lng.toFixed(8)), Number(lat.toFixed(8)), altitude];
}

function distanceMeters(a: GeoPoint, b: GeoPoint) {
  const earthRadius = 6_371_000;
  const dLat = toRadians(b[1] - a[1]);
  const dLng = toRadians(b[0] - a[0]);
  const lat1 = toRadians(a[1]);
  const lat2 = toRadians(b[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;

  return 2 * earthRadius * Math.asin(Math.sqrt(h));
}

function calculateLength(points: GeoPoint[]) {
  const length = points.slice(1).reduce((sum, point, index) => sum + distanceMeters(points[index], point), 0);
  return Number(length.toFixed(1));
}

function interpolateGeoPoint(points: GeoPoint[], ratio: number): GeoPoint {
  const segments = points.slice(1).map((point, index) => ({
    from: points[index],
    to: point,
    length: distanceMeters(points[index], point),
  }));
  const total = segments.reduce((sum, segment) => sum + segment.length, 0);
  let remain = total * ratio;

  for (const segment of segments) {
    if (remain <= segment.length) {
      const t = segment.length === 0 ? 0 : remain / segment.length;
      return [
        Number((segment.from[0] + (segment.to[0] - segment.from[0]) * t).toFixed(8)),
        Number((segment.from[1] + (segment.to[1] - segment.from[1]) * t).toFixed(8)),
        Number((segment.from[2] + (segment.to[2] - segment.from[2]) * t).toFixed(2)),
      ];
    }

    remain -= segment.length;
  }

  return points[points.length - 1];
}

function makePipeline(
  idNumber: number,
  type: PipelineType,
  name: string,
  scenePoints: ScenePoint2D[],
  index: number,
): SeedPipeline {
  const config = typeConfig[type];
  const altitude = -config.depth;
  const points = scenePoints.map((point) => sceneToLngLat(point, altitude));

  return {
    id: `p-${idNumber}`,
    name,
    type,
    status: index % 13 === 0 ? 'warning' : 'normal',
    diameter: config.diameter + ((index % 4) - 1) * 20,
    material: config.material,
    depth: config.depth,
    length: calculateLength(points),
    points,
    latestAlarmId: null,
  };
}

function buildGeneratedPipelines(): SeedPipeline[] {
  const items: SeedPipeline[] = [];
  let idNumber = 201;

  const horizontalZ = [-300, -245, -190, -135, -80, -25, 30, 85, 140, 195, 250, 305];
  horizontalZ.forEach((z, index) => {
    const type = (['water', 'gas', 'electric'] as const)[index % 3];
    const xStart = -430 + (index % 2) * 35;
    const xEnd = 310 - (index % 3) * 25;
    items.push(
      makePipeline(
        idNumber++,
        type,
        `${typeConfigLabel(type)} East-West Corridor ${String(index + 1).padStart(2, '0')}`,
        [
          [xStart, z],
          [-170, z + (index % 2 === 0 ? 12 : -10)],
          [40, z + (index % 3 === 0 ? -14 : 9)],
          [xEnd, z + (index % 2 === 0 ? 6 : -8)],
        ],
        items.length,
      ),
    );
  });

  const verticalX = [-385, -320, -255, -190, -125, -60, 5, 70, 135, 200, 265];
  verticalX.forEach((x, index) => {
    const type = (['gas', 'electric', 'water'] as const)[index % 3];
    const zStart = -315 + (index % 3) * 18;
    const zEnd = 315 - (index % 2) * 28;
    items.push(
      makePipeline(
        idNumber++,
        type,
        `${typeConfigLabel(type)} North-South Spur ${String(index + 1).padStart(2, '0')}`,
        [
          [x, zStart],
          [x + (index % 2 === 0 ? 18 : -16), -90],
          [x + (index % 3 === 0 ? -12 : 14), 95],
          [x, zEnd],
        ],
        items.length,
      ),
    );
  });

  const serviceRows = [-275, -220, -165, -110, -55, 0, 55, 110, 165, 220, 275];
  serviceRows.forEach((z, index) => {
    const type = (['electric', 'water', 'gas'] as const)[index % 3];
    const baseX = -360 + (index % 6) * 105;
    items.push(
      makePipeline(
        idNumber++,
        type,
        `${typeConfigLabel(type)} Building Service ${String(index + 1).padStart(2, '0')}`,
        [
          [baseX, z],
          [baseX + 42, z],
          [baseX + 42, z + (index % 2 === 0 ? 38 : -38)],
        ],
        items.length,
      ),
    );
  });

  const courtyardBranches = [
    [
      [-440, -330],
      [-360, -255],
      [-280, -235],
      [-190, -205],
    ],
    [
      [-210, -315],
      [-150, -240],
      [-105, -155],
      [-30, -115],
    ],
    [
      [20, -300],
      [75, -210],
      [125, -125],
      [210, -95],
    ],
    [
      [-420, 300],
      [-350, 230],
      [-260, 215],
      [-180, 165],
    ],
    [
      [-130, 310],
      [-95, 230],
      [-35, 190],
      [45, 145],
    ],
    [
      [85, 305],
      [145, 240],
      [190, 165],
      [275, 125],
    ],
    [
      [-460, 60],
      [-380, 52],
      [-300, 28],
      [-230, 0],
    ],
    [
      [-205, 42],
      [-115, 38],
      [-15, 18],
      [80, -8],
    ],
    [
      [100, 45],
      [170, 38],
      [230, 18],
      [305, -16],
    ],
    [
      [-455, -70],
      [-360, -55],
      [-270, -35],
      [-175, -15],
    ],
    [
      [-160, -58],
      [-80, -48],
      [10, -32],
      [95, -18],
    ],
    [
      [110, -62],
      [180, -50],
      [235, -32],
      [305, -5],
    ],
    [
      [-410, 130],
      [-315, 120],
      [-260, 95],
      [-185, 72],
    ],
    [
      [-150, 132],
      [-80, 118],
      [-20, 95],
      [60, 74],
    ],
    [
      [85, 136],
      [150, 120],
      [215, 92],
      [295, 70],
    ],
    [
      [-355, -250],
      [-285, -180],
      [-210, -120],
      [-135, -70],
    ],
    [
      [-45, -245],
      [0, -170],
      [70, -105],
      [145, -55],
    ],
    [
      [200, -230],
      [250, -150],
      [285, -75],
      [325, 0],
    ],
    [
      [-330, 245],
      [-260, 185],
      [-205, 120],
      [-150, 60],
    ],
    [
      [-40, 250],
      [25, 178],
      [80, 118],
      [145, 62],
    ],
    [
      [215, 248],
      [260, 175],
      [300, 112],
      [335, 52],
    ],
    [
      [-430, -5],
      [-350, 30],
      [-270, 70],
      [-190, 110],
    ],
    [
      [-70, 5],
      [0, 42],
      [85, 80],
      [160, 120],
    ],
  ] satisfies ScenePoint2D[][];

  courtyardBranches.forEach((points, index) => {
    const type = (['water', 'gas', 'electric'] as const)[index % 3];
    items.push(
      makePipeline(
        idNumber++,
        type,
        `${typeConfigLabel(type)} Courtyard Connector ${String(index + 1).padStart(2, '0')}`,
        points,
        items.length,
      ),
    );
  });

  const localServiceCount = GENERATED_PIPELINE_COUNT - items.length;
  const localCols = 37;
  const localRows = Math.ceil(localServiceCount / localCols);
  const xMin = -450;
  const xMax = 330;
  const zMin = -315;
  const zMax = 315;
  const xStep = (xMax - xMin) / Math.max(localCols - 1, 1);
  const zStep = (zMax - zMin) / Math.max(localRows - 1, 1);

  for (let index = 0; index < localServiceCount; index += 1) {
    const type = (['water', 'gas', 'electric'] as const)[index % 3];
    const col = index % localCols;
    const row = Math.floor(index / localCols);
    const direction = (row + col) % 2 === 0 ? 1 : -1;
    const verticalDirection = row % 2 === 0 ? 1 : -1;
    const xStart = xMin + col * xStep;
    const zStart = zMin + row * zStep;
    const xMid = clamp(xStart + direction * (12 + (index % 4) * 3), xMin, xMax);
    const zMid = clamp(zStart + verticalDirection * (8 + (col % 3) * 3), zMin, zMax);
    const xEnd = clamp(xMid + direction * (8 + (row % 3) * 2), xMin, xMax);
    const zEnd = clamp(zMid + verticalDirection * (6 + (index % 5)), zMin, zMax);

    items.push(
      makePipeline(
        idNumber++,
        type,
        `${typeConfigLabel(type)} Local Service Lateral ${String(index + 1).padStart(3, '0')}`,
        [
          [Number(xStart.toFixed(2)), Number(zStart.toFixed(2))],
          [Number(xMid.toFixed(2)), Number(zMid.toFixed(2))],
          [Number(xEnd.toFixed(2)), Number(zEnd.toFixed(2))],
        ],
        items.length,
      ),
    );
  }

  if (items.length !== GENERATED_PIPELINE_COUNT) {
    throw new Error(`generated pipeline count mismatch: ${items.length}`);
  }

  return items;
}

function typeConfigLabel(type: PipelineType) {
  switch (type) {
    case 'water':
      return 'Water';
    case 'gas':
      return 'Gas';
    case 'electric':
      return 'Electric';
  }
}

function buildGeneratedDevices(generatedPipelines: SeedPipeline[]): SeedDevice[] {
  const items: SeedDevice[] = [];
  let idNumber = 201;

  for (let index = 0; index < GENERATED_DEVICE_COUNT; index += 1) {
    const pipelineIndex = Math.floor((index * generatedPipelines.length) / GENERATED_DEVICE_COUNT);
    const pipeline = generatedPipelines[pipelineIndex];
    if (!pipeline) {
      throw new Error(`pipeline not found for generated device index: ${index}`);
    }
    const type = pipeline.type as PipelineType;
    const config = typeConfig[type];
    const deviceType = config.deviceTypes[index % config.deviceTypes.length];
    const status = index % 23 === 0 ? 'warning' : 'normal';
    const installMonth = (index % 12) + 1;
    const installDay = ((pipelineIndex * 3 + index * 5) % 26) + 1;
    const ratio = 0.22 + (index % 5) * 0.14;

    items.push({
      id: `d-${idNumber++}`,
      name: `${deviceNameLabel(deviceType)} ${pipeline.id.toUpperCase()}-1`,
      type: deviceType,
      status,
      position: interpolateGeoPoint(pipeline.points, ratio),
      pipelineId: pipeline.id,
      manufacturer: config.manufacturers[(pipelineIndex + index) % config.manufacturers.length],
      installDate: `2024-${String(installMonth).padStart(2, '0')}-${String(installDay).padStart(2, '0')}`,
      latestAlarmId: null,
    });
  }

  if (items.length !== GENERATED_DEVICE_COUNT) {
    throw new Error(`generated device count mismatch: ${items.length}`);
  }

  return items;
}

function deviceNameLabel(type: string) {
  switch (type) {
    case 'valve':
      return 'Valve';
    case 'meter':
      return 'Meter';
    case 'sensor':
      return 'Sensor';
    case 'hydrant':
      return 'Hydrant';
    case 'regulator':
      return 'Regulator';
    case 'cabinet':
      return 'Cabinet';
    case 'switch':
      return 'Switch';
    case 'junction':
      return 'Junction';
    default:
      return 'Device';
  }
}

const generatedPipelines = buildGeneratedPipelines();
const generatedDevices = buildGeneratedDevices(generatedPipelines);
const pipelines = [...basePipelines, ...generatedPipelines];
const devices = [...baseDevices, ...generatedDevices];

if (pipelines.length !== EXPECTED_PIPELINE_TOTAL || devices.length !== EXPECTED_DEVICE_TOTAL) {
  throw new Error(`seed count mismatch: ${pipelines.length} pipelines + ${devices.length} devices`);
}

// 告警基线：覆盖 open/ack/closed + assigned/unassigned 多种状态.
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
  await prisma.pipeline.createMany({
    data: pipelines.map((item) => ({ ...item })),
  });
  await prisma.device.createMany({
    data: devices.map((item) => ({ ...item })),
  });
  await prisma.alarm.createMany({ data: alarms.map((item) => ({ ...item })) });
  await prisma.alarmEvent.createMany({
    data: alarmEvents.map((item) => ({ ...item })),
  });
  await prisma.inspection.createMany({
    data: inspections.map((item) => ({ ...item })),
  });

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
