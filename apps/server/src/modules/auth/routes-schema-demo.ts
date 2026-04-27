import type { FastifyInstance } from 'fastify';
import { ensureAuth, ensureRole } from '../../common/auth.js';
import { fail, ok } from '../../common/response.js';
import { findPublicUserById, listPublicUsers, verifyAuthUser } from './data.js';
import type { JwtPayload, Role } from './types.js';
// 认证路由层，路由层负责“http协议细节+调用data层”
// 这一层主要做三件事：
// 1.定义接口地址
// 2.处理请求参数、权限、状态码这些HTTP细节
// 3.调用下面的数据/业务函数拿结果，再返回给前端
type LoginBody = {// 登录接口请求体类型定义
  username: string; 
  password: string;
};

const loginBodySchema = {
  type: 'object',
  required: ['username', 'password'],
  properties: {
    username: { type: 'string', minLength: 1 },
    password: { type: 'string', minLength: 1 },
  },
  additionalProperties: false, // 不接受多余字段
} as const;

const publicUserSchema = {
  type: 'object',
  required: ['id', 'name', 'role'],
  properties: {
    id: { type: 'string' },
    name: { type: 'string' },
    role: {
      type: 'string',
      enum: ['admin', 'inspector'],
    },
  },
  additionalProperties: false,
} as const;

const loginSuccessResponseSchema = {
  type: 'object',
  required: ['code', 'message', 'data', 'requestId'],
  properties: {
    code: { type: 'number', enum: [0] },
    message: { type: 'string', enum: ['ok'] },
    requestId: { type: 'string' },
    data: {
      type: 'object',
      required: ['accessToken', 'user'],
      properties: {
        accessToken: { type: 'string' },
        user: publicUserSchema,
      },
      additionalProperties: false,
    },
  },
  additionalProperties: false,
} as const;

const loginUnauthorizedResponseSchema = {
  type: 'object',
  required: ['code', 'message', 'data', 'requestId'],
  properties: {
    code: { type: 'number', enum: [40101] },
    message: { type: 'string', enum: ['Invalid username or password'] },
    data: { type: 'null' },
    requestId: { type: 'string' },
  },
  additionalProperties: false,
} as const;


type ListUsersQuery = {// /users接口的query参数类型定义
  role?: Role;
};

const ALLOWED_ROLES: Role[] = ['admin', 'inspector'];

export async function authRoutes(app: FastifyInstance) {// app参数是一个Fastify实例，authRouters是整个路由注册函数
  // app.post<{ Body: LoginBody }>('/auth/login', async (request, reply) => {// 第一个接口登录：/auth/login，注册一个post /auth/login接口，请求体类型是LoginBody
  //   const { username = '', password = '' } = request.body ?? {};
  //   const user = await verifyAuthUser(username, password);// 调data层校验账号密码

  //   if (!user) {// 登录失败
  //     return reply.code(401).send(fail(request.id, 40101, 'Invalid username or password'));
  //   }// replay.code(401)HTTP状态码是401，表示未授权/认证失败,fail返回统一错误结构，request.id这次请求的唯一id，方便排查日志

  //   // 校验成功后组JWT payload，挑必要字段放进去
  //   const payload: JwtPayload = {
  //     sub: user.id,
  //     name: user.name,
  //     role: user.role,
  //   };

  //   // 签发token，根据payload生成一个JWT token，有效期12小时，后面前端会把这个token存起来，请求其他接口时带上
  //   const accessToken = await reply.jwtSign(payload, {
  //     expiresIn: '12h',
  //   });

  //   return reply.send(// 登录成功返回，拿到token和当前用户信息
  //     ok(request.id, {
  //       accessToken,
  //       user,
  //     }),
  //   );
  // });

  app.post<{ Body: LoginBody }>(
    '/auth/login',
    {
      schema: {
        body: loginBodySchema,
        response: {
          200: loginSuccessResponseSchema,
          401: loginUnauthorizedResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { username, password } = request.body;
      const user = await verifyAuthUser(username, password);

      if (!user) {
        return reply.code(401).send(fail(request.id, 40101, 'Invalid username or password'));
      }

      const payload: JwtPayload = {
        sub: user.id,
        name: user.name,
        role: user.role,
        tokenType: 'access',
      };


      const accessToken = await reply.jwtSign(payload, {
        expiresIn: '12h',
      });

      return reply.send(
        ok(request.id, {
          accessToken,
          user,
        }),
      );
    },
  );



  // 第二个接口：当前用户信息/auth/me 
  // 注册一个Get /auth/me接口，并在进入处理函数前先执行ensureAuth
  app.get('/auth/me', { preHandler: [ensureAuth] }, async (request, reply) => {
    // perhandler: [ensureAuth]是什么？ 是前置处理器,在真正执行下面代码时先跑ensureAuth

    const user = await findPublicUserById(request.user.sub);

    if (!user) {
      return reply.code(401).send(fail(request.id, 40101, 'Unauthorized'));
    }

    return reply.send(ok(request.id, user));
  });

  // 第三个接口：用户列表/users
  // 注册一个 GET /users 接口，请求 query 类型是 ListUsersQuery，并且要先通过登录校验和角色校验
  app.get<{ Querystring: ListUsersQuery }>(
    '/users',
    { preHandler: [ensureAuth, ensureRole(['admin'])] },// 两个前置守卫，确认登录并确认角色为admin
    async (request, reply) => {
      const role = request.query.role;

      if (role && !ALLOWED_ROLES.includes(role)) {
        return reply.code(400).send(fail(request.id, 40015, 'Invalid role'));
      }

      const users = await listPublicUsers(role);
      return reply.send(ok(request.id, users));
    },
  );
}
