# 前端优化报告（阶段一）

更新时间：2026-03-16

## 1. 优化背景

在看板接入后，前端构建出现明显的大包问题，具体表现：

- `index` 主包过大
- 首屏解析压力高
- 页面刷新体感有“重复 loading”问题
- 构建告警中出现多个 >500KB chunk

目标是先完成“可演示级优化”而不是一次性做完所有极限优化。

---

## 2. 本阶段识别的问题

### 问题 P1：入口包过大

- 症状：应用公共入口承载了过多依赖（3D、图表、UI）
- 影响：首屏首次加载慢、解析执行压力大

### 问题 P2：图表依赖非最小化

- 症状：ECharts 默认引入方式容易带来较大体积
- 影响：看板相关代码对打包体积贡献偏高

### 问题 P3：路由刷新时出现两次“页面加载中”

- 症状：刷新 `/workspace` 时 loading 文案重复出现
- 影响：用户体验不稳定，观感像“重复加载”

### 问题 P4：Three / Antd vendor 包仍偏大

- 症状：`vendor-three-core`、`vendor-antd` 都超过 500KB
- 影响：首屏与切页仍有大依赖下载成本

---

## 3. 已实施优化方案

### 3.1 路由级代码分割

操作：

- 对 `alarms/inspections/dashboard/login` 使用 `React.lazy`
- 路由层统一 `Suspense` fallback

文件：

- `apps/web/src/app/router/index.tsx`

效果：

- 页面代码不再全部打入同一主包

### 3.2 Vite 手动分包（manualChunks）

操作：

- 按依赖类别拆分 vendor：
  - `vendor-react`
  - `vendor-data`
  - `vendor-echarts`
  - `vendor-echarts-runtime`
  - `vendor-three-core`
  - `vendor-three-react`
  - `vendor-antd`
  - `vendor-misc`

文件：

- `apps/web/vite.config.ts`

效果：

- 避免单一超大入口 bundle
- 缓存命中更稳定（库级别缓存）

### 3.3 ECharts 按需注册

操作：

- 从 `echarts-for-react` 全量入口切到 `echarts/core`
- 仅注册当前看板使用的：`Line/Bar/Pie`、`Tooltip/Grid/Legend`、`CanvasRenderer`

文件：

- `apps/web/src/pages/dashboard/DashboardPage.tsx`

效果：

- 图表模块体积相对可控
- 看板可继续扩展并维持按需注册模式

### 3.4 刷新双 loading 体验修复

操作：

- `AppShell` 改为非懒加载
- `WorkspacePage` 改为非懒加载
- `/` 路由直接渲染工作台，避免重定向引发的额外 loading
- fallback 增加短延时显示，减少闪烁

文件：

- `apps/web/src/app/router/index.tsx`

效果：

- 刷新时重复“页面加载中”问题已修复

---

## 4. 构建效果对比

> 注：阶段前后数据来自本地构建日志（2026-03-14）。

### 4.1 阶段前（优化前）

- `index` 约 `3,087 KB`（单大包）
- 页面与重依赖混在一起

### 4.2 阶段后（当前）

关键产物：

- `index`：`30.15 KB`（gzip `10.50 KB`）
- `LoginPage`：`1.62 KB`
- `AlarmsPage`：`2.51 KB`
- `DashboardPage`：`4.47 KB`
- `InspectionsPage`：`4.70 KB`
- `vendor-three-core`：`724.60 KB`
- `vendor-antd`：`685.92 KB`
- `vendor-echarts`：`365.44 KB`
- `vendor-echarts-runtime`：`173.75 KB`

结论：

- “单入口超大包”问题已明显缓解
- 目前瓶颈集中在重依赖库本身（Three / Antd）

---

## 5. 当前优化结论

已完成（阶段一）：

- 结构级优化（路由切分、vendor 切分）
- 图表按需引入
- 体验问题修复（双 loading）

未完成（阶段二深度优化）：

- Three 运行时深度优化
- Antd 体积进一步瘦身
- 生产资源压缩与缓存策略增强

---

## 6. 未完成深度优化清单

### 优先级 P0（建议尽快）

1. `SceneCanvas` 异步加载与骨架占位
2. Three 场景对象 memo 与事件节流
3. 告警脉冲动画批量优化（减少逐帧对象开销）

### 优先级 P1（中期）

1. `rollup-plugin-visualizer` 输出依赖热图，按模块精准减重
2. Antd 使用面收敛：避免在首屏路径引入非必要重组件
3. 图标资源审计（减少额外图标打包）

### 优先级 P2（交付前）

1. Nginx `gzip` / `brotli`（若镜像支持）
2. 静态资源长期缓存策略（`Cache-Control`）
3. 构建性能预算门禁（CI 中限制 chunk 回退）

---

## 7. 验证方法

```bash
pnpm --filter @pipeops/web run build
```

观察点：

- 是否仍出现 `index` 大包回退
- `vendor-three-core` / `vendor-antd` 是否进一步下降
- 首屏刷新是否仍有重复 loading 文案

---

## 8. 风险与取舍

- 当前选择“统一 Antd 风格”优先，因此没有采用“去 Antd 壳层”的激进减包方案。
- 当前选择“功能演示完整”优先，因此 Three 与 Antd 不做破坏性替换。
- 结论是：先保证投递版本可演示与可讲述，再在阶段二做深度性能压榨。

