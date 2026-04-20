# PipeOps 4 天高强度阅读清单（半天粒度）

更新时间：2026-03-17

目标：用 4 天把项目读透，达到“可以独立讲清架构、链路、权限、难点”的程度。

使用方式：

- 每个半天预留 3.5~4 小时。
- 每个半天结束必须产出“10 行笔记 + 3 个可复述点”。
- 遇到看不懂的代码先记问题，不要卡死超过 15 分钟。

---

## Day 1 上午：全局框架与业务主链路

阅读文件：

- [√] `README.md`
- [√] `docs/onboarding.md`
- [√] `docs/architecture.md`
- [√] `docs/api-contract.md`
- [√] `docs/project-reading.md`

必须搞懂：

- [ ] 主链路：登录 -> 场景 -> 告警 -> 巡检 -> 看板
- [ ] 两种角色的能力边界（admin / inspector）
- [ ] 前后端模块划分和状态边界

半天产出：

- [ ] 写一段 120~180 字“项目整体介绍”
- [ ] 画一张简版流程图（手画也可以）
- [ ] 列出 5 个关键词（例如：RBAC、WS、R3F、Query、Prisma）

---

## Day 1 下午：后端入口、鉴权与用户模型

阅读文件：

- [√] `apps/server/src/main.ts`
- [√] `apps/server/src/app.ts`
- [√] `apps/server/src/common/auth.ts`
- [√] `apps/server/src/modules/auth/routes.ts`
- [√] `apps/server/src/modules/auth/data.ts`
- [√] `apps/server/src/modules/auth/types.ts`

必须搞懂：

- [ ] JWT 是如何签发与校验的
- [ ] `ensureAuth`、`ensureRole` 在哪里拦截
- [ ] `/auth/login`、`/auth/me`、`/users` 的权限差异

半天产出：

- [ ] 用你自己的话写出“登录后端流程”6 步
- [ ] 写出 3 条常见鉴权失败原因
- [ ] 记下 2 个你想优化但暂不改动的点

---

## Day 2 上午：告警后端（状态机 + 指派 + WebSocket）

阅读文件：

- [√] `apps/server/src/modules/alarms/routes.ts`
- [√] `apps/server/src/modules/alarms/data.ts`
- [√] `apps/server/src/modules/alarms/stream.ts`

必须搞懂：

- [ ] 告警状态流转规则（open/ack/closed）
- [ ] 指派与取消指派如何写入 `AlarmEvent`
- [ ] WS 推送为什么要按角色过滤

半天产出：

- [ ] 写出 4 个核心接口与作用
- [ ] 写出“指派”到“前端收到更新”的完整链路
- [ ] 写出 2 个边界条件（例如 closed 告警不可指派）

---

## Day 2 下午：巡检后端 + 数据模型 + 基线数据

阅读文件：

- [√] `apps/server/src/modules/inspections/routes.ts`
- [√] `apps/server/src/modules/inspections/data.ts`
- [√] `apps/server/src/modules/pipelines/routes.ts`
- [√] `apps/server/src/modules/devices/routes.ts`
- [√] `apps/server/prisma/schema.prisma`
- [√] `apps/server/prisma/seed.ts`

必须搞懂：

- [ ] 为什么巡检提交只允许 inspector
- [ ] `sourceAlarmId` 的校验规则
- [ ] 6 张业务表各自职责与关系

半天产出：

- [ ] 写一页“数据表说明小抄”（每表 2~3 行）
- [ ] 写出 3 个你最常用查询接口
- [ ] 写出 seed 对开发的作用和风险

---

## Day 3 上午：前端入口、路由守卫、全局状态

阅读文件：

- [√] `apps/web/src/main.tsx`
- [√] `apps/web/src/app/App.tsx`
- [√] `apps/web/src/app/providers/AppProviders.tsx`
- [√] `apps/web/src/app/router/index.tsx`
- [√] `apps/web/src/app/router/guards.tsx`
- [√] `apps/web/src/app/store/uiStore.ts`
- [√] `apps/web/src/services/api/client.ts`
- [√] `apps/web/src/services/websocket/alarmSocket.ts`

