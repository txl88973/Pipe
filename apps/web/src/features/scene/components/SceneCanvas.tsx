import { Line, OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Vector3 } from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { ScenePoint } from '../adapters/coordinate';
import { projectLngLat, projectLngLatLine } from '../adapters/coordinate';
import type { DeviceSummary, PipelineSummary } from '../types';
import { useUIStore } from '../../../app/store/uiStore';
import { AlarmPulseLayer } from './AlarmPulseLayer';
import { BuildingLayer } from './BuildingLayer';
import { DeviceLayer } from './DeviceLayer';
import { PipelineLayer } from './PipelineLayer';
import type { SceneCameraApi } from '../hooks/useCameraPresets';

/**
 * 场景渲染主容器
 *
 * 负责组合：
 * - 相机控制
 * - 建筑/管线/设备/告警图层
 * - 绘制交互层（新增管线）
 */

type SceneCameraControllerProps = {// SceneCameraController的props
  focusTarget: ScenePoint | null;// 接受一个聚焦目标
  onReady: (api: SceneCameraApi) => void;// 暴露相机API
};

// 相机控制器：提供预设视角与“选中对象自动聚焦”能力。
function SceneCameraController({ focusTarget, onReady }: SceneCameraControllerProps) {
  const { camera } = useThree();// 拿真实camera
  const controlsRef = useRef<OrbitControlsImpl | null>(null);// ref指向OrbitControlsImpl实例
  const nextCameraPosition = useRef(new Vector3(-90, 760, -100));// 下一步相机要飞到哪里
  const nextCameraTarget = useRef(new Vector3(0, 0, -70));// 下一步相机要看到哪里
  const focusing = useRef(false);// 当前是否在执行聚焦动画

  const jumpToView = (position: ScenePoint, target: ScenePoint) => {// 立即切换到传入视角
    camera.position.set(position[0], position[1], position[2]);// 改变相机位置

    if (controlsRef.current) {// 改变controls看的目标点
      controlsRef.current.target.set(target[0], target[1], target[2]);
      controlsRef.current.update();
    }
  };

  const startFocusTo = (position: ScenePoint, target: ScenePoint) => {// 开始一段平滑飞行，注意不是立即跳，仅先记住位置
    nextCameraPosition.current.set(position[0], position[1], position[2]);
    nextCameraTarget.current.set(target[0], target[1], target[2]);
    focusing.current = true;
  };

  useEffect(() => {// 把相机API暴露给父组件
    onReady({
      overview: () => jumpToView([-90, 760, -100], [0, 0, -70]),
      topView: () => jumpToView([0, 1500, -30], [0, 0, -30]),
    });
  }, [onReady]);

  useEffect(() => {// focusTarget变化时自动聚焦
    if (!focusTarget) {
      return;
    }

    const [x, y, z] = focusTarget;
    startFocusTo([x + 150, y + 120, z + 150], [x, y, z]);
  }, [focusTarget]);

  useFrame((_state, delta) => {// 每帧平滑移动插值
    if (!focusing.current || !controlsRef.current) {
      return;
    }

    const alpha = 1 - Math.exp(-delta * 5.2);
    camera.position.lerp(nextCameraPosition.current, alpha);
    controlsRef.current.target.lerp(nextCameraTarget.current, alpha);
    controlsRef.current.update();

    const cameraSettled = camera.position.distanceTo(nextCameraPosition.current) < 0.8;
    const targetSettled = controlsRef.current.target.distanceTo(nextCameraTarget.current) < 0.8;

    if (cameraSettled && targetSettled) {
      focusing.current = false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      enableDamping
      dampingFactor={0.15}
      maxDistance={2200}
      minDistance={30}
      target={[0, 0, -70]}
    />
  );
}

type DrawPipelineLayerProps = {
  points: ScenePoint[];
};

// 绘制预览层：展示正在采集的点位与临时折线。
function DrawPipelineLayer({ points }: DrawPipelineLayerProps) {
  if (points.length === 0) {
    return null;
  }

  return (
    <group>
      {points.map((point, index) => (
        <mesh key={`draw-point-${index}`} position={point}>
          <sphereGeometry args={[1.2, 12, 12]} />
          <meshStandardMaterial color="#40a9ff" emissive="#003a8c" />
        </mesh>
      ))}

      {points.length >= 2 ? <Line points={points} color="#1677ff" lineWidth={2} /> : null}
    </group>
  );
}

type DrawPlaneProps = {
  drawMode: boolean;
  onDrawAddPoint: (point: ScenePoint) => void;
  onDrawFinish: () => void;
};

// 绘制拾取平面：drawMode 下接收鼠标事件，左键加点，右键结束。
function DrawPlane({ drawMode, onDrawAddPoint, onDrawFinish }: DrawPlaneProps) {
  if (!drawMode) {
    return null;
  }

  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, 7, 0]}
      onPointerDown={(event) => {
        event.stopPropagation();

        if (event.button === 2) {
          onDrawFinish();
          return;
        }

        if (event.button !== 0) {
          return;
        }

        const point: ScenePoint = [event.point.x, 7, event.point.z];
        onDrawAddPoint(point);
      }}
    >
      <planeGeometry args={[2400, 6400]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
  );
}

