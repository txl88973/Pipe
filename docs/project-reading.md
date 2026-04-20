# PipeOps Workbench 项目阅读文档（当前版）

更新时间：2026-03-16

本文档用于“快速接管项目”：

- 先理解系统整体
- 再按目录和文件逐项阅读
- 最后确认哪些是有效代码、哪些是生成物、哪些是待重构项

---

## 1. 系统快照

- 项目形态：`pnpm workspace` 双应用（`apps/web` + `apps/server`）
- 前端：React + Ant Design + R3F
- 后端：Fastify + Prisma + PostgreSQL + WebSocket
- 当前演示主链路：
  - 登录
  - 进入工作台
  - 3D 查看与对象联动
  - 告警处理与实时推送
  - 巡检提交与查询
  - 看板展示

---

## 2. 目录树（精简）

```text
.
├── apps
│   ├── server
│   │   ├── prisma
│   │   ├── src
│   │   │   ├── common
│   │   │   ├── lib
│   │   │   ├── modules
│   │   │   └── types
│   │   ├── Dockerfile
│   │   ├── package.json
│   │   └── tsconfig.json
│   └── web
│       ├── public/legacy
│       ├── src
│       │   ├── app
│       │   ├── features
│       │   ├── pages
│       │   └── services
│       ├── Dockerfile
│       ├── vite.config.ts
│       └── package.json
├── docs
├── docker-compose.yml
├── package.json
└── pnpm-workspace.yaml
```

---

## 3. 根目录文件解释

| 路径 | 作用 | 备注 |
|---|---|---|
| `.nvmrc` | Node 版本锁定（22） | 开发机先 `nvm use` |
| `package.json` | workspace 根脚本与 engines | `dev:web` / `dev:server` / `build` |
| `pnpm-workspace.yaml` | 声明 workspace 包路径 | 当前是 `apps/*` |
| `pnpm-lock.yaml` | 依赖锁文件 | 自动维护 |
| `.env.example` | Docker 默认环境变量模板 | 推荐复制为 `.env` |
| `.env` | 本地实际环境变量 | 不提交仓库 |
| `docker-compose.yml` | 一键启动 `db/api/swagger/web` | 端口由 `.env` 控制 |
| `.dockerignore` | Docker 构建忽略项 | 减少镜像上下文 |
| `.gitignore` | Git 忽略规则 | 忽略 dist/node_modules 等 |
| `README.md` | 项目入口文档 | 已同步当前状态 |

---

## 4. docs 目录文件解释

| 路径 | 作用 |
|---|---|
| `docs/onboarding.md` | 从文档到代码的接管路径（建议先读） |
| `docs/architecture.md` | 一页架构说明（当前实现） |
| `docs/api-contract.md` | HTTP + WebSocket 契约 |
| `docs/openapi.yaml` | Swagger 契约源文件 |
| `docs/task-d1-d3.md` | D1-D3 阶段任务记录 |
| `docs/task-d4.md` | D4-D8 阶段交付与优化记录 |
| `docs/project-reading.md` | 本文档（项目阅读手册） |
| `docs/optimization-report.md` | 优化问题、思路、效果与待办 |

---

## 5. 后端（`apps/server`）目录与文件解释

### 5.1 顶层文件

| 路径 | 作用 |
|---|---|
| `apps/server/package.json` | Fastify 服务脚本、Prisma 脚本 |
| `apps/server/tsconfig.json` | TS 编译配置（NodeNext） |
| `apps/server/Dockerfile` | API 容器镜像构建与启动命令 |
| `apps/server/.env.example` | server 侧环境变量示例 |

### 5.2 Prisma 层

| 路径 | 作用 |
|---|---|
| `apps/server/prisma/schema.prisma` | 数据模型定义（User/Pipeline/Device/Alarm/AlarmEvent/Inspection） |
| `apps/server/prisma/seed.ts` | 种子数据重置脚本（先清库再写入基线数据） |
| `apps/server/prisma/migrations/20260313193000_init_pipeline_device/migration.sql` | 初始迁移（User/Pipeline/Device） |
| `apps/server/prisma/migrations/20260314170000_add_inspection/migration.sql` | 巡检表迁移 |
| `apps/server/prisma/migrations/migration_lock.toml` | Prisma 迁移锁 |

