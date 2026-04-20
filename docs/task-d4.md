# D4-D8 交付清单（3D 主链路 + 业务闭环）

更新时间：2026-03-16

## 1. 阶段目标

围绕旧项目 `pipe_threejs` 的核心体验，完成可演示的现代 3D 工作台闭环：

- 3D 场景与对象交互
- 告警中心与实时联动
- 巡检提交与查询
- 看板展示
- 管线/设备新增

## 2. 已交付能力

- 数据层：
  - `auth/pipelines/devices/alarms/inspections` 已接入 PostgreSQL（Prisma）
- 场景层：
  - `SceneCanvas` + 建筑/管线/设备/告警脉冲图层
- 交互层：
  - hover 高亮
  - 点击选中 + 详情联动
  - 相机平滑聚焦
  - 顶部搜索定位飞行
- 新增能力：
  - 管线新增双入口并存
    - 场景绘制新增（左键加点 / 右键结束，仅 admin）
    - 右侧操作区表单新增（仅 admin）
  - 设备新增（右侧操作区表单）
- 告警层：
  - 告警列表筛选、ACK/CLOSE
  - 告警指派/改派/取消指派（admin -> inspector）
  - 告警处理轨迹（`/alarms/:id/events`）
  - `/ws/alarms` 实时推送
  - 右侧“模拟新告警”
- 巡检层：
  - inspector 提交 / 全角色查询（admin 只读）
  - 巡检页任务卡联动（告警指派后可见，inspector 可一键带入表单）
  - 从告警跳转预填
  - 查询权限收口（inspector 仅查本人）
  - `sourceAlarmId` 关联告警校验
- 看板层：
  - 时间范围筛选
  - 指标卡、趋势图、分布图

## 3. 文件级落地（关键）

### Web

- `apps/web/src/features/scene/components/SceneCanvas.tsx`
  - 场景壳、相机控制、绘制点位采集、对象聚焦
- `apps/web/src/features/scene/components/PipelineLayer.tsx`
  - 管线材质、hover/click 交互
- `apps/web/src/features/scene/components/DeviceLayer.tsx`
  - 设备点位、hover/click 交互
- `apps/web/src/features/scene/components/BuildingLayer.tsx`
  - 建筑体与地面贴图
- `apps/web/src/features/scene/components/AlarmPulseLayer.tsx`
  - 开放告警脉冲可视化
- `apps/web/src/features/scene/components/SceneToolbar.tsx`
  - 图层开关、视角切换、搜索、绘制入口
- `apps/web/src/pages/workspace/WorkspacePage.tsx`
  - 绘制新增流程与场景主页面
- `apps/web/src/app/layout/AppShell.tsx`
  - 右侧新增表单入口、模拟告警、详情面板
- `apps/web/src/pages/alarms/AlarmsPage.tsx`
  - 告警筛选、状态流转、巡检员指派、处理轨迹
- `apps/web/src/pages/inspections/InspectionsPage.tsx`
  - 巡检任务卡 + inspector 提交 + 记录列表（admin 只读）
- `apps/web/src/pages/dashboard/DashboardPage.tsx`
  - 看板图表与指标

### Server

- `apps/server/src/modules/pipelines/*`
  - 管线查询与新增（持久化，新增仅 admin）
- `apps/server/src/modules/devices/*`
  - 设备查询与新增（持久化，新增仅 admin）
- `apps/server/src/modules/inspections/*`
  - 巡检查询与新增（持久化）
- `apps/server/src/modules/alarms/*`
  - 告警查询/更新（状态机 + admin 限制）、指派、事件追踪、mock 生成、WS 推送（PostgreSQL）
- `apps/server/src/modules/dashboard/routes.ts`
  - 看板聚合接口
- `apps/server/src/modules/auth/*`
  - 用户查询（admin 获取巡检员列表用于指派）

## 4. 优化与体验修复（本阶段已做）

- 路由懒加载 + 手动分包（`vite manualChunks`）
- ECharts 改为 `echarts/core` 按需注册
- 修复刷新出现两次“页面加载中”问题：
  - `AppShell` 与 `WorkspacePage` 改为首屏非懒加载
  - `/` 直接进入工作台，避免重定向触发双次 loading
  - 路由 fallback 增加短延时显示，减少闪烁

## 5. DoD（阶段完成定义）

- 3D 场景稳定展示并可交互
- 告警与场景、巡检可联动
- 管线/设备新增可写入并回显
- WebSocket 告警流可演示
- 看板可按时间范围查询
- `pnpm -r typecheck` 与 `pnpm --filter @pipeops/web run build` 通过

## 6. 仍待处理（深度优化）

- Three 场景运行时优化（实例化、节流、减少重渲染）
- Antd 大 chunk 进一步瘦身

