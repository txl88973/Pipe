// 类型契约
export type Role = 'admin' | 'inspector';

export type PublicUser = {
  id: string;
  name: string;
  role: Role;
};

export type JwtPayload = {
  sub: string;
  name: string;
  role: Role;
};
