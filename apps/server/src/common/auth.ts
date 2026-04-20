import type { FastifyReply, FastifyRequest } from 'fastify';
import type { JwtPayload, Role } from '../modules/auth/types.js';
import { fail } from './response.js';
// 鉴权守卫，可复用守卫文件
export async function ensureAuth(request: FastifyRequest, reply: FastifyReply) {// 内部调用request.jwtVerify<JwtPayload>()验token
  try {
    await request.jwtVerify<JwtPayload>();
  } catch {
    return reply.code(401).send(fail(request.id, 40101, 'Unauthorized'));
  }
}

export function ensureRole(allow: Role[]) {
  return async function checkRole(request: FastifyRequest, reply: FastifyReply) {
    if (!allow.includes(request.user.role)) {
      return reply.code(403).send(fail(request.id, 40301, 'Forbidden'));
    }
  };
}
