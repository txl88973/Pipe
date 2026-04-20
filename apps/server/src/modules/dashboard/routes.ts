import type { FastifyInstance } from 'fastify';
import { ensureAuth } from '../../common/auth.js';
import { fail, ok } from '../../common/response.js';
import { prisma } from '../../lib/prisma.js';
import { listAlarms, type AlarmStatus, type AlarmTargetType } from '../alarms/data.js';

type DashboardQuery = {
  from?: string;
  to?: string;
};

type AlarmTrendItem = {
  date: string;
  count: number;
};

type InspectionCompletion = {
  done: number;
  total: number;
};

type RiskLevel = 'low' | 'medium' | 'high';

type RiskDistributionItem = {
  level: RiskLevel;
  count: number;
};

type AlarmStatusDistributionItem = {
  status: AlarmStatus;
  count: number;
};

type AlarmTargetDistributionItem = {
  targetType: AlarmTargetType;
  count: number;
};

type DashboardOverview = {
  alarmTrend: AlarmTrendItem[];
  inspectionCompletion: InspectionCompletion;
  riskLevelDistribution: RiskDistributionItem[];
  alarmStatusDistribution: AlarmStatusDistributionItem[];
  alarmTargetDistribution: AlarmTargetDistributionItem[];
};

function toUtcDayStart(date: Date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 0, 0, 0, 0));
}

function toUtcDayEnd(date: Date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 23, 59, 59, 999));
}

function toDateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

function parseDate(value: string | undefined) {
  if (!value) {
    return null;
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return parsed;
}

function normalizeRange(query: DashboardQuery) {
  const now = new Date();

  if (!query.from && !query.to) {
    const from = toUtcDayStart(new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000));
    const to = toUtcDayEnd(now);
    return { from, to };
  }

  const fromRaw = parseDate(query.from);
  const toRaw = parseDate(query.to);

  if (query.from && !fromRaw) {
    return null;
  }

  if (query.to && !toRaw) {
    return null;
  }

  const from = toUtcDayStart(fromRaw ?? new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000));
  const to = toUtcDayEnd(toRaw ?? now);

  if (from.getTime() > to.getTime()) {
    return null;
  }

  return { from, to };
}

function buildDateSeries(from: Date, to: Date) {
  const result: string[] = [];
  const cursor = new Date(from);

  while (cursor.getTime() <= to.getTime()) {
    result.push(toDateKey(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return result;
}

function toRiskLevel(riskScore: number): RiskLevel {
  if (riskScore >= 70) {
    return 'high';
  }

  if (riskScore >= 30) {
    return 'medium';
  }

  return 'low';
}

export async function dashboardRoutes(app: FastifyInstance) {
  app.get<{ Querystring: DashboardQuery }>(
    '/dashboard/overview',
    { preHandler: [ensureAuth] },
    async (request, reply) => {
      if (request.user.role !== 'admin') {
        return reply.code(403).send(fail(request.id, 40301, 'Forbidden'));
      }

      const range = normalizeRange(request.query);

      if (!range) {
        return reply.code(400).send(fail(request.id, 40009, 'Invalid dashboard date range'));
      }

      const { from, to } = range;
      const fromTs = from.getTime();
      const toTs = to.getTime();

      const allAlarms = await listAlarms({});
      const alarms = allAlarms.filter((alarm) => {
        const time = new Date(alarm.createdAt).getTime();
        return Number.isFinite(time) && time >= fromTs && time <= toTs;
      });

      const inspections = await prisma.inspection.findMany({
        where: {
          createdAt: {
            gte: from,
            lte: to,
          },
        },
      });

      const dateSeries = buildDateSeries(from, to);
      const trendMap = new Map<string, number>(dateSeries.map((date) => [date, 0]));

      const alarmStatusMap: Record<AlarmStatus, number> = {
        open: 0,
        ack: 0,
        closed: 0,
      };

      const alarmTargetMap: Record<AlarmTargetType, number> = {
        pipeline: 0,
        device: 0,
      };

      for (const alarm of alarms) {
        const date = toDateKey(new Date(alarm.createdAt));
        trendMap.set(date, (trendMap.get(date) ?? 0) + 1);
        alarmStatusMap[alarm.status] += 1;
        alarmTargetMap[alarm.targetType] += 1;
      }

      const riskMap: Record<RiskLevel, number> = {
        low: 0,
        medium: 0,
        high: 0,
      };

      for (const inspection of inspections) {
        riskMap[toRiskLevel(inspection.riskScore)] += 1;
      }

      const done = inspections.length;
      const pendingFromOpenAlarms = alarmStatusMap.open;
      const total = done + pendingFromOpenAlarms;

      const overview: DashboardOverview = {
        alarmTrend: dateSeries.map((date) => ({
          date,
          count: trendMap.get(date) ?? 0,
        })),
        inspectionCompletion: {
          done,
          total,
        },
        riskLevelDistribution: (Object.keys(riskMap) as RiskLevel[]).map((level) => ({
          level,
          count: riskMap[level],
        })),
        alarmStatusDistribution: (Object.keys(alarmStatusMap) as AlarmStatus[]).map((status) => ({
          status,
          count: alarmStatusMap[status],
        })),
        alarmTargetDistribution: (Object.keys(alarmTargetMap) as AlarmTargetType[]).map((targetType) => ({
          targetType,
          count: alarmTargetMap[targetType],
        })),
      };

      return reply.send(ok(request.id, overview));
    },
  );
}
