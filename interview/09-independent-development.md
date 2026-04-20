# 09 独立开发与项目取舍

## 问题 1：既然是独立开发，为什么还要做这么清晰的分层？
### 回答
因为分层不是为了团队规模才需要，更多是为了降低自己后续阅读和迭代的成本。这个项目同时包含 3D、告警、巡检、看板、权限，如果不提前把页面层、feature 层、service 层和后端路由/数据层分开，很快就会失控。独立开发更容易偷懒，但也更容易把代码写乱，所以反而需要在边界上更自觉。

### 相关知识点
- 清晰边界首先服务于未来的自己。
- 独立开发不代表可以忽略结构。

### 代码定位
- 前端分层：`docs/architecture.md`
- 后端分层：`apps/server/src/app.ts`

### 延伸提示
这题适合表现你的工程意识。

## 问题 2：这个项目里你最重要的范围控制是什么？
### 回答
最重要的范围控制有三点：
1. 没去做复杂 GIS 和 PostGIS。
2. 没去做一堆后台 CRUD 页。
3. 没把 3D 扩散成重型编辑器。

我把主线收在“工作台、告警、巡检、看板”四块，并且把亮点集中在场景联动和业务闭环上，这样才能在有限时间内做出能讲清楚的版本。

### 相关知识点
- 范围控制是项目成功的关键能力之一。
- 做实习项目，比“做很大”更重要的是“做得完整并讲得清楚”。

### 代码定位
- 路由范围：`apps/web/src/app/router/index.tsx`
- 项目规划：`docs/task-d1-d3.md`
- D4 任务：`docs/task-d4.md`

### 延伸提示
不要怕承认“我砍过范围”，这恰恰是成熟表现。

## 问题 3：这个项目里你觉得最难的部分是什么？
### 回答
最难的是把 3D 场景交互和业务状态稳定地联动起来。单做 3D 渲染不难，单做告警和巡检页面也不难，难的是点击对象、搜索定位、告警高亮、详情抽屉、巡检任务这几条链路既要互通，又不能状态互相打架。

### 相关知识点
- 复杂前端的难点常常不在单点功能，而在跨模块联动。
- 状态边界和交互语义设计是关键。

### 代码定位
- UI state：`apps/web/src/app/store/uiStore.ts`
- 场景联动：`apps/web/src/features/scene/components/SelectedEntityPanel.tsx`
- 告警页联动：`apps/web/src/pages/alarms/AlarmsPage.tsx:215`

### 延伸提示
这题答“状态联动”比答“写代码多”更有价值。

## 问题 4：你在项目里踩过最典型的坑是什么？
### 回答
比较典型的坑有两个：
1. 3D 场景里对象点击事件继续冒泡，导致 `onPointerMissed` 把选中状态清掉。
2. 构建后的动态 import 资源 hash 变了，浏览器还拿旧 chunk，结果 JS 请求被 nginx 回退成 `index.html`，出现 MIME 类型错误。

这两个坑都说明：前者是交互事件边界问题，后者是部署和缓存边界问题。

### 相关知识点
- 事件冒泡和缓存失配都是“边界条件”问题。
- 项目经验不仅是功能实现，也包括踩坑与修复。

### 代码定位
- 事件 stopPropagation：`apps/web/src/features/scene/components/DeviceLayer.tsx:54`
- Nginx 相关说明：`README.md`
- Vite 构建：`apps/web/vite.config.ts`

### 延伸提示
如果面试官问 bug，回答“具体问题 + 根因 + 修复策略”即可。

## 问题 5：你在这个项目里刻意没做什么？
### 回答
我刻意没做 refresh token、复杂 schema-first 后端、完整测试闭环、重型 GIS 能力和超多管理后台 CRUD。因为这些东西会明显扩大范围，而且会稀释这个项目本身最值得投前端实习的亮点。

### 相关知识点
- 会取舍比会堆功能更重要。
- 没做不代表不会做，关键是能解释为什么当前没做。

### 代码定位
- 当前鉴权实现：`apps/web/src/services/api/client.ts`
- Fastify 学习 demo：`apps/server/src/modules/inspections/routes-schema-demo.ts`
- 规划文档：`README.md`

### 延伸提示
这题是帮你防守“为什么没做 X”的。

