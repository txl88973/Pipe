# Day 3 下午：工作台与 3D 场景主交互笔记

## 1. 阅读目标

这半天只要吃透 3 件事：

- 工作台页面是如何把业务数据交给 3D 场景的
- 3D 场景如何把“点击/搜索/绘制”回传成业务动作
- 状态边界如何避免“图层状态、详情状态、服务端数据”打架

---

## 2. 文件定位（先建立地图）

| 文件 | 角色 | 你重点看什么 |
| --- | --- | --- |
| `apps/web/src/app/layout/AppShell.tsx` | 全局壳子 + 右侧操作区 | 表单新增管线/设备、角色裁剪、`SelectedEntityPanel` 挂载 |
| `apps/web/src/pages/workspace/WorkspacePage.tsx` | 工作台编排层 | 查询数据、绘制模式状态、把事件传给 `SceneCanvas` |
| `apps/web/src/features/scene/components/SceneCanvas.tsx` | 3D 主容器 | 相机控制、图层组合、绘制拾取平面 |
| `apps/web/src/features/scene/components/SceneToolbar.tsx` | 场景工具栏 | 图层显隐、搜索、视角切换、绘制入口 |
| `apps/web/src/features/scene/components/PipelineLayer.tsx` | 管线图层 | 经纬度折线 -> 三维管体、流动材质、点击选中 |
| `apps/web/src/features/scene/components/DeviceLayer.tsx` | 设备图层 | 设备点渲染、hover 标签、点击详情 |
| `apps/web/src/features/scene/components/AlarmPulseLayer.tsx` | 告警动态层 | open 告警 -> 场景脉冲锚点、高亮联动 |
| `apps/web/src/features/scene/components/SelectedEntityPanel.tsx` | 右侧详情面板 | 根据 `selectedEntity` 分流请求详情 |

---

## 3. 主链路（从页面到场景）

### 3.1 首次进入工作台

1. `WorkspacePage` 启动查询：`usePipelinesQuery` + `useDevicesQuery`。
2. 查询结果转换成 `searchOptions`，交给 `SceneToolbar`。
3. 同一批 `pipelines/devices` 数据交给 `SceneCanvas`。
4. `SceneCanvas` 再把数据分发给 `PipelineLayer`、`DeviceLayer`、`AlarmPulseLayer`。
5. `SceneCanvas` 暴露 `onCameraReady`，让页面拿到相机 API（默认视角/顶视图）。

关键入口：
- `apps/web/src/pages/workspace/WorkspacePage.tsx:51`
- `apps/web/src/features/scene/components/SceneCanvas.tsx:209`

### 3.2 场景对象点击 -> 右侧详情

1. 用户点击管线或设备。
2. `PipelineLayer` / `DeviceLayer` 写入 `uiStore.selectedEntity`。
3. 同时写 `uiStore.detailDrawerOpen = true`。
4. `SelectedEntityPanel` 读到 selectedEntity 后触发详情 query。
5. 渲染 `PipelineDetail` 或 `DeviceDetail`。

关键入口：
- `apps/web/src/features/scene/components/PipelineLayer.tsx:145`
- `apps/web/src/features/scene/components/DeviceLayer.tsx:25`
- `apps/web/src/features/scene/components/SelectedEntityPanel.tsx:14`

### 3.3 搜索定位 -> 相机聚焦

1. 在 `SceneToolbar` 选择 `pipeline:<id>` 或 `device:<id>`。
2. `WorkspacePage` 的 `onSearchSelect` 写 `selectedEntity` 并打开详情。
3. `SceneCanvas` 的 `resolveFocusTarget` 根据实体类型算目标点。
4. `SceneCameraController` 监听 `focusTarget`，执行平滑飞行。

关键入口：
- `apps/web/src/features/scene/components/SceneToolbar.tsx:32`
- `apps/web/src/features/scene/components/SceneCanvas.tsx:172`
- `apps/web/src/features/scene/components/SceneCanvas.tsx:31`

### 3.4 绘制新增管线（左键加点/右键结束）

1. `WorkspacePage.startDrawMode` 打开绘制模式。
2. `SceneCanvas.DrawPlane` 仅在 `drawMode=true` 时接收鼠标事件。
3. 左键：`onDrawAddPoint` 追加场景点；右键：`onDrawFinish`。
4. `WorkspacePage.finishDraw` 检查至少 2 点后弹出提交表单。
5. `submitCreatedPipeline` 将场景坐标 `unprojectScenePoint` 回真实经纬度。
6. 调用 `createPipelineMutation`，创建后退出绘制并清理临时点。

关键入口：
- `apps/web/src/pages/workspace/WorkspacePage.tsx:92`
- `apps/web/src/features/scene/components/SceneCanvas.tsx:130`
- `apps/web/src/pages/workspace/WorkspacePage.tsx:111`
- `apps/web/src/pages/workspace/WorkspacePage.tsx:121`

