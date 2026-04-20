import type { Role } from '../modules/auth/types.js';

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: {
      sub: string;
      name: string;
      role: Role;
    };
    user: {
      sub: string;
      name: string;
      role: Role;
    };
  }
}
