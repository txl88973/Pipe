import type { FastifyInstance } from 'fastify';
import type { JwtPayload } from '../auth/types.js';
import type { AlarmItem } from './data.js';// 推送给前端的告警数据

/**
 * 告警 WebSocket 推送层
 *
 * 设计目标：
 * 1) 建立 /ws/alarms 实时通道，向前端推送告警新增与更新
 * 2) 握手阶段基于 JWT 做鉴权，未授权连接立即关闭
 * 3) 按角色过滤推送范围：admin 全量，inspector 仅本人相关
 * 4) 只做“事件通知”，权威数据仍由 HTTP + 数据库提供
 */
// 这个文件不负责“产生告警数据”，它只负责“把告警事件推送出去”

// 仅声明本模块用到的 socket 能力，避免依赖具体 ws 实现细节。
type AlarmSocket = {
  readyState: number; // 当前连接状态
  send: (data: string) => void; // 发消息
  close: (code?: number, reason?: string) => void; // 关连接
  on: (event: 'message' | 'close' | 'error', listener: (...args: unknown[]) => void) => void; // 监听消息、关闭、异常
};

// 当前仅推送两类业务事件：新告警、告警更新。
type AlarmStreamEventName = 'alarm_created' | 'alarm_updated';

// 服务端维护的连接上下文：连接对象 + 是否完成订阅 + 用户身份。
type AlarmSocketClient = {
  socket: AlarmSocket;// 这个用户对应的WebSocket连接对象
  subscribed: boolean;
  user: JwtPayload;
};

type AlarmClientMessage = {
  type?: string;
  event?: string;
  timestamp?: number;
};

type PublishAlarmOptions = {// 额外参数
  alsoAllowUserIds?: string[];
};

// 进程内连接池（单实例内有效；多实例部署需外接消息总线做广播同步）。
const clients = new Set<AlarmSocketClient>();
const WS_OPEN_STATE = 1;// WebSocket 的“已打开”状态码
const WS_UNAUTHORIZED_CLOSE_CODE = 4401;

