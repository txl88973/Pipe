import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';

type PerformanceWithMemory = Performance & {
  memory?: {
    usedJSHeapSize: number;
  };
};

type RenderStats = {
  fps: number;
  avgFrameMs: number;
  drawCalls: number;
  triangles: number;
  lines: number;
  points: number;
  geometries: number;
  textures: number;
  sceneChildren: number;
  jsHeapMB: number | null;
};

function shouldEnableSceneStats() {
  if (!import.meta.env.DEV || typeof window === 'undefined') {
    return false;
  }

  return new URLSearchParams(window.location.search).has('sceneStats');
}

function readJsHeapMB() {
  if (typeof performance === 'undefined') {
    return null;
  }

  const memory = (performance as PerformanceWithMemory).memory;

  if (!memory) {
    return null;
  }

  return Number((memory.usedJSHeapSize / 1024 / 1024).toFixed(1));
}

/**
 * 开发态 3D 渲染统计。
 *
 * 只在 /workspace?sceneStats=1 下启用，不渲染 UI，也不改变业务逻辑。
 */
export function RenderStatsLogger() {
  const enabled = useMemo(() => shouldEnableSceneStats(), []);
  const { gl, scene } = useThree();
  const frames = useRef(0);
  const frameMsTotal = useRef(0);
  const elapsedMs = useRef(0);

  useFrame((_state, delta) => {
    if (!enabled) {
      return;
    }

    const frameMs = delta * 1000;
    frames.current += 1;
    frameMsTotal.current += frameMs;
    elapsedMs.current += frameMs;

    if (elapsedMs.current < 2000) {
      return;
    }

    const avgFrameMs = frameMsTotal.current / Math.max(frames.current, 1);
    const stats: RenderStats = {
      fps: Number((1000 / avgFrameMs).toFixed(1)),
      avgFrameMs: Number(avgFrameMs.toFixed(2)),
      drawCalls: gl.info.render.calls,
      triangles: gl.info.render.triangles,
      lines: gl.info.render.lines,
      points: gl.info.render.points,
      geometries: gl.info.memory.geometries,
      textures: gl.info.memory.textures,
      sceneChildren: scene.children.length,
      jsHeapMB: readJsHeapMB(),
    };

    console.table(stats);
    console.info('[scene-stats]', JSON.stringify(stats));

    frames.current = 0;
    frameMsTotal.current = 0;
    elapsedMs.current = 0;
  });

  return null;
}
