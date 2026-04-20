# API Contract（MVP As-Is）

更新时间：2026-03-16

## 1. 通用约定

- Base URL：`/api/v1`
- Auth Header：`Authorization: Bearer <token>`
- Content-Type：`application/json`

统一成功响应：

```json
{
  "code": 0,
  "message": "ok",
  "data": {},
  "requestId": "req_xxx"
}
```

统一错误响应：

```json
{
  "code": 40101,
  "message": "Unauthorized",
  "data": null,
  "requestId": "req_xxx"
}
```

## 2. 持久化状态说明

- PostgreSQL：`auth users`、`pipelines`、`devices`、`alarms`、`alarm_events`、`inspections`

## 2.1 基线数据示例（prisma:seed 后）

文档中的示例 ID 基于当前基线数据：

- 管线：`p-101`、`p-102`、`p-103`
- 设备：`d-101`、`d-102`、`d-103`、`d-104`
- 告警：`a-2001`、`a-2002`、`a-2003`、`a-2004`
- 巡检：`in-201`、`in-202`

> 运行 `prisma:seed` 后会回到上述基线。

## 3. Auth

### POST `/auth/login`

Request:

```json
{
  "username": "admin",
  "password": "123456"
}
```

Response `data`:

```json
{
  "accessToken": "jwt",
  "user": {
    "id": "u_admin",
    "name": "Admin",
    "role": "admin"
  }
}
```

### GET `/auth/me`

Response `data`:

```json
{
  "id": "u_admin",
  "name": "Admin",
  "role": "admin"
}
```

### GET `/users`

权限：仅 `admin` 可调用。

Query：

- `role?`: `admin | inspector`

常用：告警指派时拉取巡检员列表：`/users?role=inspector`。

## 4. Scene - Pipelines

### GET `/pipelines`

Query:

- `type?`: string
- `keyword?`: string

Response `data`:

```json
[
  {
    "id": "p-101",
    "name": "West Gas Main",
    "type": "gas",
    "status": "warning",
    "diameter": 320,
    "material": "steel",
    "points": [[106.1087, 38.5022, -2.0], [106.1091, 38.50235, -2.1]]
  }
]
```

### GET `/pipelines/:id`

Response `data` (`PipelineDetail`):

```json
{
  "id": "p-101",
  "name": "West Gas Main",
  "type": "gas",
  "status": "warning",
  "diameter": 320,
  "material": "steel",
  "depth": 2.3,
  "length": 134.5,
  "points": [[106.1087, 38.5022, -2.0], [106.1091, 38.50235, -2.1]],
  "connectedDeviceIds": ["d-101", "d-104"],
  "latestAlarmId": "a-2001",
  "updatedAt": "2026-03-16T11:00:00Z"
}
```

### POST `/pipelines`

Request:

```json
{
  "name": "New Pipe",
  "type": "water",
  "diameter": 200,
  "material": "PE",
  "points": [[106.10935, 38.50254, -1.5], [106.1101, 38.50267, -1.8]]
}
```

权限：仅 `admin` 可调用。

前端入口有两种：

- 场景绘制新增（左键加点 / 右键结束，仅 admin）
- 右侧操作区表单新增（仅 admin）

## 5. Scene - Devices

### GET `/devices`

Response `data`:

```json
[
  {
    "id": "d-101",
    "name": "Valve Chamber A",
    "type": "valve",
    "status": "warning",
    "position": [106.1091, 38.50235, -1.3],
    "pipelineId": "p-101"
  }
]
```

### GET `/devices/:id`

Response `data` (`DeviceDetail`):

```json
{
  "id": "d-101",
  "name": "Valve Chamber A",
  "type": "valve",
  "status": "warning",
  "position": [106.1091, 38.50235, -1.3],
  "pipelineId": "p-101",
  "manufacturer": "ABC",
  "installDate": "2024-03-01",
  "latestInspection": {
    "id": "in-201",
    "riskScore": 68,
    "result": "need_follow_up",
    "createdAt": "2026-03-15T09:00:00Z"
  },
  "latestAlarmId": "a-2002",
  "updatedAt": "2026-03-16T11:00:00Z"
}
```

### POST `/devices`

Request:

```json
{
  "name": "Valve 05",
  "type": "valve",
  "status": "normal",
  "pipelineId": "p-101",
  "position": [106.10935, 38.50254, -1.2],
  "manufacturer": "ABC",
  "installDate": "2026-03-13"
}
```

权限：仅 `admin` 可调用。

前端入口：右侧操作区“新增设备”表单。

## 6. Alarms

### GET `/alarms`

Query:

- `level?`: `low | medium | high | critical`
- `status?`: `open | ack | closed`
- `assignmentStatus?`: `unassigned | assigned`
- `assigneeId?`: string（仅 `admin` 可用）

