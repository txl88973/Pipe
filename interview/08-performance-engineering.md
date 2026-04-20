# 08 性能与工程优化

## 问题 1：你当前做了哪些前端性能优化？
### 回答
当前做了四类比较明确的优化：
1. 非首屏页面做路由懒加载。
2. `RouteLoading` 延迟显示，避免极快切页时出现闪烁。
3. Vite `manualChunks` 做 vendor 分包。
4. ECharts 按需注册而不是全量引入。

这些优化的目标不是追求极限分数，而是先把首包结构、切页体验和第三方依赖拆分做好。

### 相关知识点
- 性能优化要先做结构级优化，再做更细的渲染级优化。
- 对实习项目来说，“知道为什么拆”和“知道收益在哪”比炫复杂术语更重要。

### 代码定位
- 路由懒加载：`apps/web/src/app/router/index.tsx:7`
- RouteLoading 延迟：`apps/web/src/app/router/index.tsx:23`
- manualChunks：`apps/web/vite.config.ts:41`
- ECharts 按需注册：`apps/web/src/pages/dashboard/DashboardPage.tsx:31`

### 延伸提示
回答时先说“结构级优化”，会更稳。

## 问题 2：为什么首屏没有把工作台也做成懒加载？
### 回答
因为工作台就是主入口，用户一登录就应该直接进入它。之前如果对工作台也懒加载，会在切入主页面时多一次异步等待和 fallback 占位，体验上不够顺。当前项目把工作台作为首屏常驻入口，而把登录、告警、巡检、看板这些非首屏页面做成懒加载。

### 相关知识点
- 懒加载不是越多越好。
- 首屏主路径更适合稳定直出，次级页面更适合懒加载。

### 代码定位
- 工作台直出：`apps/web/src/app/router/index.tsx:83`
- 非首屏懒加载：`apps/web/src/app/router/index.tsx:7`

### 延伸提示
这题最好直接说“主路径优先体验，次级路径优先拆包”。

## 问题 3：哪些页面做了懒加载，为什么选它们？
### 回答
当前懒加载的是 `LoginPage`、`AlarmsPage`、`InspectionsPage`、`DashboardPage`。它们都不是“用户进入系统后必须立刻可用的首屏模块”，并且各自依赖不同的模块资源，所以适合按路由拆分。工作台没有懒加载，因为它是系统的主路径。

### 相关知识点
- 路由懒加载最适合页面级拆分。
- 拆分粒度要结合访问频率和依赖体积。

### 代码定位
- lazy 定义：`apps/web/src/app/router/index.tsx:8`
- Suspense 包裹：`apps/web/src/app/router/index.tsx:72`

### 延伸提示
可以顺带说工作台含 3D 资源，主入口拆得太碎反而会影响主流程体验。

## 问题 4：`manualChunks` 在这个项目里具体解决什么问题？
### 回答
它的作用是把大依赖按功能拆成更稳定的 vendor chunk，比如 React、Ant Design、Three、ECharts、数据层依赖分开。这样业务代码改动时，不会导致所有第三方依赖一起失效；浏览器缓存也更容易命中。它解决的是“构建产物结构”和“缓存稳定性”问题。

### 相关知识点
- 拆包不只是为了更小，也为了更稳定缓存。
- Rollup/Vite 默认会拆包，但手动策略可以更符合项目依赖结构。

### 代码定位
- manualChunks：`apps/web/vite.config.ts:45`
- React chunk：`apps/web/vite.config.ts:82`
- AntD chunk：`apps/web/vite.config.ts:72`
- Three chunk：`apps/web/vite.config.ts:51`
- ECharts chunk：`apps/web/vite.config.ts:61`

### 延伸提示
面试时可以强调“拆包不等于压缩体积，但能改善缓存命中”。

## 问题 5：为什么现在还有大 chunk 警告？
### 回答
因为 `manualChunks` 只是把依赖拆开，不会改变库本身的体积。当前 `three`、`@react-three/*`、`antd` 这些依赖本来就比较大，拆分后虽然更利于缓存和按块加载，但单个 vendor chunk 仍然可能超过 Vite 默认的 500KB 警告阈值。

所以这是“结构优化做了，但库体积仍大”的正常结果，不代表构建失败。

### 相关知识点
- 体积大有两个来源：库本身大、业务打包不合理。
- manualChunks 解决的是第二类问题为主。