## 问题 6：如果回头看，你觉得这个项目最强的一点是什么？
### 回答
最强的一点是它把多个前端能力真正串成了业务闭环，而不是单点展示。3D 场景、告警状态流转、任务带表单、看板聚合，这些东西是互相支撑的，不是各做各的 demo。这让它更像一个真实的 B 端前端项目。

### 相关知识点
- 项目亮点来自“系统性”，不是某一个 API 或某一个按钮。
- 面试官更看重“为什么这些模块能组成一个系统”。

### 代码定位
- 工作台：`apps/web/src/pages/workspace/WorkspacePage.tsx`
- 告警：`apps/web/src/pages/alarms/AlarmsPage.tsx`
- 巡检：`apps/web/src/pages/inspections/InspectionsPage.tsx`
- 看板：`apps/web/src/pages/dashboard/DashboardPage.tsx`

### 延伸提示
这题可以作为你的项目总结句。

## 问题 7：哪些话你在简历上不该写得太满？
### 回答
不要写成自己“主导了复杂后端架构、数据库优化、生产级 WebSocket 系统、完整鉴权体系”。当前项目的真实定位是“前端主导 + 后端支撑 + 全链路联调”。这样既有亮点，也更稳，不容易被深挖后失真。

### 相关知识点
- 简历表达应该贴近真实掌握深度。
- 会协作的前端，比硬包装成全栈更稳。

### 代码定位
- 后端装配：`apps/server/src/app.ts`
- WebSocket：`apps/server/src/modules/alarms/stream.ts`
- 请求层：`apps/web/src/services/api/client.ts`

### 延伸提示
这是非常实用的面试策略题。

## 问题 8：如果多给你一周，你会优先补哪 3 个点？
### 回答
我会优先补：
1. refresh token + 更完整的登录态生命周期。
2. 后端关键路由 schema 化。
3. 场景层更深的性能优化，比如实例化和更细粒度懒加载。

这三块都属于“边界更清楚、系统更稳”的升级，而不是单纯多做页面。

### 相关知识点
- 优先补基础设施和边界，比扩业务更有长期价值。
- 这类回答能体现你知道项目的真正短板。

### 代码定位
- 鉴权：`apps/web/src/services/api/client.ts`
- schema demo：`apps/server/src/modules/inspections/routes-schema-demo.ts`
- 场景：`apps/web/src/features/scene/components/SceneCanvas.tsx`

### 延伸提示
这题可以回答得很务实，不要过度发散。

## 问题 9：如果后面交给别人接手，你最希望他先读哪些文件？
### 回答
我会建议先读这几类文件：
1. `README.md` 和 `docs/architecture.md`，先建立全局图。
2. `apps/web/src/app/router/index.tsx` 和 `AppShell.tsx`，理解前端壳层和权限入口。
3. `WorkspacePage.tsx + SceneCanvas.tsx`，理解 3D 主链路。
4. `AlarmsPage.tsx + InspectionsPage.tsx`，理解业务闭环。
5. `apps/server/src/app.ts + modules/*/routes.ts`，理解后端接口组织。

### 相关知识点
- 交接时先建立整体结构图，再钻业务点。
- 入口文件和主路径文件最重要。

### 代码定位
- `README.md`
- `docs/architecture.md`
- `apps/web/src/app/router/index.tsx`
- `apps/web/src/pages/workspace/WorkspacePage.tsx`
- `apps/server/src/app.ts`

### 延伸提示
这题能体现你是否真的把项目结构梳理清楚了。

## 问题 10：如果让你评价当前项目的完成度，你会怎么说？
### 回答
我会说它已经完成了一个“可演示、可讲清楚、亮点明确”的版本：主业务链路完整，前后端能联调，3D 场景、告警、巡检、看板都能跑通。但它仍然保留了一些明确技术债，比如 refresh token、schema 化和更深的性能优化。也就是说，它已经是一个可投递版本，但不是一个完全打磨到生产级的版本。

### 相关知识点
- 完成度评估要区分“主链路是否完整”和“技术债是否清零”。
- 实习项目不需要包装成生产级系统。

### 代码定位
- 项目现状：`README.md`
- 优化文档：`docs/optimization-report.md`
- 阅读文档：`docs/project-reading.md`

### 延伸提示
这题一定要稳，不要把项目吹成“全都做完了”。