### 5.3 服务入口与基础设施

| 路径 | 作用 |
|---|---|
| `apps/server/src/main.ts` | 进程入口，监听 HOST/PORT |
| `apps/server/src/app.ts` | Fastify 实例组装、注册模块与中间件 |
| `apps/server/src/lib/prisma.ts` | PrismaClient 单例与开发态复用 |
| `apps/server/src/common/response.ts` | 统一响应封装（`ok` / `fail`） |
| `apps/server/src/common/auth.ts` | JWT 鉴权前置处理（`ensureAuth`） |
| `apps/server/src/types/fastify-jwt.d.ts` | Fastify JWT 类型扩展 |

### 5.4 业务模块：auth

| 路径 | 作用 |
|---|---|
| `apps/server/src/modules/auth/types.ts` | Role/JWT/PublicUser 类型 |
| `apps/server/src/modules/auth/data.ts` | 基于 User 表的账号校验与 DTO 转换（bcrypt） |
| `apps/server/src/modules/auth/routes.ts` | `/auth/login`、`/auth/me`、`/users`（admin） |

说明：当前登录已切到数据库账号，并使用 bcrypt 进行密码校验。

### 5.5 业务模块：pipelines

| 路径 | 作用 |
|---|---|
| `apps/server/src/modules/pipelines/data.ts` | 管线列表/详情/新增（Prisma 持久化） |
| `apps/server/src/modules/pipelines/routes.ts` | `/pipelines`、`/pipelines/:id`、`POST /pipelines`（仅 admin） |

### 5.6 业务模块：devices

| 路径 | 作用 |
|---|---|
| `apps/server/src/modules/devices/data.ts` | 设备列表/详情/新增（Prisma 持久化） |
| `apps/server/src/modules/devices/routes.ts` | `/devices`、`/devices/:id`、`POST /devices`（仅 admin） |

### 5.7 业务模块：alarms

| 路径 | 作用 |
|---|---|
| `apps/server/src/modules/alarms/data.ts` | 告警持久化数据访问（Alarm/AlarmEvent） |
| `apps/server/src/modules/alarms/routes.ts` | 告警列表、状态流转（状态机 + admin）、巡检员指派、事件查询、mock 告警 |
| `apps/server/src/modules/alarms/stream.ts` | `/ws/alarms` 与按角色过滤的发布订阅推送 |

说明：告警已落库，服务重启不会丢失。

### 5.8 业务模块：inspections

| 路径 | 作用 |
|---|---|
| `apps/server/src/modules/inspections/data.ts` | 巡检列表/新增（Prisma 持久化） |
| `apps/server/src/modules/inspections/routes.ts` | `/inspections` 查询与新增（新增仅 inspector；查询时 inspector 强制仅本人；`sourceAlarmId` 校验） |

### 5.9 业务模块：dashboard

| 路径 | 作用 |
|---|---|
| `apps/server/src/modules/dashboard/routes.ts` | `/dashboard/overview` 聚合统计 |

说明：聚合来源是“数据库告警 + 数据库巡检”。

---

## 6. 前端（`apps/web`）目录与文件解释

### 6.1 顶层文件

| 路径 | 作用 |
|---|---|
| `apps/web/package.json` | 前端依赖与脚本 |
| `apps/web/vite.config.ts` | Vite 配置与 manualChunks 分包策略 |
| `apps/web/tsconfig.json` | Web 端 TS 配置 |
| `apps/web/tsconfig.node.json` | Vite Node 环境 TS 配置 |
| `apps/web/index.html` | Vite HTML 入口 |
| `apps/web/Dockerfile` | 前端镜像构建（Node build + Nginx serve） |
| `apps/web/nginx.conf` | SPA 回退到 `index.html` |

### 6.2 静态资源（legacy）