### 代码定位
- chunk 分组：`apps/web/vite.config.ts:45`
- 优化报告：`docs/optimization-report.md`

### 延伸提示
面试时可以诚实说：目前仍存在大 chunk 技术债，但已做结构优化。

## 问题 6：ECharts 按需引入是什么意思？
### 回答
不是直接从 ECharts 全量入口把所有图表和组件一次性打进来，而是只注册当前页面会用到的折线图、柱状图、饼图、Grid、Legend、Tooltip 和 CanvasRenderer。这样运行时依赖更精简，也更符合看板页面的实际需求。

### 相关知识点
- 按需引入核心思想是“只注册真正使用的图表能力”。
- 可视化库通常体积较大，适合做这种裁剪。

### 代码定位
- ECharts 按需注册：`apps/web/src/pages/dashboard/DashboardPage.tsx:31`

### 延伸提示
这题是很典型的“能不能具体说按需引入怎么做”的追问点。

## 问题 7：为什么 Query 的缓存和失效策略也算性能优化？
### 回答
因为它减少了重复请求和无效同步成本。比如告警、巡检、看板都通过 Query 管缓存，页面之间切换时不一定每次都重新发请求；mutation 成功后只失效相关 key，不必整页重新加载。这样既减少了请求次数，也让状态更新路径更明确。

### 相关知识点
- 性能优化不只有渲染，也包括请求层和状态层。
- 精准失效比全量重拉更高效。

### 代码定位
- 告警 query：`apps/web/src/features/alarms/queries.ts:40`
- 告警 mutation 失效：`apps/web/src/features/alarms/queries.ts:84`
- 巡检 mutation 失效：`apps/web/src/features/inspections/queries.ts:34`

### 延伸提示
你可以把这题和“为什么不用全局 store 存服务端数据”连起来讲。

## 问题 8：WS + invalidateQueries 也是性能设计吗？
### 回答
是。因为这套设计避免了高频轮询，又避免了把所有 UI 都变成手动 patch 本地缓存的复杂逻辑。WS 只在有变化时通知前端，前端再用 Query 做统一刷新。这样在实时性、代码复杂度和一致性之间做了一个比较平衡的选择。

### 相关知识点
- 实时系统的性能设计不只是“少请求”，还要考虑一致性和维护成本。
- 过度手动 patch cache 可能带来更多状态错误。

### 代码定位
- WS 桥接：`apps/web/src/app/providers/AppProviders.tsx:23`
- Query 失效：`apps/web/src/app/providers/AppProviders.tsx:39`

### 延伸提示
这题适合强调“平衡”和“工程取舍”。

## 问题 9：场景层有哪些已经做的轻量优化？
### 回答
当前场景层做了几件轻量但有效的优化：
1. 标签不是全量渲染，只在 active 的设备上显示。
2. 绘制模式下禁用普通对象交互，减少事件冲突和无效状态切换。
3. 告警脉冲层可以按图层开关关闭。
4. 相机飞行和焦点计算通过 memo/ref 控制，避免不必要重算。

这些不算重型渲染优化，但对交互稳定性和体验有明显帮助。

### 相关知识点
- 交互优化和性能优化在 3D 场景里经常是耦合的。
- 先减少无意义渲染和事件冲突，收益通常很高。

### 代码定位
- 设备标签只在 active 时显示：`apps/web/src/features/scene/components/DeviceLayer.tsx:79`
- draw 模式禁交互：`apps/web/src/features/scene/components/SceneCanvas.tsx:258`
- 焦点计算 memo：`apps/web/src/features/scene/components/SceneCanvas.tsx:223`

### 延伸提示
这题可以承认“还没做实例化/LOD”，但已做交互层收敛。

## 问题 10：如果继续做性能优化，你优先补什么？
### 回答
我会优先补三块：
1. 更细的场景层优化，比如大量对象实例化、LOD、图层更细粒度切换。
2. 生产环境资源策略，比如 gzip/brotli、静态缓存和 chunk 失配兜底。
3. 更真实的量化指标，比如构建产物对比、首屏时序和交互延迟数据。

### 相关知识点
- 性能优化要从“结构级”继续走向“数据级”和“渲染级”。
- 量化比口头描述更有说服力。

### 代码定位
- 构建配置：`apps/web/vite.config.ts`
- 优化文档：`docs/optimization-report.md`

### 延伸提示
这题回答时最好体现“知道下一步，但没夸大当前结果”。