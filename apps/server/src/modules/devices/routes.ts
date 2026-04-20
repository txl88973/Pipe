import type { FastifyInstance } from 'fastify';
import { ensureAuth, ensureRole } from '../../common/auth.js';
import { fail, ok } from '../../common/response.js';
import { prisma } from '../../lib/prisma.js';
import { createDevice, getDeviceById, listDevices } from './data.js';

/**
 * 设备模块路由层
 *
 * 功能：
 * - 设备列表/详情查询（登录用户可用）
 * - 新建设备（仅 admin）
 */

// 新建设备请求体。position 约定为 [lng, lat, alt]。
type CreateDeviceBody = {
  name?: string;
  type?: string;
  status?: 'normal' | 'warning';
  position?: [number, number, number];
  pipelineId?: string;
  manufacturer?: string;
  installDate?: string;
};

// 设备状态白名单。
const DEVICE_STATUS = new Set(['normal', 'warning']);

export async function deviceRoutes(app: FastifyInstance) {
  // GET /devices：查询设备列表。
  app.get('/devices', { preHandler: [ensureAuth] }, async (request, reply) => {
    const devices = await listDevices();
    return reply.send(ok(request.id, devices));
  });

  // GET /devices/:id：查询设备详情。
  app.get<{ Params: { id: string } }>('/devices/:id', { preHandler: [ensureAuth] }, async (request, reply) => {
    const device = await getDeviceById(request.params.id);

    if (!device) {
      return reply.code(404).send(fail(request.id, 40402, 'Device not found'));
    }

    return reply.send(ok(request.id, device));
  });

  // POST /devices：新建设备（仅 admin）。
  app.post<{ Body: CreateDeviceBody }>(
    '/devices',
    { preHandler: [ensureAuth, ensureRole(['admin'])] },
    async (request, reply) => {
      const { name, type, status, position, pipelineId, manufacturer, installDate } = request.body ?? {};

      // 坐标格式校验：必须是三个有限数值。
      const positionValid =
        Array.isArray(position) &&
        position.length === 3 &&
        position.every((item) => typeof item === 'number' && Number.isFinite(item));

      if (!name || !type || !status || !DEVICE_STATUS.has(status) || !positionValid || !pipelineId) {
        return reply.code(400).send(fail(request.id, 40003, 'Invalid device payload'));
      }

      // 外键存在性校验：pipelineId 必须对应真实管线。
      const pipeline = await prisma.pipeline.findUnique({
        where: {
          id: pipelineId,
        },
        select: {
          id: true,
        },
      });

      if (!pipeline) {
        return reply.code(404).send(fail(request.id, 40401, 'Pipeline not found'));
      }

      // 校验通过后写入设备记录。
      const device = await createDevice({
        name,
        type,
        status,
        position,
        pipelineId,
        manufacturer,
        installDate,
      });

      return reply.code(201).send(ok(request.id, device));
    },
  );
}