必须搞懂：

- [ ] 首屏为什么不懒加载，哪些页面懒加载
- [ ] Query 与 Zustand 的状态边界
- [ ] 401 如何统一处理，WS 如何重连

半天产出：

- [ ] 写出“前端启动到首屏渲染”8 步
- [ ] 写出 3 条状态边界原则
- [ ] 写出 2 条防止状态打架的实践

---

## Day 3 下午：工作台与 3D 场景主交互

阅读文件：

- [√] `apps/web/src/app/layout/AppShell.tsx`
- [√] `apps/web/src/pages/workspace/WorkspacePage.tsx`
- [√] `apps/web/src/features/scene/components/SceneCanvas.tsx`
- [√] `apps/web/src/features/scene/components/SceneToolbar.tsx`
- [√] `apps/web/src/features/scene/components/PipelineLayer.tsx`
- [√] `apps/web/src/features/scene/components/DeviceLayer.tsx`
- [√] `apps/web/src/features/scene/components/AlarmPulseLayer.tsx`
- [√] `apps/web/src/features/scene/components/SelectedEntityPanel.tsx`

必须搞懂：

- [ ] 对象点击是怎么联动到右侧详情的
- [ ] 图层开关和搜索定位如何控制场景
- [ ] admin 与 inspector 在工作台能力差异

半天产出：

- [ ] 写出“点一个对象后发生了什么”链路
- [ ] 写出 3 个场景交互关键点
- [ ] 记录 2 个你认为最容易出 bug 的位置

---

## Day 4 上午：告警页 + 巡检页前端业务流

阅读文件：

- [√] `apps/web/src/pages/alarms/AlarmsPage.tsx`
- [√] `apps/web/src/features/alarms/queries.ts`
- [√] `apps/web/src/features/alarms/types.ts`
- [√] `apps/web/src/pages/inspections/InspectionsPage.tsx`
- [√] `apps/web/src/features/inspections/queries.ts`
- [√] `apps/web/src/features/inspections/types.ts`

必须搞懂：

- [ ] 告警筛选/确认/关闭/指派如何触发刷新
- [ ] 巡检任务卡如何带入表单
- [ ] admin 只读、inspector 可提交是如何实现的

半天产出：

- [ ] 写出“告警 -> 指派 -> 巡检提交”前端链路
- [ ] 写出 3 个你可以在面试讲的业务细节
- [ ] 写出 2 个你能现场演示的交互亮点

---

## Day 4 下午：看板 + 构建优化 + 总复盘

阅读文件：

- [√] `apps/web/src/pages/dashboard/DashboardPage.tsx`
- [√] `apps/web/src/features/dashboard/queries.ts`
- [√] `apps/web/src/features/dashboard/types.ts`
- [√] `apps/web/vite.config.ts`
- [√] `docs/optimization-report.md`

必须搞懂：

- [ ] 看板数据从后端如何聚合到前端图表
- [ ] 当前首屏优化做了什么、还欠什么
- [ ] 为什么还有大 chunk 警告

半天产出：

- [ ] 写一段 1 分钟项目介绍（可口述）
- [ ] 写一段 3 分钟技术介绍（可口述）
- [ ] 写“当前 3 个亮点 + 3 个遗留问题”

---

## 最终验收（第 4 天结束）

你需要能独立回答以下问题：

- [ ] 这个项目的业务闭环是什么？
- [ ] 告警为什么拆成 `Alarm` + `AlarmEvent` 两张表？
- [ ] 为什么 inspector 只能看到自己被指派的告警？
- [ ] 3D 交互是如何和右侧详情联动的？
- [ ] 为什么首屏不懒加载？做了哪些首屏优化？
- [ ] 现在还存在哪些技术债？

如果以上 6 个问题你都能讲 60~90 秒，这个项目你就“真正接管”了。
