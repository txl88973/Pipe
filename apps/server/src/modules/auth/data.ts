import { compare } from 'bcryptjs';// 用来做密码比对，数据库里密码存哈希值，而登录用的明文密码，不能直接===比哈希，所以用bcrryptjs.compare()
import { prisma } from '../../lib/prisma.js';// Prisma客户端，数据库操作工具
import type { PublicUser, Role } from './types.js';
// 数据访问+映射
// 这层不直接碰HTTP，只处理“查库和业务数据映射”
const VALID_ROLES: Role[] = ['admin', 'inspector'];// 系统里认可的角色白名单

function normalizeRole(role: string): Role | null {// 把一个普通字符串 role，规范化成系统认可的 Role；如果不合法就返回 null
  return VALID_ROLES.includes(role as Role) ? (role as Role) : null;
}

function toDisplayName(username: string) {// 把用户名转成展示名,首字母大写
  if (!username) {
    return 'User';
  }

  return username.charAt(0).toUpperCase() + username.slice(1);
}

// 判断“用户输入的密码”是否和数据库里的密码记录匹配
async function verifyPassword(password: string, passwordHash: string) {
  if (passwordHash.startsWith('{plain}')) {// 伪装成带前缀的明文存储情况，就把前缀去掉直接和用户密码比较
    return passwordHash.slice('{plain}'.length) == password;
  }

  try {
    return await compare(password, passwordHash);// 正常bcrypt哈希比较
  } catch {
    return false;
  }
}

// 把数据库里的用户记录，转换成系统对外暴露的PublicUser
function toPublicUser(input: { id: string; username: string; role: string }): PublicUser | null {
  const role = normalizeRole(input.role);

  if (!role) {// 校验role
    return null;
  }

  return {// 字段映射
    id: input.id,
    name: toDisplayName(input.username),
    role,
  };
}

// 根据用户名和密码验证登录是否成功，成功就返回公开用户对象，失败返回null
export async function verifyAuthUser(username: string, password: string): Promise<PublicUser | null> {
  const user = await prisma.user.findUnique({// 去user表里找username = 当前输入用户名的那条记录
    where: {
      username,
    },
    select: {// 只取需要的字段
      id: true,
      username: true,
      role: true,
      passwordHash: true,
    },
  });

  if (!user) { // 用户不存在
    return null;
  }

  const matched = await verifyPassword(password, user.passwordHash);// 校验密码

  if (!matched) {// 密码不匹配
    return null;
  }

  return toPublicUser(user);// 成功返回公开用户对象
}

/**
 * 根据用户 id 返回公开用户信息
 *
 * 用途：
 * - /auth/me
 * - /auth/refresh
 *
 * 和 verifyAuthUser 的区别：
 * - verifyAuthUser 是“用户名密码校验登录”
 * - getPublicUserById 是“已经知道用户 id，再回查用户”
 */
// 根据用户id查公开用户信息
export async function findPublicUserById(id: string): Promise<PublicUser | null> {
  const user = await prisma.user.findUnique({
    where: {
      id,
    },
    select: {
      id: true,
      username: true,
      role: true,
    },
  });

  if (!user) {
    return null;
  }

  return toPublicUser(user);
}

// 获取公开用户列表，并且可以按角色筛选
export async function listPublicUsers(role?: Role): Promise<PublicUser[]> {
  const users = await prisma.user.findMany({
    where: {
      role: role ?? undefined,
    },
    select: {
      id: true,
      username: true,
      role: true,
    },
    orderBy: {
      username: 'asc',
    },
  });

  return users.map(toPublicUser).filter((user): user is PublicUser => Boolean(user));
}
