# WebSocket 实时告警可靠性优化

## 背景

PipeOps Workbench 的实时告警链路原来已经具备 WebSocket 通知能力：前端登录后建立 `/ws/alarms?token=...` 长连接，后端在告警创建或更新时广播消息，前端收到消息后触发 TanStack Query 失效重拉。

本次 P1 优化不重写实时系统，只补强可靠性：心跳检测、断线重连、消息去重，并继续保持“WebSocket 只做通知，HTTP 查询提供权威数据”的设计。

## 原有问题

- 连接建立后没有应用层心跳，无法及时发现半开连接；
- 断线后固定 2 秒重连，缺少指数退避和最大间隔控制；
- 重连时使用创建客户端时传入的旧 token，不保证使用最新 accessToken；
- 服务端告警推送没有 eventId，前端无法识别重复消息；
- 重复消息可能导致重复 `invalidateQueries` 和重复 UI 联动；
- debug 日志能力弱，排查连接状态不够直接。

## 方案总览

- 服务端支持 `{ type: 'ping' } -> { type: 'pong' }`；
- 服务端广播告警事件时生成通知级 `eventId`；
- 前端 WebSocket 客户端维护连接状态、错误、重试次数、最近消息时间；
- 前端 open 后启动应用层 heartbeat；
- pong 超时主动关闭 socket，并进入重连；
- 重连使用指数退避，最大 30 秒；
- 每次重连通过 `getAccessToken()` 读取最新 token；
- 前端用 TTL/LRU 去重器按 eventId 去重；
- 收到有效告警事件后只做精准 Query invalidate，不直接用 WS payload 覆盖完整列表。

## 消息协议

客户端心跳消息：

```ts
type WsClientMessage = {
  type: 'ping';
  timestamp: number;
};
```

服务端消息：

```ts
type WsServerMessage =
  | {
      type: 'connected';
      event: 'connected';
      timestamp: number;
      connectionId: string;
    }
  | {
      type: 'pong';
      event: 'pong';
      timestamp: number;
    }
  | {
      type: 'alarm.created' | 'alarm.updated' | 'alarm.closed';
      event: 'alarm_created' | 'alarm_updated';
      eventId: string;
      alarmId: string;
      timestamp: number;
      data: AlarmItem;
      payload: AlarmItem;
    };
```

兼容策略：

- 新字段优先使用 `type`；
- 旧字段 `event`、`data` 继续保留；
- 前端 `normalizeWsMessage` 同时兼容 `alarm.created` 和 `alarm_created`；
- 未知消息不会抛异常，只在 `wsDebug=1` 或 `PIPE_WS_DEBUG=1` 时输出 debug 日志。

## 心跳机制

前端常量：

```ts
const HEARTBEAT_INTERVAL_MS = 25_000;
const PONG_TIMEOUT_MS = 10_000;
```

逻辑：

- WebSocket `open` 后立即发送一次 ping，并启动 25 秒 interval；
- 每次 ping 后只保留一个 pong timeout；
- 10 秒内收到 pong，则清理 timeout 并更新 `lastMessageAt`；
- 10 秒内未收到 pong，认为连接不可用，主动 close 当前 socket；
- close 后如果不是手动关闭且不是鉴权失败，则进入重连；
- 关闭连接时清理 heartbeat interval、pong timeout、reconnect timer。

## 重连机制

前端常量：

```ts
const RECONNECT_BASE_MS = 1_000;
const RECONNECT_MAX_MS = 30_000;
```

延迟计算：

```ts
const delay = Math.min(RECONNECT_BASE_MS * 2 ** retryCount, RECONNECT_MAX_MS);
const jitter = Math.floor(Math.random() * 500);
const reconnectDelay = delay + jitter;
```

重连规则：

- 非手动关闭才重连；
- logout 或组件 unmount 会调用 `close()`，不会重连；
- `4401`、`4403`、`1008` 这类鉴权失败 close code 不重连；
- 如果 `getAccessToken()` 返回空，停止重连；
- 每次重连都读取最新 accessToken，不复用旧 token；
- 重连成功后 `retryCount` 归零；
- 已有 reconnect timer 时不会重复创建新的 timer。

## eventId 去重

新增文件：`apps/web/src/services/websocket/eventDeduper.ts`

策略：

- 按 `eventId` 去重；
- 默认保留 5 分钟内的 eventId；
- 最多保存最近 200 个 eventId；
- 超过 TTL 或超过上限会清理旧项；
- 重复 eventId 直接忽略，不触发业务回调。

核心行为：

```ts
if (message.alarm.eventId && deduper.hasSeen(message.alarm.eventId)) {
  debugLog('duplicate event ignored', message.alarm.eventId);
  return;
}
```

## 与 TanStack Query 的关系

WebSocket 仍然只是“通知层”，不直接维护完整告警列表。收到非重复告警事件后，前端执行精准失效：

```ts
queryClient.invalidateQueries({ queryKey: ['alarms'] });
queryClient.invalidateQueries({ queryKey: ['dashboard'] });
queryClient.invalidateQueries({ queryKey: alarmQueryKeys.events(alarmId) });
```

这样做的原因：

- WebSocket payload 可能丢失、重复或过期；
- HTTP 接口和数据库仍然是权威数据源；
- 只失效相关 query，避免全局 cache 大范围刷新。

## 手动验证

本次验证使用本地 `PORT=13002` 后端和 `VITE_API_BASE_URL=http://localhost:13002/api/v1` 前端开发服务完成。

已验证：

- `pnpm --filter @pipeops/web build` 通过；
- `pnpm --filter @pipeops/server build` 通过；
- 直连 `/ws/alarms` 后收到 `type: connected` 和 `connectionId`；
- 发送 `{ type: 'ping' }` 后收到 `{ type: 'pong' }`；
- 调用 `/api/v1/alarms/mock` 后收到 `alarm.created`，且包含 `eventId`、`alarmId`、`data`、`payload`；
- `/workspace` 不输出 `[alarm-ws]` debug 日志；
- `/workspace?wsDebug=1` 输出 connecting、connected、ping、pong；
- 模拟告警后前端收到 `event received`，并触发告警相关 query 重拉；
- `EventDeduper` 验证同一个 `eventId` 第一次返回 false，第二次返回 true；
- 停止后端后前端进入 reconnect scheduled；
- 后端恢复后前端自动连接成功；
- 点击退出登录后没有出现 reconnect scheduled；
- React StrictMode 下连接会经历 mount/cleanup，但组件清理会关闭旧 socket，不保留手动关闭后的重连。

## 当前边界

- 这不是消息可靠投递系统；
- 没有 ACK / 重发机制；
- 没有服务端持久化事件日志；
- `eventId` 是通知级 ID，不写数据库；
- 页面离线期间错过的消息，依赖重新进入页面后的 HTTP 查询补齐；
- 多实例部署下仍需要外部消息总线同步广播，本次只处理单实例进程内 WebSocket；
- 心跳只能检测应用层连接可用性，不能保证业务消息永不丢失。
