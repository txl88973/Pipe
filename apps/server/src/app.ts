import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import websocket from '@fastify/websocket';
import Fastify from 'fastify';
import { fail } from './common/response.js';
import { prisma } from './lib/prisma.js';
import { alarmRoutes } from './modules/alarms/routes.js';
import { registerAlarmSocketRoute } from './modules/alarms/stream.js';
import { authRoutes } from './modules/auth/routes.js';
import { deviceRoutes } from './modules/devices/routes.js';
import { dashboardRoutes } from './modules/dashboard/routes.js';
import { inspectionRoutes } from './modules/inspections/routes.js';
import { pipelineRoutes } from './modules/pipelines/routes.js';

export async function buildApp() {
  const app = Fastify({ logger: true }); // 创建Fastify实例
  
  await app.register(cors, {// 注册cors
    origin: true,// 表示按请求来源动态放行
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],// head允许带Authorization，前端带token
  });

  await app.register(jwt, {// 注册jwt，之后Fastify实例才可以使用jwt方法
    secret: process.env.JWT_SECRET ?? 'pipeops-dev-secret',
  });


  await app.register(websocket);// 注册WebSocket
  registerAlarmSocketRoute(app);// 注册告警socket路由

  app.get('/health', async () => ({// 健康接口检查
    status: 'ok',
    service: 'pipeops-server',
    now: new Date().toISOString(),
  }));

  app.register(// 注册业务路由并统一挂载前缀
    async (api) => {
      await authRoutes(api);
      await pipelineRoutes(api);
      await deviceRoutes(api);
      await alarmRoutes(api);
      await inspectionRoutes(api);
      await dashboardRoutes(api);

      api.get('/ping', async (request) => {
        return {
          code: 0,
          message: 'ok',
          data: { pong: true },
          requestId: request.id,
        };
      });
    },
    { prefix: '/api/v1' },
  );


  app.addHook('onClose', async () => {// 释放数据库连接，服务关闭时断开Prisma连接，避免资源泄露
    await prisma.$disconnect();
  });

  app.setNotFoundHandler((request, reply) => {// 统一404响应
    reply.code(404).send(fail(request.id, 40400, 'Not Found'));
  });

  return app;
}
