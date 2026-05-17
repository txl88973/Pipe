# 3D 场景压测与运行时优化记录

## 背景

上一阶段已经完成首屏加载链治理：`WorkspacePage` 只负责轻量外壳，`SceneCanvas` 通过 `React.lazy + Suspense` 延后加载，建筑底图从 23MB 级 PNG 替换为轻量 WebP。本阶段不继续优化首屏包体积，而是针对进入 3D 场景后的运行时渲染压力做优化。

当前主要压力来自：

- 800 条管道使用 `TubeGeometry`，三角面数量高；
- 每条管道独立 mesh，draw call 多；
- 500 个设备原来每个设备一个 mesh，设备 draw call 可被合并；
- 坐标投影、`Vector3`、中心点等计算原来散在渲染组件中，不利于控制重算边界。

## 数据规模

- 管道：800
- 设备：500
- 设备分组：按 `type-status-alarmState` 分为 16 组，因此设备层可从约 500 个 mesh 降到约 16 个 `InstancedMesh`。

## 为什么要先做性能基线

如果直接改 LOD 或 InstancedMesh，很难判断优化到底来自哪里。先采集基线可以明确：

- 优化前 draw calls 和 triangles 的量级；
- 旋转、缩放、远距离视角下是否有明显波动；
- 优化后是降低了 CPU 提交压力、GPU 几何压力，还是只是视觉上感觉更顺。

本次统计使用开发态轻量日志组件 `RenderStatsLogger`，只在 `import.meta.env.DEV` 且 URL 带 `?sceneStats=1` 时启用，不渲染 UI，不改变业务流程。

统计方式：

- 启动 `pnpm --filter @pipeops/web dev --host 127.0.0.1`；
- 使用 Chrome DevTools Protocol 打开 `http://localhost:5173/workspace?sceneStats=1`；
- 每 2 秒通过 `console.table` 和 `[scene-stats]` 输出渲染指标；
- 浏览器环境为 headless Chrome + SwiftShader，绝对 FPS 偏低，适合作为同环境前后对比，不等同于用户真实 GPU 表现。

## 优化前性能基线

| 场景 | FPS | Avg frame ms | Draw calls | Triangles | Geometries | Textures | JS heap MB | 备注 |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| 初始稳定 | 5.53 | 181.05 | 525 | 474,664 | 525 | 7 | 110.42 | 等待场景稳定后采样 |
| 旋转/缩放 | 4.05 | 262.64 | 713 | 622,033 | 1,286 | 7 | 136.95 | 脚本模拟拖拽旋转和滚轮缩放 |
| 远距离视角 | 2.47 | 405.04 | 1,398 | 1,197,456 | 1,450 | 7 | 123.00 | 点击顶视图后采样 |

## 优化方案

### 场景数据预处理

新增文件：`apps/web/src/features/scene/runtime/prepareSceneData.ts`

预处理输出：

- 管道 `RenderPipeline`：`vectorPoints`、`center`、`bbox`、`length`、`lodLevel`、`radius`、`segments`、`isAlarm`；
- 设备 `RenderDevice`：`position`、`type`、`status`、`isAlarm`；
- `pipelineById` 和 `deviceById`：用于选中对象聚焦和告警定位。

这么做的原因：

- 经纬度投影、`Vector3` 构造、bbox、中心点、长度都不是每次 render 都应该重复做的事情；
- 这些数据只依赖后端返回的 `pipelines/devices`，所以放在 `SceneCanvas` 内部用 `useMemo` 绑定接口数据变化；
- `WorkspacePage` 仍然不静态引入 `three`、R3F 或 Drei，避免破坏上一阶段首屏 lazy 成果；
- 该 runtime 模块不从 `features/scene/index.ts` 导出，防止 AppShell 或页面通过 barrel 间接把 Three 依赖拉进首屏链路。

核心代码：

```ts
const preparedSceneData = useMemo(() => prepareSceneData(pipelines, devices), [pipelines, devices]);

const focusTarget = useMemo(
  () => resolveFocusTarget(selectedEntity, preparedSceneData),
  [selectedEntity, preparedSceneData],
);
```

### 管道轻量 LOD

修改文件：`apps/web/src/features/scene/components/PipelineLayer.tsx`

管道没有使用 `InstancedMesh`，原因是每条管道路径不同，`TubeGeometry` 的曲线和顶点数据也不同，不是“同一个 geometry 在不同位置复制”。强行 instancing 会让路径表达、拾取和高亮都变复杂，收益不稳定。

LOD 阈值：

```ts
const PIPE_TUBE_DISTANCE = 450;
const PIPE_BRANCH_LINE_DISTANCE = 850;
const PIPE_MAIN_LINE_DISTANCE = 1600;
```

