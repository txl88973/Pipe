# 04 3D 场景与交互

## 问题 1：为什么这里选 React Three Fiber，而不是直接写 Three.js？
### 回答
因为整个前端项目本身是 React 应用，R3F 能把 Three.js 场景纳入 React 组件体系。这样管线图层、设备图层、告警层、相机控制器都可以以组件形式组织，状态联动也能直接和 React 生态结合，比如用 Zustand 控制选中对象、用 props 控制图层开关。

直接写 Three.js 也能做，但会更偏命令式，和当前 React 项目的状态流和组件边界不太一致。

### 相关知识点
- Three.js 是底层 3D 引擎，R3F 是 React 封装层。
- R3F 优势在于声明式组件化和状态联动。
- 当项目以 React 为主时，R3F 通常更容易维护。

### 代码定位
- 场景容器：`apps/web/src/features/scene/components/SceneCanvas.tsx:16`
- 管线图层：`apps/web/src/features/scene/components/PipelineLayer.tsx:9`
- 设备图层：`apps/web/src/features/scene/components/DeviceLayer.tsx:6`

### 延伸提示
不要说“R3F 比 Three.js 更高级”，要说“它更适合当前 React 项目的组织方式”。

## 问题 2：管线和设备在场景里是怎么渲染的？
### 回答
设备是点位型对象，先把经纬度位置投影到场景坐标，再用球体 mesh 表示，并根据状态决定颜色。管线是折线型对象，先把一串经纬度点投影成场景坐标，再用 `CatmullRomCurve3 + tubeGeometry` 生成有厚度的三维管体。

两者最大的差别在于：设备是单点渲染，管线是路径渲染。

### 相关知识点
- 点位类对象适合 sphere / sprite 等表现形式。
- 线路类对象适合 line / tubeGeometry。
- 经纬度数据通常不能直接拿来当场景坐标，需要投影。

### 代码定位
- 设备投影：`apps/web/src/features/scene/components/DeviceLayer.tsx:35`
- 管线投影：`apps/web/src/features/scene/components/PipelineLayer.tsx:68`
- 坐标适配器：`apps/web/src/features/scene/adapters/coordinate.ts`

### 延伸提示
这题回答时最好把“真实坐标 -> 场景坐标”说出来。

## 问题 3：点击一个对象后，右侧详情是怎么联动出来的？
### 回答
点击管线或设备后，图层组件会把 `{ type, id }` 写进 `selectedEntity`，并把 `detailDrawerOpen` 设为 `true`。右侧 `SelectedEntityPanel` 监听这两个状态，然后根据 `selectedEntity.type` 决定是发管线详情请求还是设备详情请求，最终渲染详情。

也就是说，点击并不是直接把详情数据塞进面板，而是先写 UI 状态，再由面板按类型发请求。

### 相关知识点
- 这是典型的“选中态驱动详情查询”。
- 好处是联动清晰，详情面板不依赖具体图层实现。

### 代码定位
- 管线点击：`apps/web/src/features/scene/components/PipelineLayer.tsx:112`
- 设备点击：`apps/web/src/features/scene/components/DeviceLayer.tsx:66`
- 详情面板读取状态：`apps/web/src/features/scene/components/SelectedEntityPanel.tsx:15`
- 详情查询分流：`apps/web/src/features/scene/components/SelectedEntityPanel.tsx:19`

### 延伸提示
这题经常会追问“为什么不用直接把详情对象放 store”。答案是详情属于服务端状态，应该交给 Query。

## 问题 4：hover、高亮、选中这几种状态是怎么区分的？
### 回答
hover 表示鼠标临时悬浮到对象上，主要用于即时视觉反馈，比如设备浮层标签或管线高亮；selected 表示用户明确点击选中的对象，用于驱动详情面板和相机聚焦；高亮告警是业务语义层的高亮，表示当前关注的告警对象，不一定来自鼠标。

所以这三种状态虽然都和“高亮”有关，但来源不同：hover 来自鼠标，selected 来自点击，高亮告警来自业务事件。

### 相关知识点
- 交互状态最好按语义拆开，不要全部用一个 `activeId` 代替。
- hover 生命周期很短，selected 生命周期更长。

### 代码定位
- UI state：`apps/web/src/app/store/uiStore.ts:27`
- 管线 hover/selected：`apps/web/src/features/scene/components/PipelineLayer.tsx:62`
- 设备 hover/selected：`apps/web/src/features/scene/components/DeviceLayer.tsx:38`
- 高亮告警：`apps/web/src/app/providers/AppProviders.tsx:42`

### 延伸提示
这题能很好地体现你对交互状态建模的理解。

## 问题 5：搜索飞行定位是怎么做的？
### 回答
工作台页先把管线和设备统一转换成搜索选项，用户在工具栏选择一个对象后，会写入 `selectedEntity` 并打开详情抽屉。`SceneCanvas` 内部根据 `selectedEntity` 计算一个聚焦目标点，再交给相机控制器平滑飞行到该点。

也就是说，搜索本身不直接控制 camera，而是通过“选中对象 -> 计算焦点 -> 相机飞行”这条链路实现。

### 相关知识点
- 搜索和点击最好复用同一套选中逻辑。
- 统一交互入口能减少重复状态和分支。

