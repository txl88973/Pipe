# 05 告警与 WebSocket

## 问题 1：为什么这里要用 WebSocket，而不是纯 HTTP 轮询？
### 回答
因为告警是典型的实时业务。纯 HTTP 轮询也能做，但如果轮询频率太低，实时性差；频率太高，又会造成很多无意义请求。WebSocket 更适合让服务端在告警变化时主动通知前端，减少“为了确认有没有变化而频繁拉接口”的开销。

但当前项目没有把 WebSocket 当成唯一数据源，而是把它定位成“变化通知通道”。

### 相关知识点
- 轮询和 WebSocket 的差别在于谁主动。
- 实时系统里，通知流和权威数据源不一定是同一个通道。

### 代码定位
- 前端 WS client：`apps/web/src/services/websocket/alarmSocket.ts:83`
- 后端 WS route：`apps/server/src/modules/alarms/stream.ts:94`

### 延伸提示
不要答成“因为 WebSocket 更高级”，要答成“因为告警是事件驱动业务”。

## 问题 2：为什么说 WebSocket 只负责通知，HTTP + DB 负责真数据？
### 回答
因为 WebSocket 更适合告诉前端“有变化了”，但不适合作为最终一致性的唯一来源。真实数据还是应该落数据库，前端通过 HTTP 查询拿标准结果。这样就算 WS 消息漏了一条、顺序乱了，前端也能通过 Query 失效重拉恢复一致性。

这也是为什么前端收到 WS 后，主要动作是 `invalidateQueries(['alarms'])`，而不是完全信任推送内容直接手动拼所有状态。

### 相关知识点
- 事件流适合做通知，不适合单独承担最终一致性。
- HTTP + DB 更适合作为权威数据源。
- 这种设计在实时业务系统里非常常见。

### 代码定位
- Query 失效：`apps/web/src/app/providers/AppProviders.tsx:39`
- WS 说明：`apps/server/src/modules/alarms/stream.ts:12`
- 告警 query：`apps/web/src/features/alarms/queries.ts:40`

### 延伸提示
这题是解释你为什么没有做“纯 push 驱动 UI”的关键点。

## 问题 3：前端和后端的 WebSocket 建连流程是什么？
### 回答
前端先根据 API 地址拼出 `/ws/alarms?token=<jwt>`，建立 WebSocket 连接。后端在握手阶段校验 token，校验通过后先发一个 `connected` 事件。前端连上后会主动发送 `subscribe_alarm_stream`，服务端把该连接标记为已订阅，并回 `subscribed`。之后告警创建或更新时，服务端才会给这条连接发 `alarm_created` 或 `alarm_updated`。

### 相关知识点
- “连接成功”和“订阅成功”不是一回事。
- 订阅模式比“连接即收全量推送”更清晰。
- token 放 query 是浏览器原生 WebSocket 场景下常见做法。

### 代码定位
- 构造 WS URL：`apps/web/src/services/websocket/alarmSocket.ts:23`
- 前端订阅消息：`apps/web/src/services/websocket/alarmSocket.ts:103`
- 后端握手与订阅：`apps/server/src/modules/alarms/stream.ts:103`
- 订阅确认：`apps/server/src/modules/alarms/stream.ts:153`

### 延伸提示
这题答清楚后，面试官通常会继续问权限过滤。

## 问题 4：为什么要按角色过滤 WebSocket 推送？
### 回答
因为 WebSocket 也是数据入口，不能因为是实时通道就绕开权限模型。当前规则是：admin 接收全量告警事件，inspector 只接收自己被指派的告警。这样 HTTP 和 WS 在数据权限上保持一致，避免 inspector 在实时流里收到不该看到的业务数据。

### 相关知识点
- 实时通道同样需要权限控制。
- 权限不能只做在页面，也不能只做在 HTTP。
- 通道一致性很重要：HTTP 怎么限，WS 也应怎么限。

### 代码定位
- `canReceiveAlarm`：`apps/server/src/modules/alarms/stream.ts:74`
- inspector 仅收本人相关：`apps/server/src/modules/alarms/stream.ts:83`

### 延伸提示
如果问“为什么旧 assignee 也能收到一次更新”，继续说 `alsoAllowUserIds`。

## 问题 5：告警状态为什么设计成 open / ack / closed 三态？
### 回答
因为两态不够表达业务。`open` 表示新告警，还没被确认；`ack` 表示管理员已经看到并确认该告警，但还没完成处理；`closed` 表示这条告警的处理流程已经结束。`ack` 的存在可以把“已知晓”和“已处理完成”分开。

如果只有 open/closed，就无法表达“已经有人接手，但还没彻底结束”这类中间态。

### 相关知识点
- 状态机要覆盖业务中实际存在的过程，不只是最终结果。
- `ack` 是处理中间态，不是装饰字段。

