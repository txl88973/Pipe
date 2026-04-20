# 02 前端架构

## 问题 1：前端为什么要拆成 app、features、services、pages？
### 回答
这个拆法是为了把“壳层能力、领域能力、底层服务、页面编排”分开。`app` 放全局壳和路由守卫，`features` 放业务模块能力，`services` 放 API 和 WebSocket 客户端，`pages` 负责具体页面编排。这样做的好处是职责清晰，后期扩展或多人协作时不容易混乱。

如果全部平铺在一个 `components` 和 `utils` 里，随着场景、告警、巡检模块都长起来，边界会很快失控。

### 相关知识点
- Feature-first 目录结构更适合中后台和中大型 React 项目。
- 页面负责编排，feature 负责能力，service 负责对外通信。
- 目录结构本质上是架构边界的体现。

### 代码定位
- 路由层：`apps/web/src/app/router/index.tsx`
- 全局 provider：`apps/web/src/app/providers/AppProviders.tsx`
- 场景能力：`apps/web/src/features/scene`
- 告警能力：`apps/web/src/features/alarms`
- 巡检能力：`apps/web/src/features/inspections`
- 页面层：`apps/web/src/pages`

### 延伸提示
可以直接说：我不是按“组件/接口/页面”平铺，而是按“全局壳、领域能力、服务层、页面层”分层。

## 问题 2：为什么要同时用 TanStack Query 和 Zustand？
### 回答
因为它们解决的问题不同。TanStack Query 负责服务端状态，比如管线列表、设备列表、告警列表、巡检记录、看板数据；Zustand 负责前端交互状态，比如当前选中对象、hover 对象、图层开关、详情抽屉、高亮告警。两类状态的生命周期、来源和更新方式都不同，放在一起会打架。

Query 适合处理缓存、失效、重拉和请求状态；Zustand 适合处理和渲染交互强绑定的本地状态。

### 相关知识点
- 服务端状态不是普通全局状态，因为它有缓存和时效性。
- 交互状态通常不需要服务端参与。
- 状态边界清晰，代码维护成本会低很多。

### 代码定位
- UI store：`apps/web/src/app/store/uiStore.ts:16`
- Query provider：`apps/web/src/app/providers/AppProviders.tsx:12`
- 告警 query：`apps/web/src/features/alarms/queries.ts:20`
- 巡检 query：`apps/web/src/features/inspections/queries.ts:13`

### 延伸提示
面试时可以用一句话概括：Query 管“事实”，Zustand 管“交互”。

## 问题 3：为什么不把所有状态都塞进一个全局 store？
### 回答
因为那样会把不同生命周期、不同更新模式的数据混在一起。比如告警列表是服务端事实，需要缓存和失效；选中对象只是当前页面交互态，不需要持久化。都塞进一个 store 会导致：
1. 逻辑耦合。
2. 手动同步变多。
3. 更新来源混乱。
4. 更难排查状态覆盖问题。

所以这个项目明确禁止用一个 `alarmStore` 去存全量服务端告警列表。

### 相关知识点
- “一切都是全局状态”是 React 项目常见误区。
- 状态越集中，不等于架构越好。
- 真正好的状态设计是按来源和职责拆分。

### 代码定位
- UI state 说明：`apps/web/src/app/store/uiStore.ts:17`
- Query 约束：`apps/web/src/features/alarms/queries.ts:3`
- 架构文档：`docs/architecture.md`

### 延伸提示
如果面试官追问 Redux，你可以说 Redux 也能做，但这个项目的状态规模和形态更适合 Query + Zustand 组合。

## 问题 4：AppShell 的作用是什么？
### 回答
`AppShell` 是整个登录后区域的壳层，负责顶部信息、左侧菜单、右侧操作区和中间 `Outlet` 页面容器。它的作用是把跨页面共享的结构和操作集中起来，避免每个页面重复实现布局和公共入口。

右侧的新增管线、建设备、模拟告警等入口也都挂在这里，说明它不仅是布局壳，还是工作台级操作容器。

### 相关知识点
- 布局壳适合承载全局导航、跨页面动作和统一权限裁剪。
- 页面只关注本页内容，壳层负责共有结构。

### 代码定位
- 布局壳：`apps/web/src/app/layout/AppShell.tsx`
- 受保护布局：`apps/web/src/app/router/index.tsx:47`

### 延伸提示
讲这个点时可以顺带提“页面编排”和“跨页面共享能力”。

## 问题 5：统一请求层为什么要单独抽成 service？
### 回答
因为请求层不只是发请求，还要统一处理 `baseURL`、token 注入、响应解包和 401 错误。把这些逻辑分散在每个页面里，会导致代码重复，而且未来改鉴权或错误处理时会很痛苦。

这个项目里 `httpClient` 把这些通用逻辑都收口了，业务页面和 query 层只关心“请求哪个接口”和“拿什么数据”。

### 相关知识点
- API client 适合做横切逻辑收口。
- 页面和 query 层不应该反复写 headers、异常分支、响应解包。
- 统一请求层也是前端工程化的基础之一。

