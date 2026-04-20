# 01 业务闭环

## 问题 1：这个项目到底解决什么问题？
### 回答
这个项目解决的是城市地下管网运维里的“信息分散、定位慢、处理链路断裂”问题。传统做法里，场景图、告警表、巡检记录、统计看板往往是分开的，值班人员需要在多个页面之间切换。这个项目把它们收进一个统一工作台里，让用户能在 3D 场景里看到管线和设备，在告警页筛选和处置告警，在巡检页处理任务，在看板页复盘整体运维情况。

它不是单纯的 Three.js 展示页，核心价值是把“场景可视化”和“告警—巡检—复盘”串成一个有业务含义的系统。

### 相关知识点
- B 端系统强调的是任务链路和角色分工，不是单页炫技。
- 数字孪生工作台的价值通常在于把空间对象和业务对象绑定。
- 这个项目的亮点来自“业务闭环 + 交互复杂度 + 工程分层”。

### 代码定位
- 项目总体说明：`README.md`
- 路由主结构：`apps/web/src/app/router/index.tsx:61`
- 工作台主场景：`apps/web/src/pages/workspace/WorkspacePage.tsx:28`
- 告警页：`apps/web/src/pages/alarms/AlarmsPage.tsx:16`
- 巡检页：`apps/web/src/pages/inspections/InspectionsPage.tsx:29`
- 看板页：`apps/web/src/pages/dashboard/DashboardPage.tsx:19`

### 延伸提示
面试时不要只说“做了一个管道 3D 系统”，要强调“运维工作台”和“业务闭环”。

## 问题 2：为什么这个项目要定义 admin 和 inspector 两种角色？
### 回答
因为这个系统里有明确的职责分离。`admin` 负责全局查看、告警确认、关闭和指派；`inspector` 负责接收任务并提交巡检结果。这么设计可以保证责任边界清晰，也更符合真实运维流程：管理员处理告警分发，巡检员执行现场任务。

这个角色差异不仅体现在页面显示，还体现在后端接口权限上。前端只做展示裁剪，后端才是真正的权限边界。

### 相关知识点
- RBAC：基于角色的访问控制。
- 前端权限控制主要负责体验，后端权限控制负责安全。
- “谁能看、谁能改、谁能执行”要分开。

### 代码定位
- 前端路由角色限制：`apps/web/src/app/router/index.tsx:87`
- 工作台能力裁剪：`apps/web/src/features/scene/components/SceneToolbar.tsx:94`
- 巡检页 admin 只读：`apps/web/src/pages/inspections/InspectionsPage.tsx:281`
- 后端角色校验：`apps/server/src/common/auth.ts`
- 后端 admin-only 指派：`apps/server/src/modules/alarms/routes.ts:162`
- 后端 inspector-only 提交巡检：`apps/server/src/modules/inspections/routes.ts:60`

### 延伸提示
面试官如果问“为什么不让 admin 也能提交巡检”，你要回答“可以做，但会破坏流程分工和责任归属”。

## 问题 3：为什么把页面拆成工作台、告警中心、巡检、看板？
### 回答
因为它们分别承担不同层次的业务任务。工作台是空间交互入口，负责“看对象、点对象、定位对象”；告警中心负责“筛选告警、做状态流转、做指派”；巡检页负责“执行任务、提交处理结果”；看板负责“统计复盘”。

拆开以后，每个页面的职责更清晰，也更容易按角色裁剪。例如看板和告警中心只给 admin 看，而巡检页两种角色都能访问，只是能力不同。

### 相关知识点
- 页面拆分的标准应该是“业务职责”，不是“组件多少”。
- 一个页面最好有明确的主任务，不要把所有操作都塞到工作台里。
- 这种拆法适合面试表达，因为业务路径能讲得很清楚。

### 代码定位
- 路由定义：`apps/web/src/app/router/index.tsx:83`
- 工作台：`apps/web/src/pages/workspace/WorkspacePage.tsx:28`
- 告警页：`apps/web/src/pages/alarms/AlarmsPage.tsx:16`
- 巡检页：`apps/web/src/pages/inspections/InspectionsPage.tsx:29`
- 看板页：`apps/web/src/pages/dashboard/DashboardPage.tsx:19`