### 代码定位
- 状态枚举：`apps/server/src/modules/alarms/routes.ts:46`
- 状态迁移规则：`apps/server/src/modules/alarms/routes.ts:52`
- 前端中文映射：`apps/web/src/pages/alarms/AlarmsPage.tsx:33`

### 延伸提示
这是你项目里非常值得讲的业务建模点。

## 问题 6：告警指派流程是怎么实现的？
### 回答
管理员在告警页选中一条告警后，右侧指派区会加载 inspector 列表。保存指派时调用 `PATCH /alarms/:id/assignee`。后端会校验：字段是否合法、assignee 是否存在、角色是否是 inspector、告警是否存在、告警是否已关闭。校验通过后，更新告警当前 assignee，并写入一条 `AlarmEvent`，最后发布一条 `alarm_updated` 给 WS 客户端。

### 相关知识点
- 指派本质上是状态变化的一种，只是它影响的是 assignee 而不是 status。
- 这种操作很适合保留事件轨迹。

### 代码定位
- 前端保存指派：`apps/web/src/pages/alarms/AlarmsPage.tsx:145`
- 前端 mutation：`apps/web/src/features/alarms/queries.ts:97`
- 后端指派路由：`apps/server/src/modules/alarms/routes.ts:154`
- WS 发布更新：`apps/server/src/modules/alarms/routes.ts:223`

### 延伸提示
你可以继续补一句：取消指派也是同一个接口，`assigneeId = null`。

## 问题 7：为什么告警要拆成 Alarm 和 AlarmEvent 两张表？
### 回答
`Alarm` 存的是当前快照，比如当前状态、当前 assignee；`AlarmEvent` 存的是轨迹，比如什么时候创建、什么时候状态变化、什么时候被指派或取消指派。这样做是为了同时满足两类需求：列表查询要快，历史轨迹要完整。

如果只用一张表，不利于表达时间线；如果只用事件流，又不利于高频列表查询。

### 相关知识点
- 快照表和事件表分离是常见建模方式。
- 当前态和历史态适合分开存。

### 代码定位
- 轨迹查询：`apps/server/src/modules/alarms/routes.ts:102`
- 轨迹展示：`apps/web/src/pages/alarms/AlarmsPage.tsx:316`
- 事件标签映射：`apps/web/src/pages/alarms/AlarmsPage.tsx:48`
- 数据模型：`apps/server/prisma/schema.prisma`

### 延伸提示
这题很容易和“为什么不和巡检混表”一起问。

## 问题 8：WS 到来后前端具体做了什么联动？
### 回答
当前主要做两件事：第一，收到业务事件后让告警 query 失效并重拉最新列表；第二，如果是新告警创建事件，就把 `highlightedAlarmId`、`selectedEntity` 和 `detailDrawerOpen` 同步更新，让用户看到明确的高亮和详情联动。

所以 WS 在前端的作用不是替代 Query，而是驱动 Query 和 UI 变化。

### 相关知识点
- 实时事件适合驱动“刷新”和“高亮”。
- UI 联动通常只做关键反馈，不要把所有逻辑都堆在 WS 回调里。

### 代码定位
- WS 桥接器：`apps/web/src/app/providers/AppProviders.tsx:15`
- 新告警联动：`apps/web/src/app/providers/AppProviders.tsx:42`

### 延伸提示
如果被追问为什么不直接把推送数据写进缓存，可以答“当前优先选择稳妥一致性”。

## 问题 9：如果 WebSocket 断开了怎么办？
### 回答
前端 socket client 做了 2 秒自动重连；另外巡检页对已指派告警任务列表还做了 5 秒轮询兜底，即使 WS 暂时不可用，用户也不会长期感知不到任务变化。这个设计体现了“实时能力最好有降级路径”。

### 相关知识点
- 实时系统不应该假设长连接永远稳定。
- 重连和轮询兜底是很常见的双保险方案。

### 代码定位
- 2 秒重连：`apps/web/src/services/websocket/alarmSocket.ts:125`
- 巡检页轮询：`apps/web/src/pages/inspections/InspectionsPage.tsx:95`

### 延伸提示
可以说：当前没有做更复杂的退避和心跳，但基础可用性方案已经有了。

## 问题 10：为什么要有 `/alarms/mock` 这个接口？
### 回答
因为当前项目没有真实设备接入，实时告警流需要一个演示和联调用的入口。`/alarms/mock` 可以快速生成一条合法告警，既能验证告警页的筛选和状态流转，也能验证 WebSocket、场景联动和巡检闭环是否正常工作。

这是一个典型的“开发期/演示期辅助接口”。

### 相关知识点
- 没有真实外部数据源时，mock 入口是非常务实的做法。
- 面试时可以说明这是为了联调与演示，不是最终生产方案。

### 代码定位
- mock 路由：`apps/server/src/modules/alarms/routes.ts:236`
- 前端 mock mutation：`apps/web/src/features/alarms/queries.ts:117`

### 延伸提示
你可以顺带说明：这个接口让你把实时链路完整跑通。