### 代码定位
- 请求层：`apps/web/src/services/api/client.ts:21`
- token 注入：`apps/web/src/services/api/client.ts:29`
- 401 跳登录：`apps/web/src/services/api/client.ts:42`

### 延伸提示
这是很标准的“服务层抽象”问题，面试官很喜欢问为什么不直接用 axios everywhere。

## 问题 6：页面层和 feature 层分别负责什么？
### 回答
页面层负责“拼装”和“调度”，feature 层负责“能力”和“复用”。比如 `WorkspacePage` 负责拿场景数据、拼装搜索项、控制绘制模式；真正的 3D 渲染、图层、相机控制、详情联动都在 `features/scene` 内部实现。

这样做之后，页面更像导演，feature 更像演员。页面不应该去写底层渲染细节，feature 也不应该知道路由布局。

### 相关知识点
- Container / Presentational 思路的一种现代化变体。
- 页面层适合依赖多个 feature；feature 层不应该反向依赖页面。

### 代码定位
- 页面：`apps/web/src/pages/workspace/WorkspacePage.tsx:51`
- 场景 feature：`apps/web/src/features/scene/components/SceneCanvas.tsx:16`
- 告警 feature：`apps/web/src/features/alarms/queries.ts:3`

### 延伸提示
你可以举工作台页的例子，最容易说明白。

## 问题 7：为什么 Query key 要工厂化？
### 回答
因为 Query key 是缓存和失效的索引。工厂化之后，列表、详情、轨迹等 key 的结构可以保持稳定，后续失效刷新更精准，不容易因为手写字符串不统一而失效不到位或者误伤太多缓存。

例如告警用了 `list / events / assignees` 三类 key，指派和状态更新都能精准失效列表和轨迹。

### 相关知识点
- Query key 本质上就是缓存命名空间。
- queryKey 一旦混乱，缓存策略就会失控。
- 工厂化是 React Query 项目里很常见的工程约定。

### 代码定位
- 告警 query key：`apps/web/src/features/alarms/queries.ts:20`
- 巡检 query key：`apps/web/src/features/inspections/queries.ts:13`

### 延伸提示
如果面试官问“为什么不用字符串常量”，你就说结构化 key 更适合带筛选参数。

## 问题 8：为什么 URL 参数也算状态管理的一部分？
### 回答
因为有些状态需要跨页面、可分享、可刷新恢复。比如巡检页支持从其他页面带 `targetType`、`targetId`、`sourceAlarmId` 进入，说明这部分状态不应该只存在于组件内存里，而应该编码到 URL 中。

这样用户刷新页面、复制链接、从别的页面跳转，都能保留上下文。

### 相关知识点
- URL state 适合跨页面和可分享状态。
- 不是所有状态都应该放 store。
- URL state 在 B 端系统里很重要，因为筛选和上下文传递都常见。

### 代码定位
- 读取 URL 参数：`apps/web/src/pages/inspections/InspectionsPage.tsx:77`
- 预填表单：`apps/web/src/pages/inspections/InspectionsPage.tsx:140`

### 延伸提示
你可以补充说：这个项目没有把所有筛选都放 URL，是有意识地做了取舍。

## 问题 9：全局 Provider 为什么只放 Query 和告警桥接？
### 回答
因为当前全局横切能力只有两类最明确：服务端状态缓存和告警实时流桥接。QueryProvider 提供统一的服务端状态能力，告警桥接把 WebSocket 事件接进 Query 和 UI 状态系统。除此之外，没有必要为了“看起来完整”再塞太多 provider。

这是一个刻意保持简单的决定，避免 provider 套娃。

### 相关知识点
- 全局 provider 应该只放真正跨页面、全局共享的能力。
- 不是所有 hook 都值得被包成 provider。
- provider 过多会影响可读性。

### 代码定位
- 全局 providers：`apps/web/src/app/providers/AppProviders.tsx:59`
- 告警桥接：`apps/web/src/app/providers/AppProviders.tsx:15`

### 延伸提示
如果被问“为什么不用 Redux Provider”，答案还是回到状态边界。

## 问题 10：如果让你再扩展前端架构，你会先动哪里？
### 回答
我会先补两块：
1. 更系统的接口契约层，比如把更多 DTO 和 query 参数类型统一收口。
2. 更完整的错误分层和状态规范，比如把请求错误、权限错误、业务错误区分得更清楚。

但我不会先急着引入更重的状态方案，因为当前 Query + Zustand 的边界已经够清晰，继续加工具只会增加复杂度。

### 相关知识点
- 架构演进要优先补边界和契约，而不是先换工具。
- 工具数量不是架构水平。

### 代码定位
- API client：`apps/web/src/services/api/client.ts`
- Feature types：`apps/web/src/features/alarms/types.ts`
- Feature types：`apps/web/src/features/inspections/types.ts`

### 延伸提示
面试时这题要体现“会收敛，不乱加框架”。