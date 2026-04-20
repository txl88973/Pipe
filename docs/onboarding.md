# Onboarding：从文档到代码的接管路径

更新时间：2026-03-16

本文档目标：你不看代码也能先理解系统，再带着问题看代码。

---

## 1. 先建立整体心智模型

这是一个“业务工作台”，不是单页 3D Demo。

核心链路：

`告警产生 -> admin 指派 -> inspector 巡检 -> 巡检记录沉淀 -> 看板统计`

角色只有两个：

- `admin`：全量查看、告警状态处理、告警指派、设备/管线新增、看板
- `inspector`：仅看自己被指派的告警，提交巡检，查看巡检记录

---

## 2. 30 分钟阅读顺序（推荐）

1. 读 `docs/architecture.md`
   - 目标：知道系统分层、状态边界、数据流。
2. 读 `docs/api-contract.md`
   - 目标：知道每个页面调用什么接口、字段怎么传。
3. 读 `docs/project-reading.md`
   - 目标：知道每个目录/文件干什么。
4. 打开代码只看 8 个关键文件（下面第 6 节）
   - 目标：把“概念”映射到“具体实现”。

---

## 3. 业务对象与数据表（最简理解）

- `User`：账号与角色
- `Pipeline`：管线主数据
- `Device`：设备主数据，归属管线
- `Alarm`：告警当前状态（含指派信息）
- `AlarmEvent`：告警操作轨迹
- `Inspection`：巡检结果记录

关系（只记关键）：

- `Pipeline 1:N Device`
- `Alarm 1:N AlarmEvent`
- `User 1:N Inspection`
- `Alarm.assigneeId -> User.id`（被指派巡检员）

---

## 4. 页面与能力映射

### 4.1 工作台 `/workspace`

- 中间：3D 场景（建筑/管线/设备/告警脉冲）
- 右侧：对象详情 + admin 操作区（新增管线、设备、模拟告警）
- 顶部工具：图层开关、搜索定位、视角切换、绘制新增管线（仅 admin）

### 4.2 告警中心 `/alarms`（admin）

- 告警列表筛选
- `ACK/关闭` 状态更新（状态机约束）
- 指派/改派/取消指派 inspector
- 查看告警轨迹（`AlarmEvent`）

### 4.3 巡检 `/inspections`

- inspector：
  - 看“待处理告警任务”
  - 点击“填入巡检表单”自动带入 `sourceAlarmId`
  - 提交巡检记录
- admin：
  - 只读看巡检记录（不显示提交表单）

### 4.4 看板 `/dashboard`（admin）

- 告警趋势、状态分布、风险分布、完成率

---

## 5. 关键数据流（按时序）

### 5.1 登录流

`LoginPage -> POST /auth/login -> authStore -> 路由守卫放行`

关键文件：

- `apps/web/src/pages/login/LoginPage.tsx`
- `apps/web/src/features/auth/api.ts`
- `apps/web/src/features/auth/store.ts`
- `apps/web/src/app/router/guards.tsx`

### 5.2 告警指派流

`AlarmsPage -> PATCH /alarms/:id/assignee -> Alarm 更新 + AlarmEvent 记录 -> WS 推送`

关键文件：

- `apps/web/src/pages/alarms/AlarmsPage.tsx`
- `apps/server/src/modules/alarms/routes.ts`
- `apps/server/src/modules/alarms/data.ts`
- `apps/server/src/modules/alarms/stream.ts`

### 5.3 巡检提交流

`InspectionsPage 任务卡带入 -> POST /inspections -> Inspection 落库 -> 列表刷新`

关键文件：

- `apps/web/src/pages/inspections/InspectionsPage.tsx`
- `apps/server/src/modules/inspections/routes.ts`
- `apps/server/src/modules/inspections/data.ts`

### 5.4 告警实时流（WS）

`server publishAlarmEvent -> client AlarmStreamBridge -> invalidateQueries(['alarms'])`

权限规则：

- admin 收全量
- inspector 仅收与自己相关告警

关键文件：

- `apps/server/src/modules/alarms/stream.ts`
- `apps/web/src/app/providers/AppProviders.tsx`
- `apps/web/src/services/websocket/alarmSocket.ts`

---

## 6. 先读这 8 个关键代码文件

1. `apps/web/src/app/router/index.tsx`
2. `apps/web/src/app/layout/AppShell.tsx`
3. `apps/web/src/features/scene/components/SceneCanvas.tsx`
4. `apps/web/src/pages/alarms/AlarmsPage.tsx`
5. `apps/web/src/pages/inspections/InspectionsPage.tsx`
6. `apps/server/src/app.ts`
7. `apps/server/src/modules/alarms/routes.ts`
8. `apps/server/src/modules/inspections/routes.ts`

看这 8 个文件后，再去看 `data.ts` 和 `queries.ts` 补细节。

---

## 7. 权限矩阵（前后端一致性）

| 能力 | admin | inspector |
|---|---|---|
| 登录/查看工作台 | 是 | 是 |
| 新增管线/设备 | 是 | 否 |
| 告警状态更新 | 是 | 否 |
| 告警指派 | 是 | 否 |
| 查看告警列表 | 全量 | 仅本人被指派 |
| 巡检提交 | 否 | 是 |
| 查看巡检记录 | 是（只读） | 是（本人） |
| 看板 | 是 | 否 |

---

## 8. 本地排错清单

### 8.1 页面空白或一直 loading

- 先看 `http://localhost:13001/health` 是否正常
- 再看浏览器 network 是否 401（token 失效）

### 8.2 告警按钮报权限错

- 确认是否 admin 账号
- 相关接口是 `PATCH /alarms/:id/status`、`PATCH /alarms/:id/assignee`

### 8.3 inspector 看不到任务卡数据

- 先确认是否被指派（admin 在告警页保存指派）
- 再查接口：`GET /alarms?assignmentStatus=assigned`

### 8.4 数据混乱

- 直接执行基线重置：

```bash
DATABASE_URL='postgresql://pipeops:pipeops@localhost:55433/pipeops?schema=public' \
  pnpm --filter @pipeops/server run prisma:seed
```

> 该命令会清空业务数据并重建基线。

---

## 9. 你现在最应该先理解的 3 点

1. Query 状态和 UI 状态是分开的（Query vs Zustand）
2. 告警是“任务源”，巡检是“执行结果”，两者不是同一张表
3. WS 只是更新触发器，真正数据源仍是 HTTP + 数据库