显示策略：

| 距离 | main 管道 | branch 管道 | 告警/选中管道 |
|---|---|---|---|
| 近距离 `<= 450` | Tube | Tube | Tube |
| 中距离 `<= 850` | Tube | Line | Line 或 Tube |
| 远距离 `<= 1600` | Line | 隐藏 | Line |
| 更远 | 默认隐藏，告警/选中保留 Line | 隐藏 | Line |

实现要点：

- Tube 和 Line 同时存在，通过 `ref.visible` 切换；
- LOD 判断集中在 `PipelineLayer` 的一个 `useFrame` 里，每约 200ms 更新一次；
- 不为每条管道创建独立 `useFrame`；
- 流动纹理动画也集中在父层 `useFrame` 里更新；
- 保留原有 hover、selected、点击打开详情抽屉能力；
- TubeGeometry 的径向分段从固定 20 降为 main 12、branch 8，管道段数也由预处理控制。

核心代码：

```ts
useFrame(({ camera }, delta) => {
  runtimeRefs.current.forEach((runtimeRef) => {
    if (runtimeRef.material?.map) {
      const flowSpeed = runtimeRef.pipeline.raw.type === 'gas' ? 0.81 : 0.57;
      runtimeRef.material.map.offset.x -= delta * flowSpeed;
    }
  });

  lodElapsed.current += delta;
  if (lodElapsed.current < 0.2) return;
  lodElapsed.current = 0;

  runtimeRefs.current.forEach((runtimeRef) => {
    const distance = camera.position.distanceTo(runtimeRef.pipeline.center);
    const visibility = resolvePipelineVisibility(runtimeRef.pipeline, distance, isActive);
    if (runtimeRef.tube) runtimeRef.tube.visible = visibility.tube;
    if (runtimeRef.line) runtimeRef.line.visible = visibility.line;
  });
});
```

当前边界：

- 因为 Tube 和 Line 同时创建，`geometries` 不一定下降，甚至远距离可能上升；
- 主要收益体现在远距离和 branch 降级时的 `draw calls` 与 `triangles`；
- 这不是城市级瓦片系统，也不是 3D Tiles。

### 设备 InstancedMesh

修改文件：`apps/web/src/features/scene/components/DeviceLayer.tsx`

设备适合 `InstancedMesh`，因为设备形状高度重复，主要差异是位置、类型和状态。

分组规则：

```ts
groupKey = `${device.type}-${device.status}-${device.isAlarm ? 'alarm' : 'normal'}`;
```

渲染方式：

- 每组一个 `instancedMesh`；
- 每组共享 `sphereGeometry` 和 `meshStandardMaterial`；
- 通过 `setMatrixAt(index, matrix)` 写入每个设备的位置和缩放；
- 点击时通过 `event.instanceId` 找回业务设备。

核心代码：

```ts
const device = group.devices[event.instanceId];
setSelectedEntity({ type: 'device', id: device.id });
setDetailDrawerOpen(true);
```

选中和悬浮处理：

- 普通设备继续由 `InstancedMesh` 批量绘制；
- 当前 hover/selected 设备额外渲染一个单独 overlay mesh 和 `Html` 标签；
- 不为了选中态频繁重写所有 `instanceColor`，避免把交互状态变成大批量 GPU buffer 更新。

当前边界：

- hover 只保留基础效果，没有引入 GPU picking 或自定义 shader；
- 如果未来设备模型变复杂，可以按模型类型进一步分组或引入低模资产。

## 优化后性能结果

| 场景 | FPS | Avg frame ms | Draw calls | Triangles | Geometries | Textures | JS heap MB | 备注 |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| 初始稳定 | 9.03 | 110.75 | 244 | 216,712 | 518 | 7 | 104.97 | 设备 InstancedMesh + branch 管线 Line 化后采样 |
| 旋转/缩放 | 7.69 | 131.19 | 253 | 209,855 | 1,263 | 7 | 121.17 | 同样脚本模拟拖拽旋转和缩放 |
| 远距离视角 | 12.98 | 77.00 | 147 | 136,952 | 1,615 | 7 | 102.00 | 顶视图下 LOD 收益最明显 |

## 优化前后对比

| 指标 | 优化前 | 优化后 | 变化说明 |
|---|---:|---:|---|
| 初始稳定 FPS | 5.53 | 9.03 | 同环境提升约 63%，主要来自设备合批和管道分段降低 |
| 初始稳定 draw calls | 525 | 244 | 下降约 54%，设备从 500 个 mesh 合并为少量 instanced groups |
| 初始稳定 triangles | 474,664 | 216,712 | 下降约 54%，TubeGeometry 分段减少，branch 管道降级 |
| 远距离 draw calls | 1,398 | 147 | 下降约 89%，远距离 branch 隐藏、main 管道 Line 化 |
| 远距离 triangles | 1,197,456 | 136,952 | 下降约 89%，远距离不再渲染大量 TubeGeometry |
| 远距离 FPS | 2.47 | 12.98 | 同环境提升约 425%，LOD 在远距离收益最大 |