### 延伸提示
可以补一句：工作台是主路径，其他页面是围绕主路径的业务页，而不是完全平级的孤立功能。

## 问题 4：这个项目的完整业务闭环是什么？
### 回答
完整闭环是：系统产生告警，管理员在告警中心筛选并确认告警，然后把告警指派给巡检员；巡检员在巡检页看到任务卡，一键把任务带入巡检表单，提交巡检结果；最后这些数据进入看板，形成趋势、状态和风险统计。

对应到界面上就是：
1. 告警页选中告警。
2. 告警与场景对象联动高亮。
3. 管理员保存指派。
4. 巡检员在巡检页看到待处理任务。
5. 巡检员提交记录，带 `sourceAlarmId`。
6. 看板读取告警和巡检聚合结果做复盘。

### 相关知识点
- 闭环系统的关键不是“有很多页面”，而是“状态能流转，结果能回流”。
- `sourceAlarmId` 是这条链的重要锚点。
- 看板不是单独存在的装饰页，而是业务回流页。

### 代码定位
- 告警状态更新：`apps/web/src/pages/alarms/AlarmsPage.tsx:132`
- 告警指派：`apps/web/src/pages/alarms/AlarmsPage.tsx:145`
- 任务带入表单：`apps/web/src/pages/inspections/InspectionsPage.tsx:218`
- 提交巡检：`apps/web/src/pages/inspections/InspectionsPage.tsx:197`
- 看板聚合：`apps/server/src/modules/dashboard/routes.ts:145`

### 延伸提示
这题最好直接按“告警 -> 指派 -> 巡检 -> 看板”四步回答。

## 问题 5：为什么说这是数字孪生工作台，而不是普通后台？
### 回答
因为这个项目的业务对象不是只存在于表格里，而是被映射到了 3D 场景中。管线、设备、告警目标都可以在场景中被可视化和交互。用户不只是看列表，而是可以通过场景对象进入详情、定位告警、进行搜索飞行和新增管线绘制。

普通后台更偏表单和表格驱动，这个项目多了一层空间交互层，场景成了业务入口之一，所以更适合叫数字孪生工作台。

### 相关知识点
- 数字孪生的关键不是“有 3D”，而是“现实对象和业务对象建立映射”。
- 场景层和业务层必须互相联动，否则只是视觉展示。

### 代码定位
- 场景主容器：`apps/web/src/features/scene/components/SceneCanvas.tsx:16`
- 管线渲染：`apps/web/src/features/scene/components/PipelineLayer.tsx:9`
- 设备渲染：`apps/web/src/features/scene/components/DeviceLayer.tsx:6`
- 详情联动：`apps/web/src/features/scene/components/SelectedEntityPanel.tsx:5`

### 延伸提示
面试官如果怀疑“是不是只是 Three.js demo”，你就强调告警、巡检、详情、看板都挂在这套空间对象上。

## 问题 6：为什么 inspector 只能看到与自己相关的告警？
### 回答
这是最小权限原则和任务边界控制。巡检员只需要看到自己负责的任务，不应该读到全量告警。这样做有三个好处：
1. 安全上避免越权。
2. 业务上让责任归属清晰。
3. 页面上减少信息噪音。

这个限制不是只在前端做的，而是后端在 `/alarms` 查询时强制过滤。即使 inspector 自己改请求参数，也拿不到别人的告警。

### 相关知识点
- 最小权限原则。
- “数据权限”和“页面权限”是两层东西。
- 真正的数据隔离必须落在服务端。

### 代码定位
- 后端 `/alarms` 权限过滤：`apps/server/src/modules/alarms/routes.ts:92`
- 事件轨迹权限过滤：`apps/server/src/modules/alarms/routes.ts:110`
- WebSocket 权限过滤：`apps/server/src/modules/alarms/stream.ts:74`

