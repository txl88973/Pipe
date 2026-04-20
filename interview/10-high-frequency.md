# 10 高频问题（建议背诵版）

## 问题 1：请你用 1 分钟介绍这个项目。
### 回答
这是一个面向城市地下管网运维场景的数字孪生工作台，核心模块包括 3D 场景、告警中心、巡检页和运营看板。项目里我用 React + TypeScript 搭了前端结构，用 TanStack Query 管服务端状态，用 Zustand 管交互状态，用 React Three Fiber 做 3D 场景渲染和交互，用 WebSocket 做告警实时通知。业务上形成了“告警发现—管理员确认/指派—巡检员执行—看板复盘”的闭环。这个项目对我来说最大的价值不是做了一个 3D 页面，而是把场景交互和真实业务流结合起来。

### 相关知识点
- 1 分钟版本要同时覆盖业务、技术和亮点。
- 不要一上来先报技术栈。

### 代码定位
- 总体路由：`apps/web/src/app/router/index.tsx`
- 工作台：`apps/web/src/pages/workspace/WorkspacePage.tsx`
- 告警：`apps/web/src/pages/alarms/AlarmsPage.tsx`
- 巡检：`apps/web/src/pages/inspections/InspectionsPage.tsx`
- 看板：`apps/web/src/pages/dashboard/DashboardPage.tsx`

### 延伸提示
把这题当自我介绍里的项目部分背熟。

## 问题 2：这个项目的业务闭环是什么？
### 回答
业务闭环是“告警触发 -> 管理员确认/指派 -> 巡检员执行并提交 -> 看板复盘”。告警页负责管理和分发，巡检页负责执行和反馈，看板页负责统计复盘，工作台负责空间入口和对象联动。

### 相关知识点
- 闭环要讲成链路，不要讲成功能清单。

### 代码定位
- 告警：`apps/web/src/pages/alarms/AlarmsPage.tsx`
- 巡检：`apps/web/src/pages/inspections/InspectionsPage.tsx`
- 看板：`apps/server/src/modules/dashboard/routes.ts:195`

### 延伸提示
这是最高频题之一。

## 问题 3：为什么要同时用 Query 和 Zustand？
### 回答
因为它们解决的问题不同。Query 负责服务端状态，比如告警、巡检和看板数据；Zustand 负责前端交互状态，比如选中对象、hover、图层开关和高亮告警。把两者分开能避免状态打架，也能让缓存和 UI 行为各自清晰。

### 相关知识点
- Query 管事实，Zustand 管交互。

### 代码定位
- UI store：`apps/web/src/app/store/uiStore.ts`
- Query provider：`apps/web/src/app/providers/AppProviders.tsx`

### 延伸提示
这题答得越简洁越好。

## 问题 4：点一个 3D 对象后发生了什么？
### 回答
对象被点击后，图层组件会写入 `selectedEntity` 并打开 `detailDrawerOpen`。`SceneCanvas` 会根据选中对象计算焦点，相机平滑飞过去；右侧 `SelectedEntityPanel` 会根据对象类型发详情请求并渲染详情。也就是说，一次点击会联动场景、详情和相机三部分。

### 相关知识点
- 交互链路要能说成“状态变化 -> 请求 -> 渲染变化”。

### 代码定位
- 管线点击：`apps/web/src/features/scene/components/PipelineLayer.tsx:112`
- 设备点击：`apps/web/src/features/scene/components/DeviceLayer.tsx:66`
- 详情面板：`apps/web/src/features/scene/components/SelectedEntityPanel.tsx:14`
- 相机聚焦：`apps/web/src/features/scene/components/SceneCanvas.tsx:171`

### 延伸提示
这题最好能脱稿讲。

## 问题 5：为什么这里要用 WebSocket？
### 回答
因为告警是实时业务。WebSocket 适合让服务端在有新告警或告警更新时主动通知前端，减少无效轮询。但我没有把 WS 当成唯一数据源，而是把它定位成“变化通知通道”，真正的数据一致性仍然依赖 HTTP 查询和数据库。

### 相关知识点
- WS 负责通知，HTTP + DB 负责真数据。