function createConnectionId() {
  return `conn_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function createEventId() {
  return `evt_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function toServerAlarmType(event: AlarmStreamEventName, alarm: AlarmItem) {
  if (event === 'alarm_created') {
    return 'alarm.created';
  }

  if (alarm.status === 'closed') {
    return 'alarm.closed';
  }

  return 'alarm.updated';
}

// 统一 JSON 发送封装：仅对 OPEN 状态连接发送，避免向已关闭连接写数据。
function sendJson(socket: AlarmSocket, payload: unknown) {
  if (socket.readyState !== WS_OPEN_STATE) {// 判断连接是否还开着
    return;
  }

  socket.send(JSON.stringify(payload));
}

// 解析客户端消息，兼容两种格式：
// 1) 纯字符串："subscribe_alarm_stream"
// 2) 旧 JSON：{ "event": "subscribe_alarm_stream" }
// 3) 新 JSON：{ "type": "ping" }
function parseClientEvent(raw: string): string | null {
  if (raw === 'subscribe_alarm_stream') {
    return 'subscribe_alarm_stream';
  }

  try {
    const parsed = JSON.parse(raw) as AlarmClientMessage;

    if (parsed.type === 'ping') {
      return 'ping';
    }

    if (typeof parsed.event === 'string') {
      return parsed.event;
    }

    if (typeof parsed.type === 'string') {
      return parsed.type;
    }

    return null;
  } catch {
    return null;
  }
}

// 推送可见性规则（数据权限）：
// - admin：可接收全部告警事件
// - inspector：仅接收 assigneeId 为自己的告警
// - alsoAllowUserIds：用于改派场景，让“旧 assignee”也能收到变更通知
function canReceiveAlarm(client: AlarmSocketClient, alarm: AlarmItem, options?: PublishAlarmOptions) {
  if (client.user.role === 'admin') {
    return true;
  }

  if (alarm.assigneeId === client.user.sub) {
    return true;
  }

  if (options?.alsoAllowUserIds?.includes(client.user.sub)) {
    return true;
  }

  return false;
}

/**
 * 注册告警 WS 路由
 *
 * 连接协议：
 * - URL: /ws/alarms?token=<jwt>
 * - 服务端先回 connected
 * - 客户端发送 subscribe_alarm_stream 后标记 subscribed
 * - 之后才会收到 alarm_created / alarm_updated
 */
export function registerAlarmSocketRoute(app: FastifyInstance) {
  app.get('/ws/alarms', { websocket: true }, (socket, request) => {// 注意这里不是普通 HTTP 接口，而是 { websocket: true }
    const query = request.query as { token?: string | string[] };
    const token = Array.isArray(query.token) ? query.token[0] : query.token;

    // token 缺失：直接用自定义未授权 close code 关闭。
    if (!token) {
      socket.close(WS_UNAUTHORIZED_CLOSE_CODE, 'Unauthorized');
      return;
    }

    let user: JwtPayload;

    // JWT 验证失败同样关闭连接，避免未授权订阅。
    try {
      user = app.jwt.verify<JwtPayload>(token);
    } catch {
      socket.close(WS_UNAUTHORIZED_CLOSE_CODE, 'Unauthorized');
      return;
    }

    const client: AlarmSocketClient = {
      socket,
      subscribed: false,
      user,
    };

    // 鉴权通过后纳入连接池。
    clients.add(client);

    const connectionId = createConnectionId();

    sendJson(socket, {
      type: 'connected',
      event: 'connected',
      connectionId,
      timestamp: Date.now(),
      data: {
        user: {
          id: user.sub,
          role: user.role,
        },
      },
    });

    // 监听客户端消息；只有订阅成功的连接才会收到业务推送。
    socket.on('message', (raw: unknown) => {
      const text =
        typeof raw === 'string'
          ? raw
          : raw instanceof Uint8Array
            ? Buffer.from(raw).toString()
            : '';
      const event = parseClientEvent(text);

      if (event === 'ping') {
        sendJson(socket, {
          type: 'pong',
          event: 'pong',
          timestamp: Date.now(),
        });
        return;
      }

      if (event === 'subscribe_alarm_stream' || event === 'subscribe') {
        client.subscribed = true;
        sendJson(socket, {
          type: 'subscribed',
          event: 'subscribed',
          timestamp: Date.now(),
          data: { ok: true },
        });
      }
    });

    // 连接关闭/异常时清理连接池，避免内存泄漏。
    const cleanup = () => {
      clients.delete(client);
    };

    socket.on('close', cleanup);
    socket.on('error', cleanup);
  });
}

/**
 * 发布告警事件到 WS 客户端
 *
 * 过滤顺序：
 * 1) 未订阅的连接跳过
 * 2) 无权限接收该告警的连接跳过
 * 3) 其余连接发送统一 payload
 */
export function publishAlarmEvent(event: AlarmStreamEventName, alarm: AlarmItem, options?: PublishAlarmOptions) {
  const timestamp = Date.now();
  const eventId = createEventId();
  const type = toServerAlarmType(event, alarm);
  const payload = {
    type,
    event,
    eventId,
    alarmId: alarm.id,
    timestamp,
    data: alarm,
    payload: alarm,
  };

  for (const client of clients) {// 遍历当前所有连接
    if (!client.subscribed) {// 没订阅的跳过
      continue;
    }

    if (!canReceiveAlarm(client, alarm, options)) {// 没权限的跳过
      continue;
    }

    sendJson(client.socket, payload);
  }
}

// 调试/观测用：查看当前连接总数与已订阅连接数。
export function getAlarmSocketStats() {
  let subscribed = 0;

  for (const client of clients) {
    if (client.subscribed) {
      subscribed += 1;
    }
  }

  return {
    totalConnections: clients.size,
    subscribedConnections: subscribed,
  };
}

/* 
把整个 stream.ts 串起来，它的完整链路就是这样的：
      前端用 /ws/alarms?token=... 建立连接
      服务端验证 JWT，不合法就关连接
      合法连接加入 clients
      服务端回 connected
      前端发 subscribe_alarm_stream
      服务端把该连接标记为 subscribed
      后端其他地方一旦有告警创建或更新，就调用 publishAlarmEvent
      publishAlarmEvent 遍历 clients
      跳过未订阅连接
      再按角色和指派关系做权限过滤
      给符合条件的客户端发送 JSON 消息

这个文件最核心的三点，你一定要记住：
      第一，连接成功不等于订阅成功。
      必须先 connected，再 subscribe_alarm_stream，后续才有业务推送。
      第二，WS 也做权限过滤。
      不是谁连上了都能收所有告警，admin 全量，inspector 只收自己相关。
      第三，WS 只负责通知，不负责作为最终数据源。
      真正可靠的数据还是数据库和 HTTP 接口。 
*/