import type { AlarmItem } from '../../features/alarms/types';

export type WsServerMessage =
  | {
      type: 'connected';
      timestamp: number;
      connectionId?: string;
    }
  | {
      type: 'pong';
      timestamp: number;
    }
  | {
      type: 'alarm.created' | 'alarm.updated' | 'alarm.closed' | 'alarm.deleted';
      eventId: string;
      alarmId: string;
      timestamp: number;
      payload?: unknown;
      data?: unknown;
      event?: string;
    }
  | {
      type: 'error';
      message: string;
      code?: string;
      timestamp?: number;
    };

export type WsClientMessage = {
  type: 'ping';
  timestamp: number;
};

export type NormalizedAlarmEventName = 'alarm_created' | 'alarm_updated' | 'alarm_closed' | 'alarm_deleted';

export type NormalizedAlarmEvent = {
  type: 'alarm.created' | 'alarm.updated' | 'alarm.closed' | 'alarm.deleted';
  event: NormalizedAlarmEventName;
  eventId?: string;
  alarmId: string;
  timestamp?: number;
  data: AlarmItem;
};

export type NormalizedWsMessage =
  | {
      kind: 'connected';
      timestamp?: number;
      connectionId?: string;
    }
  | {
      kind: 'pong';
      timestamp?: number;
    }
  | {
      kind: 'alarm';
      alarm: NormalizedAlarmEvent;
    }
  | {
      kind: 'error';
      message: string;
      code?: string;
      timestamp?: number;
    };

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object';
}

function isAlarmItem(value: unknown): value is AlarmItem {
  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value.id === 'string' &&
    typeof value.level === 'string' &&
    typeof value.status === 'string' &&
    typeof value.targetType === 'string' &&
    typeof value.targetId === 'string' &&
    typeof value.content === 'string' &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string'
  );
}

function normalizeAlarmType(value: unknown): NormalizedAlarmEvent['type'] | null {
  switch (value) {
    case 'alarm.created':
    case 'alarm_created':
      return 'alarm.created';
    case 'alarm.updated':
    case 'alarm_updated':
      return 'alarm.updated';
    case 'alarm.closed':
    case 'alarm_closed':
      return 'alarm.closed';
    case 'alarm.deleted':
    case 'alarm_deleted':
      return 'alarm.deleted';
    default:
      return null;
  }
}

function toLegacyEvent(type: NormalizedAlarmEvent['type']): NormalizedAlarmEventName {
  switch (type) {
    case 'alarm.created':
      return 'alarm_created';
    case 'alarm.closed':
      return 'alarm_closed';
    case 'alarm.deleted':
      return 'alarm_deleted';
    case 'alarm.updated':
      return 'alarm_updated';
  }
}

export function safeParseWsMessage(raw: string): unknown | null {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function normalizeWsMessage(raw: unknown): NormalizedWsMessage | null {
  if (!isRecord(raw)) {
    return null;
  }

  const type = typeof raw.type === 'string' ? raw.type : undefined;
  const event = typeof raw.event === 'string' ? raw.event : undefined;
  const timestamp = typeof raw.timestamp === 'number' ? raw.timestamp : undefined;

  if (type === 'connected' || event === 'connected' || event === 'subscribed') {
    return {
      kind: 'connected',
      timestamp,
      connectionId: typeof raw.connectionId === 'string' ? raw.connectionId : undefined,
    };
  }

  if (type === 'pong' || event === 'pong') {
    return {
      kind: 'pong',
      timestamp,
    };
  }

  if (type === 'error' || event === 'error') {
    return {
      kind: 'error',
      message: typeof raw.message === 'string' ? raw.message : 'WebSocket error',
      code: typeof raw.code === 'string' ? raw.code : undefined,
      timestamp,
    };
  }

  const alarmType = normalizeAlarmType(type ?? event);
  if (!alarmType) {
    return null;
  }

  const payload = raw.payload ?? raw.data;
  if (!isAlarmItem(payload)) {
    return null;
  }

  const alarmId = typeof raw.alarmId === 'string' ? raw.alarmId : payload.id;

  return {
    kind: 'alarm',
    alarm: {
      type: alarmType,
      event: toLegacyEvent(alarmType),
      eventId: typeof raw.eventId === 'string' ? raw.eventId : undefined,
      alarmId,
      timestamp,
      data: payload,
    },
  };
}