type SceneCanvasProps = {
  drawMode: boolean;
  drawPoints: ScenePoint[];
  pipelines: PipelineSummary[];
  devices: DeviceSummary[];
  onCameraReady: (api: SceneCameraApi) => void;
  onDrawAddPoint: (point: ScenePoint) => void;
  onDrawFinish: () => void;
};

// 根据当前选中对象计算相机聚焦目标点。把“选中实体”变成“相机该看哪里”。
function resolveFocusTarget(
  selectedEntity: { type: 'pipeline' | 'device'; id: string } | null,
  pipelines: PipelineSummary[],
  devices: DeviceSummary[],
): ScenePoint | null {
  if (!selectedEntity) {
    return null;
  }

  if (selectedEntity.type === 'device') {
    const device = devices.find((item) => item.id === selectedEntity.id);// 找到这个设备
    if (!device) {
      return null;
    }

    const [x, y, z] = projectLngLat(device.position);// 把设备地理坐标投影成场景坐标
    return [x, y + 8, z];
  }

  const pipeline = pipelines.find((item) => item.id === selectedEntity.id);
  if (!pipeline || pipeline.points.length === 0) {
    return null;
  }

  const projected = projectLngLatLine(pipeline.points, 7);
  const center = projected.reduce(// 把每个点加起来
    (acc, point) => [acc[0] + point[0], acc[1] + point[1], acc[2] + point[2]] as ScenePoint,
    [0, 0, 0],
  );

  return [
    center[0] / projected.length,// 求平均得到中心点
    center[1] / projected.length,
    center[2] / projected.length,
  ] as ScenePoint;
}

export function SceneCanvas({
  drawMode,// 绘制状态
  drawPoints,// 当前绘制点
  pipelines,// 管线数据
  devices,// 设备数据
  onCameraReady,// 回调函数
  onDrawAddPoint,
  onDrawFinish,
}: SceneCanvasProps) {
  const layerVisibility = useUIStore((state) => state.layerVisibility);
  const selectedEntity = useUIStore((state) => state.selectedEntity);
  const setHoveredEntity = useUIStore((state) => state.setHoveredEntity);
  const setSelectedEntity = useUIStore((state) => state.setSelectedEntity);

  // 选中对象变化时，重新计算相机聚焦点。
  const focusTarget = useMemo(
    () => resolveFocusTarget(selectedEntity, pipelines, devices),
    [selectedEntity, pipelines, devices],
  );

  return (
    <div
      style={{ height: 620, width: '100%', borderRadius: 8, overflow: 'hidden' }}
      onContextMenu={(event) => {
        if (drawMode) {
          event.preventDefault();
        }
      }}
    >
      <Canvas
        shadows
        camera={{ position: [-90, 760, -100], fov: 25, near: 1, far: 10000 }}
        onPointerMissed={() => {
          setHoveredEntity(null);
          if (!drawMode) {
            setSelectedEntity(null);
          }
        }}
      >
        <color attach="background" args={['#121619']} />
        <ambientLight intensity={0.65} />
        <directionalLight position={[130, 500, 700]} intensity={1.1} castShadow />
        <directionalLight position={[200, 900, -40]} intensity={0.45} />

        <SceneCameraController focusTarget={focusTarget} onReady={onCameraReady} />

        {/* 建筑底图层（静态） */}
        <BuildingLayer />

        {/* 业务图层：绘制模式下禁用对象交互，避免与加点冲突 */}
        {layerVisibility.pipelines ? <PipelineLayer pipelines={pipelines} interactive={!drawMode} /> : null}
        {layerVisibility.devices ? <DeviceLayer devices={devices} interactive={!drawMode} /> : null}
        {layerVisibility.alarms ? <AlarmPulseLayer pipelines={pipelines} devices={devices} /> : null}

        {/* 绘制层：临时点位与线段预览 */}
        <DrawPipelineLayer points={drawPoints} />
        <DrawPlane drawMode={drawMode} onDrawAddPoint={onDrawAddPoint} onDrawFinish={onDrawFinish} />
      </Canvas>
    </div>
  );
}