---

## 4. 全局壳子中的“另一套新增入口”

`AppShell` 右侧操作区还有两类动作：

- 表单新增管线：`submitPipeline`，通过文本点位解析 `parsePipelinePoints`。
- 表单新增设备：`submitDevice`，直接填写 `lng/lat/alt`。

这和场景绘制新增不是重复，而是两种录入路径：

- 绘制新增：适合“在图上点选走向”
- 表单新增：适合“已有精确点位数据”

关键入口：
- `apps/web/src/app/layout/AppShell.tsx:76`
- `apps/web/src/app/layout/AppShell.tsx:173`
- `apps/web/src/app/layout/AppShell.tsx:198`

---

## 5. 坐标体系（非常关键）

这个模块同时存在两套坐标：

- 业务坐标：真实经纬度 + 高程（数据库保存这一套）
- 场景坐标：Three.js 渲染坐标（只用于显示和交互）

转换方向：

- 渲染时：`projectLngLat / projectLngLatLine`（业务 -> 场景）
- 绘制提交时：`unprojectScenePoint`（场景 -> 业务）

这就是“能在场景里画线，同时数据库仍保持真实经纬度”的原因。

---

## 6. 状态边界（本页必须背下来）

### 6.1 TanStack Query（服务端状态）

- `pipelines`、`devices`、`alarms`、详情数据
- 特点：可失效、可重拉、可一致

### 6.2 Zustand `uiStore`（交互状态）

- `selectedEntity`
- `hoveredEntity`
- `highlightedAlarmId`
- `layerVisibility`
- `detailDrawerOpen`

### 6.3 组件局部 state（临时状态）

- `drawMode`
- `drawPoints`
- `createModalOpen`
- `searchValue`

原则：服务端数据不要塞进 `uiStore`，UI 临时态不要塞进 Query。

---

## 7. 交互冲突是怎么避免的

### 7.1 绘制模式下为何禁用对象交互

`SceneCanvas` 在绘制模式会把 `interactive` 传为 `false` 给 `PipelineLayer/DeviceLayer`，防止“加点时误点对象”。

### 7.2 为什么大量 `event.stopPropagation()`

场景里有层级事件冒泡。

- 不阻止冒泡会触发 `Canvas.onPointerMissed`
- 结果是你刚选中对象，下一层又把它清掉

所以每个对象层都显式阻断冒泡。

---

## 8. 告警脉冲层的联动意义

`AlarmPulseLayer` 做的是“场景态提示”，不是详情数据源。

- 数据源：`useAlarmsQuery({ status: 'open' })`
- 渲染：脉冲圈扩散动画
- 联动：`highlightedAlarmId` 决定某条脉冲是否强化

它让用户在场景里第一眼看到风险热点，再进入详情处理。

关键入口：
- `apps/web/src/features/scene/components/AlarmPulseLayer.tsx:64`

---

## 9. 你可以现场验证的 8 个检查点

1. 切换图层开关后，管线/设备/脉冲是否即时显隐。
2. 点击管线后，右侧详情是否出现并且字段正确。
3. 点击设备后，详情是否切换成设备模型。
4. 使用搜索定位后，相机是否平滑飞行到目标附近。
5. 开启绘制模式后，左键是否持续加点。
6. 右键结束时，不满 2 点是否提示。
7. 提交绘制后，是否新增成功并退出绘制模式。
8. 模拟新告警后，脉冲是否新增并可高亮。

---

## 10. Day 3 下午半天产出模板（你可直接填）

### 10.1 我理解的场景主链路（6~8 句话）

- `WorkspacePage` 是编排层，负责把 Query 数据和 UI 状态组装后交给 `SceneCanvas`。
- `SceneCanvas` 是渲染与交互总线，内部按图层拆分业务对象。
- `PipelineLayer/DeviceLayer` 只做渲染与选中回传，不做接口请求。
- `SelectedEntityPanel` 读取 `selectedEntity` 后才发详情请求。
- `SceneToolbar` 触发图层显隐、搜索定位、绘制入口。
- 绘制管线的数据闭环是：场景点 -> 反投影 -> POST -> Query 刷新。

### 10.2 我记录的 3 个风险点

- 坐标转换参数若改动，场景与数据库坐标会错位。
- 绘制模式与对象交互同时开启会导致事件冲突。
- 如果把服务端列表放进 `uiStore`，会与 Query 缓存冲突。

### 10.3 我想做但暂不改的 2 个优化

- 搜索定位后自动闪烁目标对象 2 秒，增强反馈。
- 绘制线段支持撤销上一个点（Ctrl+Z 或按钮）。