### 代码定位
- 搜索选项组装：`apps/web/src/pages/workspace/WorkspacePage.tsx:74`
- 选中对象：`apps/web/src/pages/workspace/WorkspacePage.tsx:147`
- 聚焦点计算：`apps/web/src/features/scene/components/SceneCanvas.tsx:171`
- 相机飞行：`apps/web/src/features/scene/components/SceneCanvas.tsx:60`

### 延伸提示
这题回答时强调“不要让搜索和点击两套逻辑分叉”。

## 问题 6：图层开关是怎么控制场景的？
### 回答
图层开关存在 Zustand 的 `layerVisibility` 里。工具栏里的 `Switch` 改变某个 layer 的布尔值，`SceneCanvas` 根据这个状态决定是否渲染管线图层、设备图层和告警脉冲图层。

这是一种很直接的声明式控制：状态变了，组件是否渲染就跟着变。

### 相关知识点
- 显隐控制适合做成本地 UI state。
- 不必每次重新请求数据，直接控制图层渲染即可。

### 代码定位
- 图层开关：`apps/web/src/features/scene/components/SceneToolbar.tsx:48`
- UI store：`apps/web/src/app/store/uiStore.ts:32`
- 条件渲染图层：`apps/web/src/features/scene/components/SceneCanvas.tsx:258`

### 延伸提示
如果面试官追问性能，可以补充“当前是组件级显隐，不是更深的对象级优化”。

## 问题 7：场景绘制新增管线是怎么做的？
### 回答
当管理员点击“绘制新增管线”后，工作台进入 `drawMode`。这时场景里会启用一块透明拾取平面，左键点击会往 `drawPoints` 里加一个场景点，右键结束绘制。结束后弹出表单，用户补充名称、类型、管径、材质，提交时把场景点反投影回真实经纬度，再调用创建管线接口。

这说明新增管线有两套能力：一套是右侧表单直接新增，一套是场景交互新增。

### 相关知识点
- 绘制模式本质上是把 Canvas 交互切换成“加点工具”。
- 场景点和真实经纬度要双向转换。
- draw 模式要禁用普通对象交互，避免事件冲突。

### 代码定位
- 进入绘制模式：`apps/web/src/pages/workspace/WorkspacePage.tsx:91`
- 透明拾取平面：`apps/web/src/features/scene/components/SceneCanvas.tsx:123`
- 绘制预览：`apps/web/src/features/scene/components/SceneCanvas.tsx:103`
- 提交创建：`apps/web/src/pages/workspace/WorkspacePage.tsx:120`

### 延伸提示
这题是 3D 交互亮点，建议重点准备。

## 问题 8：数据库里存的是真实经纬度还是场景坐标？
### 回答
数据库里存的是业务真实坐标，也就是经纬度和高程。场景坐标只是渲染时的投影结果，用于 Three.js 场景显示。新增管线时也是先在场景里采点，再通过反投影还原成真实经纬度后再入库。

如果把场景坐标直接入库，会把渲染层和业务数据层耦死，后期换投影或换场景比例会很麻烦。

### 相关知识点
- 场景坐标是视图层数据，真实坐标是业务层数据。
- 视图层应尽量可替换，业务数据应尽量稳定。

### 代码定位
- 投影：`apps/web/src/features/scene/adapters/coordinate.ts`
- 反投影：`apps/web/src/pages/workspace/WorkspacePage.tsx:126`
- 管线 points：`apps/server/src/modules/pipelines/routes.ts:20`

### 延伸提示
这题很容易被问住，要直接说“入库是真实经纬度，场景里做转换”。

## 问题 9：场景交互里最容易出 bug 的地方是什么？
### 回答
最容易出 bug 的有两类：
1. 事件冒泡冲突，比如点击对象后事件继续冒泡到 Canvas，触发 `onPointerMissed` 导致选中态被清掉。
2. 坐标转换链路，比如绘制时看起来点对了，但反投影后入库位置偏了。

另外，draw 模式和普通点击模式共存时，也很容易因为交互状态没有切干净而出问题。

### 相关知识点
- 3D 交互里事件传播比普通 DOM 更容易让人忽略。
- 坐标系统的 bug 往往肉眼难发现，但业务影响大。

### 代码定位
- 设备 stopPropagation：`apps/web/src/features/scene/components/DeviceLayer.tsx:54`
- 管线 stopPropagation：`apps/web/src/features/scene/components/PipelineLayer.tsx:100`
- Canvas miss 处理：`apps/web/src/features/scene/components/SceneCanvas.tsx:241`

### 延伸提示
这题回答时很适合体现你真实踩过坑。

## 问题 10：如果继续迭代 3D 场景，你下一步会做什么？
### 回答
我会优先做三件事：
1. 更深的渲染优化，比如大量对象的实例化和更细粒度的可见性控制。
2. 更丰富的空间工具，比如框选、区域过滤、对象类别聚焦。
3. 更完整的场景编辑体验，比如管线编辑、撤销重做和辅助吸附。

但在当前版本里，我刻意把范围控制在“展示、联动、绘制新增”这条主链路，没有继续扩散到重型 GIS 编辑器。

### 相关知识点
- 场景系统很容易越做越大，范围控制很重要。
- 面试时要体现你知道扩展方向，但不会把 scope 吹太大。

### 代码定位
- 场景主页面：`apps/web/src/pages/workspace/WorkspacePage.tsx`
- 场景主容器：`apps/web/src/features/scene/components/SceneCanvas.tsx`

### 延伸提示
这题最好答得“知道方向，但不过度承诺”。