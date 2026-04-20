import type { FastifyInstance } from 'fastify';
import { ensureAuth, ensureRole } from '../../common/auth.js';
import { fail, ok } from '../../common/response.js';
import { createPipeline, getPipelineById, listPipelines } from './data.js';

/**
 * 管线模块路由层
 *
 * 功能：
 * - 管线列表/详情查询（登录用户可用）
 * - 新建管线（仅 admin）
 */

// 列表查询参数：type 按类型筛选，keyword 按名称/ID 模糊筛选。
type ListQuery = {
  type?: string;
  keyword?: string;
};

// 新建管线请求体（运行时会继续做必填与点位数量校验）。
type CreatePipelineBody = {
  name?: string;
  type?: string;
  diameter?: number;
  material?: string;
  points?: [number, number, number][];
};

export async function pipelineRoutes(app: FastifyInstance) {
  // GET /pipelines：查询管线列表。
  app.get<{ Querystring: ListQuery }>('/pipelines', { preHandler: [ensureAuth] }, async (request, reply) => {
    const pipelines = await listPipelines(request.query);
    return reply.send(ok(request.id, pipelines));
  });

  // GET /pipelines/:id：查询单条管线详情。
  app.get<{ Params: { id: string } }>('/pipelines/:id', { preHandler: [ensureAuth] }, async (request, reply) => {
    const pipeline = await getPipelineById(request.params.id);

    if (!pipeline) {
      return reply.code(404).send(fail(request.id, 40401, 'Pipeline not found'));
    }

    return reply.send(ok(request.id, pipeline));
  });

  // POST /pipelines：新建管线（仅 admin）。
  app.post<{ Body: CreatePipelineBody }>(
    '/pipelines',
    { preHandler: [ensureAuth, ensureRole(['admin'])] },
    async (request, reply) => {
      const { name, type, diameter, material, points } = request.body ?? {};

      // 基础业务校验：字段完整，且至少有 2 个点才能形成线段。
      if (!name || !type || !diameter || !material || !points || points.length < 2) {
        return reply.code(400).send(fail(request.id, 40001, 'Invalid pipeline payload'));
      }

      const pipeline = await createPipeline({
        name,
        type,
        diameter,
        material,
        points,
      });

      return reply.code(201).send(ok(request.id, pipeline));
    },
  );
}