### 代码定位
- 前端 WS：`apps/web/src/services/websocket/alarmSocket.ts`
- 后端 WS：`apps/server/src/modules/alarms/stream.ts`
- Query 失效：`apps/web/src/app/providers/AppProviders.tsx:39`

### 延伸提示
这是你项目里的高价值回答点。

## 问题 6：`ack` 的作用是什么？
### 回答
`ack` 表示这条告警已经被管理员确认看到，但还没有彻底处理完成。它把“已知晓”和“已关闭”分开，能更真实地表达告警处理过程。没有 `ack`，流程就会被压缩成“待处理/已关闭”，缺少处理中间态。

### 相关知识点
- 状态机应该覆盖真实过程，而不是只覆盖起点和终点。

### 代码定位
- 状态机：`apps/server/src/modules/alarms/routes.ts:52`
- 前端状态按钮：`apps/web/src/pages/alarms/AlarmsPage.tsx:223`

### 延伸提示
很多面试官会专门问这个。

## 问题 7：`admin` 和 `inspector` 的差异是什么？
### 回答
`admin` 负责全局查看、告警确认/关闭/指派、看板查看和工作台管理动作；`inspector` 负责查看分配给自己的任务并提交巡检记录。两者共享同一套工作台壳，但页面访问权限和操作能力不同。

### 相关知识点
- 统一壳 + 差异能力，比复制两套页面更合理。

### 代码定位
- 路由权限：`apps/web/src/app/router/index.tsx:87`
- 巡检页角色差异：`apps/web/src/pages/inspections/InspectionsPage.tsx:281`

### 延伸提示
这题很适合结合 RBAC 回答。

## 问题 8：为什么告警要拆成 Alarm 和 AlarmEvent 两张表？
### 回答
因为 `Alarm` 负责当前快照，`AlarmEvent` 负责历史轨迹。前者适合列表查询和状态判断，后者适合回放和审计。把当前态和历史态拆开，查询和建模都会更清晰。

### 相关知识点
- 快照表和事件表分离。

### 代码定位
- 轨迹接口：`apps/server/src/modules/alarms/routes.ts:102`
- 轨迹展示：`apps/web/src/pages/alarms/AlarmsPage.tsx:316`
- 数据模型：`apps/server/prisma/schema.prisma`

### 延伸提示
这题能体现你的后端协作理解。

## 问题 9：你做了哪些性能优化？为什么还有大 chunk 警告？
### 回答
我做了非首屏路由懒加载、RouteLoading 延迟显示、Vite `manualChunks` 分包和 ECharts 按需引入。之所以还有大 chunk 警告，是因为 `three` 和 `antd` 这类依赖本身体积就大，拆分能改善结构和缓存，但不代表单个 chunk 一定小于警告阈值。

### 相关知识点
- 拆包不等于变小。
- 结构优化和库体积是两回事。

### 代码定位
- 路由懒加载：`apps/web/src/app/router/index.tsx:7`
- 分包：`apps/web/vite.config.ts:45`
- ECharts 按需：`apps/web/src/pages/dashboard/DashboardPage.tsx:31`

### 延伸提示
这题很容易被追问，要把“为什么仍有警告”讲清楚。

## 问题 10：你觉得当前项目还有哪些技术债？
### 回答
我认为最明确的技术债有三块：第一，没有 refresh token 和无感刷新；第二，后端还没有系统做 Fastify schema-first 改造；第三，3D 场景还缺更深的性能优化，比如实例化和更细粒度的分层加载。当前版本已经能完整演示主链路，但离生产级还有距离。

### 相关知识点
- 会承认技术债，比假装完美更可信。
- 面试里说清“当前完成度”和“下一步演进方向”很重要。

### 代码定位
- 当前鉴权：`apps/web/src/services/api/client.ts`
- schema 学习版：`apps/server/src/modules/inspections/routes-schema-demo.ts`
- 场景主容器：`apps/web/src/features/scene/components/SceneCanvas.tsx`
- 优化文档：`docs/optimization-report.md`

### 延伸提示
这题建议作为最后的总结题准备。