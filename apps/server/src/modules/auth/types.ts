// 类型契约
export type Role = 'admin' | 'inspector';

/**
 * 返回给前端的公开用户信息
 *
 * 只保留前端会话和权限判断需要的字段，
 * 不把 passwordHash 等数据库内部字段暴露出去。
 */
export type PublicUser = {
  id: string;
  name: string;
  role: Role;
};

/**
 * 当前系统里的 token 类型：
 * - access：普通接口访问令牌
 * - refresh：刷新 access token 用的令牌
 */
export type TokenType = 'access' | 'refresh';

/**
 * JWT 载荷
 *
 * 说明：
 * - sub：用户主键，后续 refresh / 鉴权时会用它回查用户
 * - tokenType：区分这是 access token 还是 refresh token
 */
export type JwtPayload = {
  sub: string;
  name: string;
  role: Role;
  tokenType: TokenType;
};

/**
 * 语义化别名。
 * 后面写 refresh 逻辑时，用 AuthTokenPayload 这个名字会更清楚。
 */
export type AuthTokenPayload = JwtPayload;