## 结论

本次优化对 3D 运行时有效：

- 设备层从“每设备一个 mesh”改为“按类型/状态分组的 InstancedMesh”，显著降低设备 draw call；
- 管道层保留近距离 Tube 视觉效果，中远距离按 main/branch 降级到 Line 或隐藏，显著降低远距离 triangles；
- 预处理层把投影、中心点、bbox、长度等计算从渲染组件中收敛出来，减少重复计算和逻辑散落。

没有明显改善或需要解释的点：

- JS bundle 体积不会明显下降，因为 Three/R3F 功能仍然存在，本阶段优化的是运行时渲染；
- `geometries` 不一定下降，因为管道 LOD 同时保留 Tube 和 Line 几何体，通过 `visible` 切换换取交互稳定和实现简单；
- headless Chrome + SwiftShader 的 FPS 绝对值较低，面试中应强调这是同环境前后对比，不代表真实 GPU 用户表现。

## 当前边界

- 当前不是城市级 3D Tiles；
- 管道没有使用 InstancedMesh，因为路径不同；
- 设备使用 InstancedMesh，因为形状重复；
- LOD 主要在远距离视角收益更明显；
- 近距离仍保留 TubeGeometry 以保证视觉效果；
- 仍没有做 Web Worker、GPU Picking、复杂 shader 或瓦片化加载；
- 如果数据规模继续扩大到数万对象，需要进一步考虑空间索引、分块加载、合批线段或瓦片系统。

## 面试可讲点

- 我先用 `gl.info` 做了基线统计，而不是凭感觉优化；
- 管道和设备采用不同策略：管道路径不同，不适合 instancing；设备形状重复，适合 InstancedMesh；
- 管道 LOD 按相机距离和 main/branch 分层，远距离优先降低 TubeGeometry 的三角面压力；
- LOD 使用 `ref.visible` 切换，没有在每帧 `setState`，避免 React 重渲染；
- 选中设备没有重写全量 instance color，而是额外画一个 overlay，交互成本更可控；
- 预处理模块只在 SceneCanvas runtime 内部使用，不从 light barrel 导出，避免破坏首屏 lazy 分包。

## 本机 Chrome 硬件加速复测

复测时间：2026-05-17。

这组数据来自正常 Chrome 窗口，通过 Chrome DevTools MCP 打开 `http://localhost:5173/workspace?sceneStats=1` 采集，不使用 headless Chrome，也不使用 SwiftShader。复测前需要通过 `chrome://gpu` 确认 WebGL / WebGL2 为 Hardware accelerated；本次 `chrome://gpu` 显示 WebGL 为 Hardware accelerated，页面内 WebGL 和 WebGL2 renderer 均为 `ANGLE (Intel, Mesa Intel(R) Graphics (RPL-S), OpenGL 4.6)`。

和 headless SwiftShader 数据不同，这组更接近真实用户环境。FPS 会受到显示器刷新率、窗口焦点、系统负载和当前 GPU 调度影响，因此更适合说明真实窗口下的量级，而不是和 SwiftShader 绝对值直接对齐。

统计口径：

- `RenderStatsLogger` 每 2 秒输出一次 `[scene-stats]`；
- 初始稳定：进入页面后等待 10 秒，取 5 条 `[scene-stats]` 均值；
- 旋转/缩放：脚本模拟 canvas 鼠标拖拽和滚轮缩放 10 秒，取 5 条 `[scene-stats]` 均值；
- 远距离视角：点击顶视图并等待进入稳定远距离 LOD 后，再等待 5 秒，取 3 条 `[scene-stats]` 均值。

| 场景 | FPS | Avg frame ms | Draw calls | Triangles | Geometries | Textures | JS heap MB | 备注 |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| 初始稳定 | 60.8 | 16.46 | 244 | 216,712 | 518 | 7 | 102.4 | 正常 Chrome 窗口，10 秒稳定采样 |
| 旋转/缩放 | 26.0 | 41.59 | 231 | 206,687 | 1,366 | 7 | 217.8 | 模拟鼠标拖拽和滚轮缩放 10 秒 |
| 远距离视角 | 60.7 | 16.46 | 141 | 136,740 | 1,526 | 7 | 100.8 | 顶视图稳定后等待 5 秒采样 |
