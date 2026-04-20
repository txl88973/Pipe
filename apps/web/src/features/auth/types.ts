export type Role = 'admin' | 'inspector';

export type AuthUser = {
  id: string;
  name: string;
  role: Role;
};

export type LoginRequest = {
  username: string;
  password: string;
};

export type LoginResponse = {
  accessToken: string;
  user: AuthUser;
};
