import { EventDeduper } from './eventDeduper';
import { normalizeWsMessage, safeParseWsMessage, type NormalizedAlarmEvent, type WsClientMessage } from './message';

// 告警 WebSocket 客户端：负责连接、心跳、断线重连和消息去重。

export type AlarmSocketStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'closed' | 'error';

type AlarmSocketState = {
  status: AlarmSocketStatus;
  retryCount: number;
  lastConnectedAt: number | null;
  lastMessageAt: number | null;
  lastError: string | null;
};

type AlarmSocketCallbacks = {
  onAlarmEvent: (payload: NormalizedAlarmEvent) => void;
  onOpen?: () => void;
  onClose?: () => void;
  onError?: (event: Event | string) => void;
  onStatusChange?: (state: AlarmSocketState) => void;
};

type AlarmSocketClient = {
  close: () => void;
  getState: () => AlarmSocketState;
};

type GetAccessToken = () => string | null;

const HEARTBEAT_INTERVAL_MS = 25_000;
const PONG_TIMEOUT_MS = 10_000;
const RECONNECT_BASE_MS = 1_000;
const RECONNECT_MAX_MS = 30_000;
const AUTH_CLOSE_CODES = new Set([1008, 4401, 4403]);

/**
 * 根据 API 地址推导 WS 地址。
 *
 * 例：
 * - http://localhost:13001/api/v1 -> ws://localhost:13001/ws/alarms?token=...
 */
function buildAlarmSocketUrl(token: string) {
  const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:13001/api/v1';
  const parsed = new URL(apiBaseUrl);
  const protocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:';

  return `${protocol}//${parsed.host}/ws/alarms?token=${encodeURIComponent(token)}`;
}

function isWsDebugEnabled() {
  if (typeof window === 'undefined') {
    return false;
  }

  return new URLSearchParams(window.location.search).has('wsDebug') || localStorage.getItem('PIPE_WS_DEBUG') === '1';
}

function debugLog(...args: unknown[]) {
  if (!isWsDebugEnabled()) {
    return;
  }

  console.info('[alarm-ws]', ...args);
}

function getReconnectDelay(retryCount: number) {
  const delay = Math.min(RECONNECT_BASE_MS * 2 ** retryCount, RECONNECT_MAX_MS);
  const jitter = Math.floor(Math.random() * 500);
  return delay + jitter;
}

function createInitialState(): AlarmSocketState {
  return {
    status: 'idle',
    retryCount: 0,
    lastConnectedAt: null,
    lastMessageAt: null,
    lastError: null,
  };
}

/**
 * 创建告警 WS 客户端。
 *
 * 行为：
 * 1) 建立连接后发送 subscribe_alarm_stream
 * 2) 应用层 ping/pong 心跳
 * 3) 非手动关闭时指数退避重连
 * 4) 每次重连都从 getAccessToken() 读取最新 token
 * 5) eventId 去重后再把业务事件交给上层
 */