说明：非 `admin` 查询 `/alarms` 时，服务端会强制 `assigneeId = 当前用户`。

### PATCH `/alarms/:id/status`

权限：仅 `admin` 可调用。

Request:

```json
{
  "status": "ack",
  "comment": "checked"
}
```

状态流转约束：

- `open -> open|ack|closed`
- `ack -> ack|closed`
- `closed -> closed`

非法流转返回 `40901`。


### PATCH `/alarms/:id/assignee`

权限：仅 `admin` 可调用。

Request：

```json
{
  "assigneeId": "u_inspector",
  "comment": "priority high, please handle today"
}
```

说明：

- `assigneeId = null` 表示取消指派
- 仅可指派给 `inspector` 角色
- 已关闭告警不可再指派（返回 `40902`）
- 轨迹会新增 `assigned / reassigned / unassigned` 事件

### GET `/alarms/:id/events`

权限：`admin` 可查看全部；非 `admin` 仅可查看自己被指派的告警轨迹。

Response `data` (`AlarmEventItem[]`):

```json
[
  {
    "id": "ae-2005",
    "alarmId": "a-2002",
    "eventType": "status_changed",
    "fromStatus": "open",
    "toStatus": "ack",
    "comment": "inspector assigned",
    "operatorId": "u_admin",
    "createdAt": "2026-03-14T07:50:00.000Z"
  }
]
```

### POST `/alarms/mock`

说明：开发态模拟告警入口，仅 `admin` 可调用。

Request（可选字段）：

```json
{
  "level": "high",
  "targetType": "device",
  "targetId": "d-101",
  "content": "manual mock alarm"
}
```

Response `data`：返回创建后的 `AlarmItem`。

`AlarmItem` 新增字段：

- `assignmentStatus`: `unassigned | assigned`
- `assigneeId?` / `assigneeName?`
- `assignedById?` / `assignedByName?`
- `assignedAt?`

## 7. Inspections

### GET `/inspections`

Query:

- `targetId?`: string
- `inspectorId?`: string（仅 `admin` 可用）

Response `data` (`InspectionItem[]`):

```json
[
  {
    "id": "in-201",
    "targetType": "device",
    "targetId": "d-101",
    "riskScore": 68,
    "result": "need_follow_up",
    "content": "阀门振动偏高，建议 24 小时内复检并紧固支撑。",
    "inspectorId": "u_inspector",
    "inspectorName": "inspector",
    "sourceAlarmId": "a-2002",
    "createdAt": "2026-03-15T09:00:00Z",
    "updatedAt": "2026-03-15T09:00:00Z"
  }
]
```

### POST `/inspections`

权限：仅 `inspector` 可调用。

Request:

```json
{
  "targetType": "device",
  "targetId": "d-101",
  "riskScore": 68,
  "result": "need_follow_up",
  "content": "阀门振动偏高，建议 24 小时内复检并紧固支撑。",
  "sourceAlarmId": "a-2002"
}
```

说明：

- `inspectorId` 由服务端从 JWT 自动写入
- 非 `admin` 角色查询 `/inspections` 时，服务端会强制 `inspectorId = 当前用户`
- `sourceAlarmId` 传入时必须存在，且必须与 `targetType/targetId` 匹配
- 巡检页默认通过“待处理告警任务 -> 填入巡检表单”自动带入 `sourceAlarmId`，减少手动录入
- 巡检页任务卡使用 `GET /alarms?assignmentStatus=assigned` 获取已指派告警（inspector 仅看到自己的）

## 8. Dashboard

### GET `/dashboard/overview`

Query:

- `from?`: ISO datetime
- `to?`: ISO datetime

说明：

- 仅 `admin` 可访问
- 不传 `from/to` 默认最近 7 天

Response `data`:

```json
{
  "alarmTrend": [{"date": "2026-03-10", "count": 12}],
  "inspectionCompletion": {"done": 18, "total": 24},
  "riskLevelDistribution": [{"level": "high", "count": 7}],
  "alarmStatusDistribution": [{"status": "open", "count": 9}],
  "alarmTargetDistribution": [{"targetType": "pipeline", "count": 6}]
}
```

## 9. WebSocket（告警流）

- URL：`/ws/alarms?token=<jwt>`
- 鉴权：握手阶段校验 `token`，失败即断开
- 推送范围：`admin` 接收全量，`inspector` 仅接收与本人相关告警

连接流程：

- Client -> Server：`subscribe_alarm_stream`
- Server -> Client：`connected`、`subscribed`、`alarm_created`、`alarm_updated`

`alarm_created` / `alarm_updated` 的 `data` 结构等同 `AlarmItem`。

