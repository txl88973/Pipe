import type { AlarmItem } from '../../features/alarms/types';

// 告警WebSocket客户端,"长连接订阅"模式

type AlarmServerEventName = 'alarm_created' | 'alarm_updated';

type AlarmServerEvent = {
  event: AlarmServerEventName;
  data: AlarmItem;
};

type AlarmSocketCallbacks = {// 创建 socket 客户端时，调用方可以传入的回调集合。
  onAlarmEvent: (payload: AlarmServerEvent) => void;
  onOpen?: () => void;
  onClose?: () => void;
  onError?: (event: Event) => void;
};

type AlarmSocketClient = {
  close: () => void;
};

/**
 * 根据 API 地址推导 WS 地址。
 *
 * 例：
 * - http://localhost:13001/api/v1 -> ws://localhost:13001/ws/alarms?token=...
 */
function buildAlarmSocketUrl(token: string) {
  const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:13001/api/v1';
  const parsed = new URL(apiBaseUrl);// 把字符串 API 地址解析成 URL 对象,方便拿protocol、host
  const protocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:';

  return `${protocol}//${parsed.host}/ws/alarms?token=${encodeURIComponent(token)}`;// token 放到 query 参数
}

/**
 * 运行时类型守卫：校验服务端推送的 data 是否满足 AlarmItem 关键字段。
 */
function isAlarmItem(value: unknown): value is AlarmItem {// value is AlarmItem 类型谓词 / 类型守卫
  if (!value || typeof value !== 'object') {
    return false;
  }

  const item = value as Record<string, unknown>;

  return (
    typeof item.id === 'string' &&
    typeof item.level === 'string' &&
    typeof item.status === 'string' &&
    typeof item.targetType === 'string' &&
    typeof item.targetId === 'string' &&
    typeof item.content === 'string' &&
    typeof item.createdAt === 'string' &&
    typeof item.updatedAt === 'string'
  );
}

/**
 * 解析服务端消息，只接收 alarm_created / alarm_updated 两种业务事件。
 */
function parseAlarmEvent(raw: string): AlarmServerEvent | null {
  try {
    const parsed = JSON.parse(raw) as { event?: string; data?: unknown };// 判断是否是合法JSON

    if (parsed.event !== 'alarm_created' && parsed.event !== 'alarm_updated') {
      return null;
    }

    if (!isAlarmItem(parsed.data)) {
      return null;
    }

    return {
      event: parsed.event,
      data: parsed.data,
    };
  } catch {
    return null;
  }
}

/**
 * 创建告警 WS 客户端
 *
 * 行为：
 * 1) 建立连接后发送 subscribe_alarm_stream
 * 2) 接收业务事件并回调给上层
 * 3) 断线后 2s 自动重连
 */
export function createAlarmSocketClient(token: string, callbacks: AlarmSocketCallbacks): AlarmSocketClient {
  let closed = false;// 客户端是否已经被“人为关闭”
  let reconnectTimer: number | null = null;// 保存重连定时器 ID，方便之后清理
  let socket: WebSocket | null = null;// 保存当前 WebSocket 实例。

  const connect = () => {
    if (closed) {
      return;
    }

    socket = new WebSocket(buildAlarmSocketUrl(token));

    socket.addEventListener('open', () => {// open 事件：连接成功后做什么
      callbacks.onOpen?.();// 如果调用方传了 onOpen，就执行；没传就跳过
      socket?.send(JSON.stringify({ event: 'subscribe_alarm_stream' }));// 发送订阅消息
    });

    socket.addEventListener('message', (event) => {// message 事件：收到服务端消息后怎么处理
      if (typeof event.data !== 'string') {
        return;
      }

      const alarmEvent = parseAlarmEvent(event.data);
      if (!alarmEvent) {
        return;
      }

      callbacks.onAlarmEvent(alarmEvent);// 把底层 WS 消息交给业务层处理
    });

    socket.addEventListener('error', (event) => {
      callbacks.onError?.(event);// 错误上抛给调用方
    });

    socket.addEventListener('close', () => {
      callbacks.onClose?.();

      if (!closed) {// 非主动关闭，2秒后重连
        reconnectTimer = window.setTimeout(connect, 2000);
      }
    });
  };

  connect();

  return {
    close() {
      closed = true;
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);// 清理未触发的重连定时器
      }
      socket?.close();
    },
  };
}
