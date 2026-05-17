import Fastify from 'fastify';
import fastifyCors from '@fastify/cors';
import fastifyCookie from '@fastify/cookie';
import fastifyJwt from '@fastify/jwt';
import fastifyWebsocket from '@fastify/websocket';
import { fail } from './common/response.js';
import { prisma } from './lib/prisma.js';
import { alarmRoutes } from './modules/alarms/routes.js';
import { registerAlarmSocketRoute } from './modules/alarms/stream.js';
import { authRoutes } from './modules/auth/routes.js';
import { dashboardRoutes } from './modules/dashboard/routes.js';
import { deviceRoutes } from './modules/devices/routes.js';
import { inspectionRoutes } from './modules/inspections/routes.js';
import { pipelineRoutes } from './modules/pipelines/routes.js';

/**
 * 应用装配入口（buildApp）
 *
 * 这里不写具体业务逻辑，只做三类事情：
 * 1) 注册基础插件：CORS / Cookie / JWT / WebSocket
 * 2) 挂载所有 HTTP / WS 路由
 * 3) 补统一兜底：健康检查、404、关闭时释放 Prisma 连接
 */
export async function buildApp() {
  const app = Fastify({ // 创建Fastify实例
    logger: true,
  });

  /**淘汰
  await app.register(fastifyCors, {
    origin: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });*/

  /**
   * 认证方案升级后，前端会使用：
   * - access token：仅存内存，走 Authorization Bearer
   * - refresh token：走 HttpOnly Cookie
   *
   * 因此这里必须：
   * - 显式允许 credentials
   * - 显式限制允许的前端来源，而不是直接 origin: true
   */
  await app.register(fastifyCors, {// 注册 fastify-cors 插件，处理跨域请求
    // 动态配置允许跨域的源（Origin）
    origin(origin, callback) {
       // 白名单：允许访问的前端地址
      const allowlist = [
        undefined, // 允许 非浏览器/无跨域场景（如Postman、curl、后端直接请求）
        'http://localhost:5173',
        'http://127.0.0.1:5173',
        'http://localhost:18080',
        'http://127.0.0.1:18080',
      ];

      // 如果请求来源在白名单内，允许跨域
      if (!origin || allowlist.includes(origin)) {
        callback(null, true);
        return;
      }

      // 不在白名单 → 拒绝跨域
      callback(new Error(`Origin ${origin} is not allowed`), false);
    },
    credentials: true, // 允许跨域携带凭证（Cookie、Authorization请求头）
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],// 允许的跨域请求方法
    allowedHeaders: ['Content-Type', 'Authorization'],// 允许跨域传递的请求头
  });

  await app.register(fastifyCookie)

  await app.register(fastifyJwt, {
    secret: process.env.JWT_SECRET ?? 'pipeops-dev-secret',
  });

  await app.register(fastifyWebsocket);// 注册WebSocket
  registerAlarmSocketRoute(app);// 注册告警socket路由

  app.get('/health', async () => ({
    /**
    * 健康检查接口：给 Docker / 运维探活用。
    */
    status: 'ok',
  }));

  /**
   * 统一挂载业务 HTTP 路由。
   * prefix 统一收口到 /api/v1，前端 axios 也按这个前缀请求。
   */
  await app.register(async (api) => {
    api.register(authRoutes);
    api.register(pipelineRoutes);
    api.register(deviceRoutes);
    api.register(alarmRoutes);
    api.register(inspectionRoutes);
    api.register(dashboardRoutes);
  }, { prefix: '/api/v1' });

  /**
   * 服务关闭时释放 Prisma 连接，避免进程退出不干净。
   */
  app.addHook('onClose', async () => {
    await prisma.$disconnect();
  });

  /**
   * 统一 404 输出，保持和项目统一响应结构一致。
   */
  app.setNotFoundHandler((request, reply) => {
    reply.code(404).send(fail(request.id, 40404, 'Route not found'));
  });

  return app;
}