### 延伸提示
可以顺便讲：admin 收全量，inspector 收本人相关，这套策略在 HTTP 和 WS 两边是一致的。

## 问题 7：为什么告警和巡检不是同一张表？
### 回答
因为它们语义不同。告警表示“系统发现了一个问题或异常”，巡检表示“人对这个问题做了检查并给出处理结果”。一个是任务源，一个是执行结果。如果把它们强行放一张表里，会导致字段含义混乱，比如告警状态、巡检结果、风险评分、处理轨迹都混在一起。

拆开以后职责更清晰：告警页管告警，巡检页管处理结果，用 `sourceAlarmId` 把两者关联。

### 相关知识点
- 领域建模里，事件源和处理结果通常不应该混表。
- 一张表承担太多语义，后期一定难维护。
- 闭环通过关联字段连接，不通过“硬塞字段”实现。

### 代码定位
- 告警表数据流：`apps/server/src/modules/alarms/routes.ts`
- 巡检表数据流：`apps/server/src/modules/inspections/routes.ts`
- `sourceAlarmId` 校验：`apps/server/src/modules/inspections/routes.ts:103`
- 数据模型：`apps/server/prisma/schema.prisma`

### 延伸提示
如果被追问，可以继续讲 `AlarmEvent` 是告警轨迹表，不是巡检表。

## 问题 8：为什么 admin 才能看运营看板？
### 回答
因为看板是全局运营视角，不是执行视角。它聚合的是全量告警和巡检数据，包括趋势、状态分布、风险分布和目标分布。这些信息对管理员有意义，因为他要统筹调度和复盘；对巡检员来说，更多是噪音。

同时，这也是数据权限控制的一部分。把全局统计给 inspector，会让他间接看到自己不该看到的全局业务态势。

### 相关知识点
- 页面权限不只是“功能开关”，也是数据边界。
- 聚合数据也属于敏感信息的一种。
- 看板更适合作为管理视图，而不是执行视图。

### 代码定位
- 前端路由裁剪：`apps/web/src/app/router/index.tsx:95`
- 后端接口二次限制：`apps/server/src/modules/dashboard/routes.ts:131`
- 看板聚合：`apps/server/src/modules/dashboard/routes.ts:195`

### 延伸提示
这是一个典型的“前后端双重权限校验”案例。

## 问题 9：为什么工作台首页是主入口？
### 回答
因为工作台同时具备“总览”和“操作入口”两种属性。用户一进来就能看到管线、设备、告警脉冲，还能做搜索、飞行定位、图层开关和新增管线。它承载的是全局导航和快速交互，而告警页、巡检页、看板页更多是专题工作页。

从产品设计上，工作台当首页也更符合你的项目亮点，因为 3D 场景是最强识别度。

### 相关知识点
- 首页要承担“用户第一眼理解系统”的作用。
- 面向场景的系统，首页往往不是列表页，而是工作台页。
- 这也解释了为什么首屏没做工作台懒加载。

### 代码定位
- 首页路由：`apps/web/src/app/router/index.tsx:83`
- 工作台页面：`apps/web/src/pages/workspace/WorkspacePage.tsx:51`
- 工具栏：`apps/web/src/features/scene/components/SceneToolbar.tsx:5`

### 延伸提示
面试时可以把这点和“首屏不懒加载”连起来讲。

## 问题 10：如果面试官让你一句话总结项目，你怎么说？
### 回答
我会说：这是一个面向城市地下管网运维场景的数字孪生工作台，核心是把 3D 场景、告警处置、巡检闭环和运营看板串成一条完整业务链路。

如果要再短一点，我会说：这是一个“场景驱动的运维中后台”，不是单纯的 3D 展示项目。

### 相关知识点
- 一句话总结要同时覆盖“业务对象 + 亮点能力 + 价值”。
- 最忌讳说成“我做了个 Three.js 项目”。

### 代码定位
- 项目概述：`README.md`
- 架构概述：`docs/architecture.md`

### 延伸提示
你可以把这个答案背成 20 秒版本，作为自我介绍里的项目开头。