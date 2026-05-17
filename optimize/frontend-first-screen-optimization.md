# PipeOps Workbench 首屏加载链优化记录

## 目标

本次优化只处理前端首屏加载链，不改认证、后端接口、状态管理和业务流程。

优化范围：

- Workspace / SceneCanvas 加载链拆分：让工作台外壳先渲染，Three/R3F 3D 场景后加载。
- 大底图资源治理：用轻量 WebP 替换原 23MB 左右的 `school.png`。

## 修改前检查

执行：

```bash
rg "SceneCanvas|features/scene" apps/web/src
```

关键发现：

- `WorkspacePage` 原先通过 `features/scene` barrel 间接引入 `SceneCanvas`。
- `features/scene/index.ts` 原先导出 `SceneCanvas`，会增加误把 Three 依赖拉进公共加载链的风险。
- `BuildingLayer` 原先引用 `/legacy/texture/school.png`。

## 核心改动

### 1. 路由层懒加载 WorkspacePage

文件：`apps/web/src/app/router/index.tsx`

将 `WorkspacePage` 从静态 import 改为 `React.lazy`：

```tsx
const WorkspacePage = lazy(() =>
  import('../../pages/workspace/WorkspacePage').then((module) => ({ default: module.WorkspacePage })),
);
```

并通过 `WorkspaceRoute` 包一层 `Suspense`，使 `AppShell` 可以先渲染，工作台内容在子路由中加载。

### 2. WorkspacePage 内懒加载 SceneCanvas

文件：`apps/web/src/pages/workspace/WorkspacePage.tsx`

将重型 3D 场景组件改为动态加载：

```tsx
const SceneCanvas = lazy(() =>
  import('../../features/scene/components/SceneCanvas').then((module) => ({ default: module.SceneCanvas })),
);
```

渲染时使用局部 fallback：

```tsx
<Suspense fallback={<SceneCanvasFallback />}>
  <SceneCanvas
    drawMode={drawMode}
    drawPoints={drawPoints}
    pipelines={pipelines}
    devices={devices}
    onCameraReady={setCameraApi}
    onDrawAddPoint={(point) => setDrawPoints((prev) => [...prev, point])}
    onDrawFinish={finishDraw}
  />
</Suspense>
```

这样 Workspace 的工具栏、Card 标题、数据计数等轻量 UI 可以先出现，Three/R3F/Drei 等运行时随后加载。

### 3. 拆掉 scene barrel 中的 SceneCanvas 导出

文件：`apps/web/src/features/scene/index.ts`

移除：

```ts
export * from './components/SceneCanvas';
```

保留轻量导出：

```ts
export * from './queries';
export * from './types';
export * from './hooks/useCameraPresets';
export * from './components/SceneToolbar';
export * from './components/SelectedEntityPanel';
```

目的：避免非 3D 页面或外壳组件通过 barrel import 间接拉入 SceneCanvas 和 Three 依赖。

### 4. AppShell 改为直接导入轻量模块

文件：`apps/web/src/app/layout/AppShell.tsx`

改动后：

```ts
import { SelectedEntityPanel } from '../../features/scene/components/SelectedEntityPanel';
import { useCreateDeviceMutation, useCreatePipelineMutation, usePipelinesQuery } from '../../features/scene/queries';
```

不再通过 `../../features/scene` 统一入口导入，降低公共加载链误拉重依赖的风险。

### 5. school.png 替换为 school.webp

文件：`apps/web/src/features/scene/components/BuildingLayer.tsx`

```ts
const groundTexture = useTexture('/legacy/texture/school.webp');
```

资源变化：

```text
原 school.png: 约 23,076.1 KiB
新 school.webp: 约 246.4 KiB
```

`school.webp` 信息：

```text
WebP VP8, 2048x1460, 约 246.4 KiB
```

## 构建验证

执行：

```bash
pnpm --filter @pipeops/web build
```

结果：通过。

构建摘要：

```text
Vite 构建耗时: 6.59s
总命令耗时: 9.18s
模块数: 2837
```

主要产物：

```text
index                         17.4 KiB raw / 5.7 KiB gzip
WorkspacePage                  5.4 KiB raw / 2.7 KiB gzip
SceneCanvas                    8.6 KiB raw / 3.5 KiB gzip
vendor-three-core            707.6 KiB raw / 181.3 KiB gzip
vendor-three-react           188.9 KiB raw / 59.4 KiB gzip
vendor-antd                  669.8 KiB raw / 206.4 KiB gzip
school.webp                  246.4 KiB raw
```

构建后的 `index.html` 不再预加载 Three/AntD 等 vendor chunk：

```html
<script type="module" crossorigin src="/assets/index-B_Lxdwm0.js"></script>
```

这说明首 HTML 加载链已明显收窄。

## 体积对比

优化前：

```text
dist 总体积: 25,930.9 KiB raw
JS 总体积: 2,517.4 KiB raw / 766.3 KiB gzip
最大资源: school.png 23,076.1 KiB
```

优化后：

```text
dist 总体积: 3,100.3 KiB raw
JS 总体积: 2,517.0 KiB raw / 767.3 KiB gzip
最大静态图片: school.webp 246.4 KiB
```

说明：JS 总体积基本没变，因为功能没有删；优化重点是改变加载链，让 Three 场景和页面 chunk 延后加载，同时治理 23MB 大底图。

## Lighthouse 复测

测试方式：

- 使用 `pnpm --filter @pipeops/web preview --port 5173` 预览当前构建产物。
- 使用 refresh cookie 保持登录态后访问 `/workspace`。
- 选择 5173 是因为后端 CORS 白名单已允许 `http://localhost:5173`。

优化前冷启动 `/workspace`：

```text
Performance: 47
FCP: 11.7s
LCP: 12.7s
TBT: 350ms
CLS: 0
Total size: 2,035 KiB
```

优化后冷启动 `/workspace`：

```text
Performance: 83
FCP: 1.8s
LCP: 3.9s
TBT: 220ms
CLS: 0
Total size: 651 KiB
```

关键改善：

```text
FCP: 11.7s -> 1.8s
LCP: 12.7s -> 3.9s
Total size: 2,035 KiB -> 651 KiB
Performance: 47 -> 83
```

## 当前仍存在的瓶颈

这次没有继续做深度重构，因此仍有以下问题：

- `vendor-three-core` 和 `vendor-antd` 仍然较大，但已经不再随 `index.html` 首链直接 preload。
- 进入 `/workspace` 后仍需要加载 Three/R3F，因为 3D 场景是工作台核心功能。
- Lighthouse 仍提示 unused JS，主要来自 Three 和 AntD 的库级体积，后续可考虑更细粒度组件拆分或替换部分 UI 组件。
- 管线数量提升到 166 后，后续如果继续扩容，`tubeGeometry` 数量会成为渲染侧压力点，可进一步考虑合批、LOD 或按视野加载。

## 结论

本次优化满足目标：

- 未改后端接口。
- 未改认证流程。
- 未改 Zustand / React Query 状态管理。
- 未改 WebSocket 逻辑。
- 保留管线、设备、告警联动功能。
- Workspace 外壳和轻量 UI 先渲染。
- SceneCanvas / Three / R3F 后加载。
- 23MB PNG 已替换为约 246KB WebP。
- 构建通过，`/workspace` 可正常进入。
