# PipeOps Workbench

面向前端实习投递的城市地下管网数字孪生工作台（React + TypeScript + Three.js + Fastify）。

## 当前状态（2026-03-16）

已完成主链路：

- 登录 + RBAC（admin / inspector）
- 工作台三栏布局（左导航 / 中间页面 / 右操作区）
- 3D 场景（建筑、管线、设备、告警脉冲）
- 场景交互（hover、点击选中、相机聚焦、搜索定位）
- 管线新增双入口（仅 admin）
- 设备新增（仅 admin）
- 告警中心（筛选、确认/关闭、指派巡检员、处理轨迹）
- WebSocket 告警流（`/ws/alarms?token=<jwt>`，按角色过滤推送）
- 巡检闭环（任务卡带入 -> inspector 提交 -> 记录查询，admin 只读）
- 看板（趋势 + 分布 + 指标卡）
- Docker 一键启动（`db + api + swagger + web`）

已知缺口：

- 深度性能优化未完成（`vendor-three-core` / `vendor-antd` 仍偏大）
- 自动化测试尚未建设

## 技术栈（实际落地）

- 前端：`React 19`、`TypeScript`、`Vite`、`React Router`、`TanStack Query`、`Zustand`、`Ant Design`、`React Three Fiber`、`Drei`、`ECharts`
- 后端：`Fastify`、`Prisma`、`PostgreSQL`、`WebSocket`
- 请求层：`axios`（`apps/web/src/services/api/client.ts`）
- 工程：`pnpm workspace`、`Docker Compose`

## 环境要求

- Node：`22 LTS`（推荐 `22.12+`）
- `.nvmrc`：`22`
- 根 `package.json`：`engines.node >= 22.12.0`

## 快速启动（Docker）

```bash
cp .env.example .env
docker compose up -d --build
```

默认端口（可在 `.env` 覆盖）：

- Web：`http://localhost:18080`
- Swagger：`http://localhost:18081`
- API Health：`http://localhost:13001/health`
- PostgreSQL：`localhost:55433`

## 本地开发

```bash
corepack enable pnpm
pnpm install

# 前端
pnpm dev:web

# 后端
pnpm dev:server
```

## 数据库迁移与重置

```bash
# 启动数据库
docker compose up -d db

# 执行迁移
DATABASE_URL='postgresql://pipeops:pipeops@localhost:55433/pipeops?schema=public' \
  pnpm --filter @pipeops/server run prisma:migrate

# 重置到干净基线数据（会清空现有业务数据）
DATABASE_URL='postgresql://pipeops:pipeops@localhost:55433/pipeops?schema=public' \
  pnpm --filter @pipeops/server run prisma:seed
```

## 演示账号

- `admin / 123456`
- `inspector / 123456`

## 业务主链路（建议演示顺序）

1. `admin` 登录 -> 告警中心指派巡检员
2. `inspector` 登录 -> 巡检页任务卡点击“填入巡检表单”并提交
3. 回到巡检记录查看结果
4. `admin` 看板查看统计

## 推荐阅读路径（先文档，后代码）

1. `docs/onboarding.md`：30-60 分钟接管路径（推荐先读）
2. `docs/architecture.md`：一页架构图景
3. `docs/api-contract.md`：接口契约（HTTP + WS）
4. `docs/project-reading.md`：目录/文件级解释
5. `docs/optimization-report.md`：已做优化与未完成项

## 文档导航

- 架构说明：`docs/architecture.md`
- 上手导读：`docs/onboarding.md`
- 接口契约：`docs/api-contract.md`
- 项目阅读手册：`docs/project-reading.md`
- 优化报告：`docs/optimization-report.md`
- D1-D3 任务单：`docs/task-d1-d3.md`
- D4 任务单：`docs/task-d4.md`

## 常见问题

- 为什么 inspector 看不到某些告警？
  - `/alarms` 对非 admin 会强制过滤 `assigneeId = 当前用户`。
- 为什么指派后巡检记录不会自动新增？
  - 指派只产生“任务”，巡检记录需 inspector 提交后生成。
- 为什么 seed 后数据变了？
  - `prisma:seed` 是“清库后重建基线数据”，用于演示环境快速恢复。