| 路径 | 作用 |
|---|---|
| `apps/web/public/legacy/json/building.json` | 建筑几何数据 |
| `apps/web/public/legacy/texture/school.png` | 地面贴图 |
| `apps/web/public/legacy/texture/liu2.jpg` | 纹理资源（保留） |
| `apps/web/public/legacy/texture/liu3.jpg` | 管线流动材质贴图 |
| `apps/web/public/legacy/texture/red-risk.png` | 告警脉冲贴图 |

### 6.3 应用入口与全局层

| 路径 | 作用 |
|---|---|
| `apps/web/src/main.tsx` | React 根渲染入口 |
| `apps/web/src/app/App.tsx` | `AppProviders + AppRouter` 组装 |
| `apps/web/src/app/providers/AppProviders.tsx` | QueryClient、告警 WS 桥接 |
| `apps/web/src/app/router/index.tsx` | 路由定义、懒加载、loading fallback |
| `apps/web/src/app/router/guards.tsx` | `RequireAuth` / `RequireRole` / `GuestOnly` |
| `apps/web/src/app/layout/AppShell.tsx` | 工作台骨架、右侧操作区、新增弹窗 |
| `apps/web/src/app/store/uiStore.ts` | 场景 UI 状态（选中/hover/图层等） |

### 6.4 服务层

| 路径 | 作用 |
|---|---|
| `apps/web/src/services/api/client.ts` | axios 统一请求封装 + 401 处理 |
| `apps/web/src/services/websocket/alarmSocket.ts` | 告警 WS 客户端、重连、事件解析 |

### 6.5 features：auth

| 路径 | 作用 |
|---|---|
| `apps/web/src/features/auth/types.ts` | 认证类型定义 |
| `apps/web/src/features/auth/authStorage.ts` | localStorage 存储读写 |
| `apps/web/src/features/auth/store.ts` | Zustand 认证状态 |
| `apps/web/src/features/auth/api.ts` | 登录与 me 接口封装 |
| `apps/web/src/features/auth/index.ts` | 模块导出聚合 |

### 6.6 features：scene

| 路径 | 作用 |
|---|---|
| `apps/web/src/features/scene/types.ts` | 管线/设备 DTO 类型 |
| `apps/web/src/features/scene/queries.ts` | 场景相关 query/mutation |
| `apps/web/src/features/scene/index.ts` | scene 模块导出聚合 |
| `apps/web/src/features/scene/adapters/coordinate.ts` | 经纬度投影/反投影 |
| `apps/web/src/features/scene/hooks/useCameraPresets.ts` | 视角预设 API |
| `apps/web/src/features/scene/components/SceneCanvas.tsx` | 3D Canvas 壳与交互控制中心 |
| `apps/web/src/features/scene/components/SceneToolbar.tsx` | 图层开关、搜索、绘制入口 |
| `apps/web/src/features/scene/components/BuildingLayer.tsx` | 建筑与地面图层 |
| `apps/web/src/features/scene/components/PipelineLayer.tsx` | 管线渲染与交互 |
| `apps/web/src/features/scene/components/DeviceLayer.tsx` | 设备点渲染与交互 |
| `apps/web/src/features/scene/components/AlarmPulseLayer.tsx` | 告警脉冲图层 |
| `apps/web/src/features/scene/components/SelectedEntityPanel.tsx` | 右侧对象详情面板 |

### 6.7 features：alarms

| 路径 | 作用 |
|---|---|
| `apps/web/src/features/alarms/types.ts` | 告警类型定义（含 assignment 字段） |
| `apps/web/src/features/alarms/queries.ts` | 告警查询、状态更新、指派更新、轨迹查询、mock 生成（支持轮询参数） |
| `apps/web/src/features/alarms/index.ts` | 模块导出 |

### 6.8 features：inspections

| 路径 | 作用 |
|---|---|
| `apps/web/src/features/inspections/types.ts` | 巡检类型定义 |
| `apps/web/src/features/inspections/queries.ts` | 巡检查询与创建 |
| `apps/web/src/features/inspections/index.ts` | 模块导出 |

### 6.9 features：dashboard

