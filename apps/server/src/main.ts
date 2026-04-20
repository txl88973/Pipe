import { buildApp } from './app.js';
// 该文件职责单一，只负责把服务拉起来
async function bootstrap() { // 启动函数
  const app = await buildApp(); // 创建并装配Fastify应用
  const host = process.env.HOST ?? '0.0.0.0'; // 读环境变量
  const port = Number(process.env.PORT ?? 3001);

  try {
    await app.listen({ host, port }); // 启动服务
    app.log.info(`server started at http://${host}:${port}`);
  } catch (error) {
    app.log.error(error);
    process.exit(1);
  }
}

void bootstrap();// 立刻调用，不关心返回
