import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
*vite.config.ts 是前端项目的 Vite 构建配置入口。
*
*它主要控制两类事情：
*开发环境怎么启动
*生产环境怎么打包
*/

/**
 * Vite 构建配置说明
 *
 * 核心目标：
 * - 把大依赖按功能拆成稳定 vendor chunk（react / antd / three / echarts）
 * - 降低首屏主包体积，减少缓存失效影响范围
 */

export default defineConfig({
  plugins: [react()],// 启用React支持，让 Vite 正确处理 React 项目里常见的内容
  envDir: '../../',
  // 本地开发端口
  server: {
    port: 5173,
  },
  // 生产构建分包策略,手动指定第三方依赖如何拆包
 /*  
  Vite 生产构建底层用的是 Rollup。

  Rollup 在打包时会把依赖和业务代码组合成若干 JS chunk。
  默认也会做一定的拆分，但这里不满足默认策略，而是自己指定：
  “某些依赖必须拆到固定 chunk 里。”

  也就是：
  React 一包
  Antd 一包
  Three 一包
  ECharts 一包
  数据请求/状态管理一包
  其他杂项一包 */
  build: {
    // 关闭 Vite 自动 modulepreload，避免 lazy 的 SceneCanvas 依赖被首屏提前拉取。
    modulePreload: false,
    rollupOptions: {
      output: {
        // 按依赖来源分组，生成可长期缓存的 vendor chunk。
        manualChunks(id) {// id 可以理解为“当前正在被打包的模块路径”
          // Vite 的动态 import 预加载 helper 不能落到 Three chunk，
          // 否则入口包会为了这个 helper 静态引入 Three/R3F。
          if (id.includes('vite/preload-helper')) {
            return 'vendor-misc';
          }

          // 业务代码交给 Vite 默认策略处理。
          if (!id.includes('node_modules')) {
            return undefined;
          }

          // Three.js 核心
          if (id.includes('/node_modules/three/')) {
            return 'vendor-three-core';
          }

          // React Three Fiber 生态
          if (id.includes('@react-three') || id.includes('three-stdlib')) {
            return 'vendor-three-react';
          }

          // ECharts 渲染运行时（zrender）
          if (id.includes('zrender')) {
            return 'vendor-echarts-runtime';
          }

          // ECharts 主包
          if (id.includes('echarts')) {
            return 'vendor-echarts';
          }


          // Ant Design + rc 生态
          if (id.includes('antd') || id.includes('@ant-design') || id.includes('rc-')) {
            return 'vendor-antd';
          }

          // 数据与状态相关依赖
          if (id.includes('@tanstack') || id.includes('axios') || id.includes('zustand')) {
            return 'vendor-data';
          }

          // React 运行时
          if (id.includes('react') || id.includes('scheduler')) {
            return 'vendor-react';
          }

          // 其余第三方依赖兜底
          return 'vendor-misc';
        },
      },
    },
  },
});