export function createAlarmSocketClient(getAccessToken: GetAccessToken, callbacks: AlarmSocketCallbacks): AlarmSocketClient {
  let manuallyClosed = false;
  let socket: WebSocket | null = null;
  let reconnectTimer: number | null = null;
  let heartbeatTimer: number | null = null;
  let pongTimeoutTimer: number | null = null;
  const deduper = new EventDeduper();
  const state = createInitialState();

  const emitState = (patch: Partial<AlarmSocketState>) => {
    Object.assign(state, patch);
    callbacks.onStatusChange?.({ ...state });
  };

  const clearReconnectTimer = () => {
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  };

  const clearHeartbeat = () => {
    if (heartbeatTimer !== null) {
      window.clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }

    if (pongTimeoutTimer !== null) {
      window.clearTimeout(pongTimeoutTimer);
      pongTimeoutTimer = null;
    }
  };

  const sendJson = (payload: unknown) => {
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      return false;
    }

    socket.send(JSON.stringify(payload));
    return true;
  };

  const sendPing = () => {
    const payload: WsClientMessage = {
      type: 'ping',
      timestamp: Date.now(),
    };

    if (!sendJson(payload)) {
      return;
    }

    debugLog('ping');

    if (pongTimeoutTimer !== null) {
      window.clearTimeout(pongTimeoutTimer);
    }

    pongTimeoutTimer = window.setTimeout(() => {
      pongTimeoutTimer = null;
      debugLog('pong timeout, closing socket');
      emitState({ status: 'error', lastError: 'Pong timeout' });
      socket?.close(4000, 'Pong timeout');
    }, PONG_TIMEOUT_MS);
  };

  const startHeartbeat = () => {
    clearHeartbeat();
    sendPing();
    heartbeatTimer = window.setInterval(sendPing, HEARTBEAT_INTERVAL_MS);
  };

  const scheduleReconnect = () => {
    if (manuallyClosed || reconnectTimer !== null) {
      return;
    }

    const token = getAccessToken();
    if (!token) {
      debugLog('reconnect skipped: no access token');
      emitState({ status: 'closed', lastError: 'Missing access token' });
      return;
    }

    const delay = getReconnectDelay(state.retryCount);
    const nextRetryCount = state.retryCount + 1;
    emitState({ status: 'reconnecting', retryCount: nextRetryCount });
    debugLog('reconnect scheduled', { delay, retryCount: nextRetryCount });

    reconnectTimer = window.setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, delay);
  };

  const handleClose = (event: CloseEvent, closedSocket: WebSocket) => {
    if (socket !== closedSocket) {
      return;
    }

    clearHeartbeat();
    callbacks.onClose?.();
    debugLog('close', { code: event.code, reason: event.reason, manuallyClosed });

    if (manuallyClosed) {
      emitState({ status: 'closed' });
      return;
    }

    if (AUTH_CLOSE_CODES.has(event.code)) {
      emitState({ status: 'error', lastError: `WebSocket unauthorized: ${event.code}` });
      return;
    }

    scheduleReconnect();
  };

  const connect = () => {
    if (manuallyClosed) {
      return;
    }

    const token = getAccessToken();
    if (!token) {
      emitState({ status: 'closed', lastError: 'Missing access token' });
      return;
    }

    clearReconnectTimer();
    clearHeartbeat();
    emitState({ status: state.retryCount > 0 ? 'reconnecting' : 'connecting', lastError: null });
    debugLog('connecting');

    const currentSocket = new WebSocket(buildAlarmSocketUrl(token));
    socket = currentSocket;

    currentSocket.addEventListener('open', () => {
      if (socket !== currentSocket) {
        return;
      }

      const now = Date.now();
      emitState({ status: 'connected', retryCount: 0, lastConnectedAt: now, lastMessageAt: now, lastError: null });
      debugLog('connected');
      callbacks.onOpen?.();
      sendJson({ type: 'subscribe', event: 'subscribe_alarm_stream', timestamp: now });
      startHeartbeat();
    });

    currentSocket.addEventListener('message', (event) => {
      if (socket !== currentSocket || typeof event.data !== 'string') {
        return;
      }

      const parsed = safeParseWsMessage(event.data);
      const message = normalizeWsMessage(parsed);

      if (!message) {
        debugLog('unknown message ignored', event.data);
        return;
      }

      emitState({ lastMessageAt: Date.now() });

      if (message.kind === 'pong') {
        if (pongTimeoutTimer !== null) {
          window.clearTimeout(pongTimeoutTimer);
          pongTimeoutTimer = null;
        }
        debugLog('pong');
        return;
      }

      if (message.kind === 'connected') {
        debugLog('connected message', message);
        return;
      }

      if (message.kind === 'error') {
        debugLog('server error', message);
        emitState({ status: 'error', lastError: message.message });
        return;
      }

      if (message.alarm.eventId && deduper.hasSeen(message.alarm.eventId)) {
        debugLog('duplicate event ignored', message.alarm.eventId);
        return;
      }

      debugLog('event received', message.alarm.type, message.alarm.eventId ?? '(no eventId)');
      callbacks.onAlarmEvent(message.alarm);
    });

    currentSocket.addEventListener('error', (event) => {
      if (socket !== currentSocket) {
        return;
      }

      debugLog('error', event);
      emitState({ status: 'error', lastError: 'WebSocket error' });
      callbacks.onError?.(event);
    });

    currentSocket.addEventListener('close', (event) => handleClose(event, currentSocket));
  };

  connect();

  return {
    close() {
      manuallyClosed = true;
      clearReconnectTimer();
      clearHeartbeat();
      deduper.clear();
      emitState({ status: 'closed' });
      socket?.close(1000, 'Client closed');
      socket = null;
    },
    getState() {
      return { ...state };
    },
  };
}
