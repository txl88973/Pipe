import type { FastifyInstance, FastifyReply } from 'fastify';
import { ensureAuth, ensureRole } from '../../common/auth.js';
import { fail, ok } from '../../common/response.js';
import { findPublicUserById, listPublicUsers, verifyAuthUser } from './data.js';
import type { AuthTokenPayload, Role, PublicUser } from './types.js';
// 认证路由层，路由层负责“http协议细节+调用data层”
// 这一层主要做三件事：
// 1.定义接口地址
// 2.处理请求参数、权限、状态码这些HTTP细节
// 3.调用下面的数据/业务函数拿结果，再返回给前端
type LoginBody = {// 登录接口请求体类型定义
  username?: string; // ?表示可选字段 
  password?: string;
};

type ListUsersQuery = {// /users接口的query参数类型定义
  role?: Role;
};

const ALLOWED_ROLES: Role[] = ['admin', 'inspector'];
const REFRESH_COOKIE_NAME = 'refresh_token';// refresh token 的 cookie 名称
const ACCESS_TOKEN_EXPIRES_IN = '15m';// access token 只给短时访问接口用，生命周期短一些
const REFRESH_TOKEN_EXPIRES_IN = '7d';// refresh token 生命周期更长，用来做恢复登录和无感刷新

// 设置 refresh token 的 HttpOnly Cookie
function setRefreshCookie(reply: FastifyReply, refreshToken: string) {
  // 给客户端设置 Cookie，存储 refreshToken（核心：安全、防XSS）
  reply.setCookie(REFRESH_COOKIE_NAME, refreshToken, {
    httpOnly: true,// 关键：JS 无法读取，防止 XSS 窃取 refreshToken
    sameSite: 'lax', // 限制部分跨站请求自动携带 Cookie，降低 CSRF 风险
    secure: process.env.NODE_ENV === 'production', // 生产环境启用 HTTPS 加密传输，开发环境关闭
    path: '/api/v1/auth',// 限制该 Cookie 只在 /api/v1/auth 路径下生效
    maxAge: 60 * 60 * 24 * 7,// Cookie 有效期：7 天
  });
}

// 清除 refresh token Cookie
function clearRefreshCookie(reply: FastifyReply) {
  reply.clearCookie(REFRESH_COOKIE_NAME, {
    path: '/api/v1/auth',
  });
}

// 签发 access token：给普通 API 请求使用
async function signAccessToken(reply: FastifyReply, user: PublicUser) {
  const payload: AuthTokenPayload = {
    sub: user.id,
    name: user.name,
    role: user.role,
    tokenType: 'access',
  };

  // 用 fastify-jwt 签名生成 token
  return reply.jwtSign(payload, {
    expiresIn: ACCESS_TOKEN_EXPIRES_IN,
  });
}

// 签发 refresh token：只给 /auth/refresh 使用
async function signRefreshToken(reply: FastifyReply, user: PublicUser) {
  const payload: AuthTokenPayload = {
    sub: user.id,
    name: user.name,
    role: user.role,
    tokenType: 'refresh',
  };

  // 签发长有效期 refresh token
  return reply.jwtSign(payload, {
    expiresIn: REFRESH_TOKEN_EXPIRES_IN,
  });
}


export async function authRoutes(app: FastifyInstance) {// app参数是一个Fastify实例，authRouters是整个路由注册函数
  app.post<{ Body: LoginBody }>('/auth/login', async (request, reply) => {// 第一个接口登录：/auth/login，注册一个post /auth/login接口，请求体类型是LoginBody
    const { username = '', password = '' } = request.body ?? {};
    const user = await verifyAuthUser(username, password);// 调data层校验账号密码

    if (!user) {// 登录失败
      return reply.code(401).send(fail(request.id, 40101, 'Invalid username or password'));
    }// replay.code(401)HTTP状态码是401，表示未授权/认证失败,fail返回统一错误结构，request.id这次请求的唯一id，方便排查日志

    // 登录成功后同时签发两种 token：
    // 1) access token：给普通 API 请求带 Authorization
    // 2) refresh token：写入 HttpOnly Cookie，供恢复登录和无感刷新
    const accessToken = await signAccessToken(reply, user);
    const refreshToken = await signRefreshToken(reply, user);

    // refresh token 不返回给前端 JS，而是放到 HttpOnly Cookie 里
    setRefreshCookie(reply, refreshToken);

    return reply.send(// 登录成功返回，拿到token和当前用户信息
      ok(request.id, {
        accessToken,
        user,
      }),
    );
  });

  // 刷新 access token：
  // 前端不会把 refresh token 暴露给 JS，而是由浏览器自动带 HttpOnly Cookie 过来
  app.post('/auth/refresh', async (request, reply) => {
    const refreshToken = request.cookies[REFRESH_COOKIE_NAME];

    // 没带 refresh token，说明当前浏览器里没有可恢复的登录态
    if (!refreshToken) {
      return reply.code(401).send(fail(request.id, 40102, 'Refresh token missing'));
    }

    try {
      // 这里不能用 request.jwtVerify()，
      // 因为 refresh token 不是走 Authorization header，而是从 Cookie 里单独取出来的。
      const payload = await app.jwt.verify<AuthTokenPayload>(refreshToken);

      // 明确要求只能拿 refresh token 来调 refresh 接口
      if (payload.tokenType !== 'refresh') {
        return reply.code(401).send(fail(request.id, 40103, 'Invalid refresh token'));
      }

      // 根据 token 里的 sub 回查当前用户
      const user = await findPublicUserById(payload.sub);

      if (!user) {
        return reply.code(401).send(fail(request.id, 40104, 'User not found'));
      }

      // 刷新成功后，重新签发：
      // 1) 新 access token
      // 2) 新 refresh token（简单轮换）
      const accessToken = await signAccessToken(reply, user);
      const newRefreshToken = await signRefreshToken(reply, user);

      // 用新 refresh token 覆盖旧 Cookie
      setRefreshCookie(reply, newRefreshToken);

      return reply.send(
        ok(request.id, {
          accessToken,
          user,
        }),
      );
    } catch {
      return reply.code(401).send(fail(request.id, 40105, 'Refresh token expired or invalid'));
    }
  });


  // 接口：当前用户信息/auth/me 
  // 注册一个Get /auth/me接口，并在进入处理函数前先执行ensureAuth
  app.get('/auth/me', { preHandler: [ensureAuth] }, async (request, reply) => {
    // perhandler: [ensureAuth]是什么？ 是前置处理器,在真正执行下面代码时先跑ensureAuth

    const user = await findPublicUserById(request.user.sub);

    if (!user) {
      return reply.code(401).send(fail(request.id, 40101, 'Unauthorized'));
    }

    return reply.send(ok(request.id, user));
  });

  // 接口：用户列表/users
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

  // 退出登录：
  // 核心是清掉 refresh token Cookie，避免页面刷新后又被恢复登录
  app.post('/auth/logout', async (request, reply) => {
    clearRefreshCookie(reply);

    return reply.send(
      ok(request.id, {
        success: true,
      }),
    );
  });

}