| 路径 | 作用 |
|---|---|
| `apps/web/src/features/dashboard/types.ts` | 看板数据类型 |
| `apps/web/src/features/dashboard/queries.ts` | 看板查询 hook |
| `apps/web/src/features/dashboard/index.ts` | 模块导出 |

### 6.10 pages

| 路径 | 作用 |
|---|---|
| `apps/web/src/pages/login/LoginPage.tsx` | 登录页 |
| `apps/web/src/pages/workspace/WorkspacePage.tsx` | 3D 工作台主页 |
| `apps/web/src/pages/alarms/AlarmsPage.tsx` | 告警中心页（列表 + 指派 + 处理轨迹） |
| `apps/web/src/pages/inspections/InspectionsPage.tsx` | 巡检页（任务卡 + inspector 提交 + admin 只读） |
| `apps/web/src/pages/dashboard/DashboardPage.tsx` | 看板页 |

---

## 7. 数据库模型说明（当前）

`schema.prisma` 当前六张表：

- `User`
  - 字段：`id`、`username`、`passwordHash`、`role`、`createdAt`、`updatedAt`
  - 关系：`1:N` 到 `Inspection`
- `Pipeline`
  - 字段：`id`、`name`、`type`、`status`、`diameter`、`material`、`depth`、`length`、`points(json)`、`latestAlarmId`
  - 关系：`1:N` 到 `Device`
- `Device`
  - 字段：`id`、`name`、`type`、`status`、`position(json)`、`pipelineId`、`manufacturer`、`installDate`、`latestAlarmId`
  - 关系：`N:1` 到 `Pipeline`
- `Inspection`
  - 字段：`id`、`targetType`、`targetId`、`riskScore`、`result`、`content`、`inspectorId`、`sourceAlarmId`
  - 关系：`N:1` 到 `User`
- `Alarm`
  - 字段：`id`、`level`、`status`、`targetType`、`targetId`、`content`、`comment`、`assignmentStatus`、`assigneeId`、`assignedById`、`assignedAt`、`createdAt`、`updatedAt`
  - 关系：`1:N` 到 `AlarmEvent`，`N:1` 到 `User(assignee)`，`N:1` 到 `User(assignedBy)`
- `AlarmEvent`
  - 字段：`id`、`alarmId`、`eventType`、`fromStatus`、`toStatus`、`comment`、`operatorId`、`createdAt`
  - 关系：`N:1` 到 `Alarm`

---

## 8. 运行时主数据流

- 登录：`LoginPage -> /auth/login -> authStore`
- 场景加载：`WorkspacePage -> usePipelinesQuery/useDevicesQuery -> SceneCanvas`
- 对象联动：`click -> uiStore.selectedEntity -> SelectedEntityPanel 查询详情`
- 告警推送：`AlarmStreamBridge -> invalidateQueries(['alarms']) -> 场景脉冲与右侧联动`
  - WS 推送按角色过滤：admin 全量，inspector 仅本人相关
- 告警指派：`AlarmsPage -> PATCH /alarms/:id/assignee -> AlarmEvent(assigned/reassigned/unassigned)`
- 巡检提交：`InspectionsPage(任务卡带入 sourceAlarmId) -> POST /inspections -> invalidate ['inspections']`
- 看板：`DashboardPage -> GET /dashboard/overview`

---

## 9. 哪些是“有效代码”，哪些是“不要手改”

建议直接阅读并修改：

- `apps/web/src/**`
- `apps/server/src/**`
- `apps/server/prisma/schema.prisma`
- `docs/*.md`

自动生成或构建产物（不要手改）：

- `apps/web/dist`
- `apps/server/dist`
- `apps/*/node_modules`
- `apps/web/tsconfig.tsbuildinfo`
- `pnpm-lock.yaml`（仅在依赖变更后由 pnpm 更新）

---

## 10. 当前遗留问题清单

- `vendor-three-core` 与 `vendor-antd` 仍偏大
- 3D 运行时性能优化（实例化、节流）尚未进入深度阶段
- 自动化测试尚未建设（当前以手工回归为主）
- 告警分派是 MVP 版本，尚未做接单、转单、超时升级等流程

