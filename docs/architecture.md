# PipeOps Workbench - One Page Architecture（As-Is）

更新时间：2026-03-16

配套阅读：`docs/onboarding.md`（建议先读）

## 1. 目标范围

主链路：

`登录 -> 工作台 -> 3D 查看与联动 -> 告警流 -> 巡检闭环 -> 看板`

MVP 重点能力：

- 3D 场景展示与交互
- 告警实时联动（WebSocket）
- 告警指派到巡检员（assignment）
- 巡检提交与查询（inspector 提交，admin 只读）
- 指派任务联动（告警指派后在巡检页任务卡可见）
- 角色权限控制
- 管线/设备新增

## 2. 系统上下文

```text
Browser (React)
  -> HTTP API (/api/v1, Fastify)
  -> WebSocket (/ws/alarms, Fastify)

Fastify
  -> PostgreSQL (Prisma)
```

说明：

- `auth/pipelines/devices/alarms/inspections` 已接入 PostgreSQL。
- 写接口在服务端做 RBAC 兜底：`admin` 才可新增管线/设备、更新告警状态。

## 3. 前端分层

- App：`router`、`guards`、`AppShell`、`providers`、`uiStore`
- Features：`auth`、`scene`、`alarms`、`inspections`、`dashboard`
- Services：`api client`、`websocket client`
- Pages：`login/workspace/alarms/inspections/dashboard`

## 4. 状态边界（已执行）

- TanStack Query：
  - `pipelines/devices/alarms/inspections/dashboard`
  - 巡检页已指派告警任务每 5 秒兜底轮询（避免 WS 断线时无感知）
  - 缓存、失效、重拉
- Zustand（`uiStore`）：
  - `selectedEntity`
  - `hoveredEntity`
  - `highlightedAlarmId`
  - `layerVisibility`
  - `detailDrawerOpen`
- Antd Form：
  - 登录表单、设备/管线新增表单、巡检表单
- URL Params：
  - 巡检页预填（`targetType/targetId/sourceAlarmId`）

约束：不使用全量 `alarmStore` 保存服务端告警列表。

## 5. 请求与鉴权

- HTTP：`apps/web/src/services/api/client.ts`
  - `baseURL`
  - token 注入（`Authorization: Bearer <token>`）
  - 响应统一解包（兼容 envelope）
  - 401 自动清理登录态并跳转 `/login`
- WebSocket：`/ws/alarms?token=<jwt>`
  - 握手时验 token
  - 客户端发送 `subscribe_alarm_stream` 后开始推送
  - 推送按角色过滤：admin 收全量，inspector 仅收与本人相关的告警

## 6. 3D 场景架构（当前实现）

- `SceneCanvas`：Canvas 壳、灯光、相机控制器、绘制平面
- `BuildingLayer`：建筑体与地面贴图
- `PipelineLayer`：流动材质管线、hover/click
- `DeviceLayer`：设备点位、hover/click
- `AlarmPulseLayer`：开放告警脉冲动画
- `SelectedEntityPanel`：右侧详情
- `SceneToolbar`：图层开关、视角切换、搜索、绘制入口

关键交互：

- hover 高亮
- 点击选中 + 详情联动
- 相机平滑聚焦
- 搜索对象后定位
- 管线绘制新增（左键加点/右键结束，仅 admin）

## 7. 后端模块（当前实现）

- `auth`：登录、获取当前用户（PostgreSQL + bcrypt）
- `pipelines`：列表、详情、新增（PostgreSQL）
- `devices`：列表、详情、新增（PostgreSQL）
- `alarms`：列表、状态流转（含状态机校验）、指派/改派/取消指派、事件轨迹、模拟告警（PostgreSQL + WS 推送）
  - 非 admin 拉取告警时，后端仅返回 `assigneeId=当前用户` 的数据
- `inspections`：列表、新增（PostgreSQL），并校验 `sourceAlarmId` 与目标一致性（新增仅 inspector）
  - 前端策略：admin 只读查看；inspector 可从“待处理告警任务”一键带入表单
- `users`：admin 获取巡检员列表（用于告警指派）
- `dashboard`：汇总统计（告警与巡检均来自数据库）

## 8. 数据模型（Prisma）

- `User`
- `Pipeline`
- `Device`
- `Inspection`
- `Alarm`
- `AlarmEvent`

说明：

- `User` 表已接入登录鉴权。
- `Alarm` 与 `AlarmEvent` 已落库并用于告警流转。

## 9. 当前已知技术债

- `vendor-three-core` 与 `vendor-antd` 体积较大。
- 3D 与 UI 缺少针对生产环境的深度性能策略（实例化、事件节流、预压缩等）。
- 鉴权仍是简化方案（无 refresh token、无多端会话治理）。
- 告警分派当前是简化版（未做接单/转单/超时 SLA 等流程）。

