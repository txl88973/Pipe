# D1-D3 文件级任务单

时间范围：2026-03-10 ~ 2026-03-12
目标：完成可运行骨架 + 契约冻结 + 基础权限框架

## 1. D3 结束时目录树（目标）

```text
.
├── apps/
│   ├── web/
│   │   ├── src/
│   │   │   ├── app/
│   │   │   │   ├── layout/
│   │   │   │   ├── providers/
│   │   │   │   ├── router/
│   │   │   │   └── store/
│   │   │   ├── pages/
│   │   │   │   ├── login/
│   │   │   │   ├── workspace/
│   │   │   │   ├── alarms/
│   │   │   │   ├── inspections/
│   │   │   │   └── dashboard/
│   │   │   ├── features/
│   │   │   │   ├── auth/
│   │   │   │   ├── scene/
│   │   │   │   ├── alarms/
│   │   │   │   ├── inspections/
│   │   │   │   └── dashboard/
│   │   │   ├── services/
│   │   │   │   ├── api/
│   │   │   │   │   └── client.ts
│   │   │   │   └── websocket/
│   │   │   ├── shared/
│   │   │   │   ├── ui/
│   │   │   │   ├── lib/
│   │   │   │   └── types/
│   │   │   └── main.tsx
│   │   ├── package.json
│   │   └── vite.config.ts
│   └── server/
│       ├── src/
│       │   ├── app.ts
│       │   ├── main.ts
│       │   ├── plugins/
│       │   ├── modules/
│       │   │   ├── auth/
│       │   │   ├── pipelines/
│       │   │   ├── devices/
│       │   │   ├── alarms/
│       │   │   ├── inspections/
│       │   │   └── dashboard/
│       │   └── websocket/
│       ├── prisma/
│       │   └── schema.prisma
│       └── package.json
├── docs/
│   ├── architecture.md
│   ├── api-contract.md
│   └── task-d1-d3.md
├── .nvmrc
├── package.json
├── pnpm-workspace.yaml
└── docker-compose.yml
```

## 2. 页面清单（D1-D3 需要可访问）

- `/login`: 登录页（账号、密码、错误提示）
- `/workspace`: 工作台壳（左面板、中间占位场景、右抽屉占位）
- `/alarms`: 告警页占位（列表结构）
- `/inspections`: 巡检页占位（列表 + 新建按钮）
- `/dashboard`: 看板页占位（图表卡片占位）

说明：D3 前只要求骨架可访问，真实业务填充从 D4 开始。

## 3. API 契约（D3 冻结）

以 `docs/api-contract.md` 为单一事实来源（SSOT），D3 后无必要不改字段名。

D1-D3 必须先打通：

- `POST /api/v1/auth/login`
- `GET /api/v1/auth/me`
- `GET /api/v1/pipelines`（可先 mock）
- `GET /api/v1/devices`（可先 mock）
- `GET /api/v1/alarms`（可先 mock）

## 4. store/query/form 边界说明

- Store (`Zustand`) 只放 UI 交互状态：
  - `selectedEntity`
  - `highlightedAlarmId`
  - `layerVisibility`
  - `detailDrawerOpen`

- Query (`TanStack Query`) 只放服务端数据：
  - `pipelines`
  - `devices`
  - `alarms`
  - `inspections`
  - `dashboardOverview`

- Form (`React Hook Form + Zod`) 只管表单：
  - 登录表单
  - 巡检提交表单
  - 告警处理备注表单
  - 新增管线表单

规则：

- 禁止把接口返回列表放进 Zustand。
- 禁止构建全量 `alarmStore`。
- 禁止直接在组件里手写字段校验逻辑。
- 查询参数应尽量映射到 URL，保证页面可分享。

## 5. 请求层冻结（立即执行）

- 请求库固定为 `axios`
- 统一封装文件：`apps/web/src/services/api/client.ts`
- 最低能力必须包含：
  - `baseURL`
  - token 注入
  - 统一响应解包
  - 统一错误处理
  - 401 自动跳登录

## 6. D1-D3 逐日文件任务

### D1

- 创建根目录 `.nvmrc`，写入 Node `22`
- 创建根目录 `package.json`（含 `engines.node`）
- 建立 `pnpm workspace` 根配置
- 初始化 `apps/web` 和 `apps/server`
- 创建 `apps/web/src/app/router/index.tsx`
- 创建 `apps/web/src/pages/login/LoginPage.tsx`
- 创建 `apps/web/src/pages/workspace/WorkspacePage.tsx`
- 创建 `apps/server/src/main.ts` 和 `/health` 路由

### D2

- 创建 `apps/server/src/modules/auth/*`，实现登录与 `me`
- 创建 `apps/web/src/features/auth/*`，实现登录流程和 token 持久化
- 创建 `apps/web/src/app/router/guards.tsx`，实现 RBAC 守卫
- 创建 `apps/web/src/app/layout/AppShell.tsx`，完成工作台三栏布局
- 创建 `apps/web/src/services/api/client.ts`，完成 axios 基础封装

### D3

- 创建 `apps/server/src/modules/pipelines/*`、`devices/*`、`alarms/*` mock/seed 接口
- 创建 `apps/web/src/features/scene/queries.ts`、`alarms/queries.ts`
- 创建 `apps/web/src/app/store/uiStore.ts`
- 校对并冻结 `docs/api-contract.md`

## 7. D3 完成定义（DoD）

- 前后端可本地启动
- 可登录并进入工作台
- 按角色控制菜单和页面访问
- 可成功调用至少 3 个业务读取接口
- axios 封装已接入登录和至少一个业务模块
- 文档和代码目录一致，不出现文档与实现脱节
