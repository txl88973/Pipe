import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { useAlarmsQuery } from '../../alarms/queries';
import { useUIStore } from '../../../app/store/uiStore';
import type { RenderDevice, RenderPipeline } from '../runtime/prepareSceneData';

/**
 * 告警脉冲图层（AlarmPulseLayer）
 *
 * 职责：
 * - 拉取当前 open 告警
 * - 把告警目标（设备/管线）换算成场景坐标
 * - 在目标位置渲染扩散脉冲，支持高亮某条告警
 */

type AlarmPulseLayerProps = {
  pipelines: RenderPipeline[];
  devices: RenderDevice[];
};

type PulseMarkerProps = {
  alarmId: string;
  position: [number, number, number];
  highlighted: boolean;
  texture: THREE.Texture;
};

// 单个脉冲标记：用缩放 + 透明度变化模拟“呼吸扩散”动画。
function PulseMarker({ alarmId, position, highlighted, texture }: PulseMarkerProps) {
  const meshRef = useRef<THREE.Mesh | null>(null);
  const materialRef = useRef<THREE.MeshBasicMaterial | null>(null);

  // 每帧更新：高亮告警会有更快更强的脉冲节奏。
  useFrame(({ clock }) => {
    const pulse = (clock.getElapsedTime() * (highlighted ? 3.0 : 1.0)) % 1;
    const scale = 1 + pulse * (highlighted ? 2.6 : 1.8);

    if (meshRef.current) {
      meshRef.current.scale.set(scale, 1, scale);
    }

    if (materialRef.current) {
      materialRef.current.opacity = 0.95 - pulse * 0.8;
    }
  });

  return (
    <mesh ref={meshRef} name={`alarm-pulse-${alarmId}`} position={position} rotation={[-Math.PI / 2, 0, 0]}>
      <circleGeometry args={[5, 64]} />
      <meshBasicMaterial
        ref={materialRef}
        map={texture}
        color={highlighted ? '#ff4d4f' : '#ff9d9b'}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
}

export function AlarmPulseLayer({ pipelines, devices }: AlarmPulseLayerProps) {
  const highlightedAlarmId = useUIStore((state) => state.highlightedAlarmId);
  const alarmsQuery = useAlarmsQuery({ status: 'open' });// 只关注当前未关闭的告警
  const texture = useTexture('/legacy/texture/red-risk.png');

  // 把业务对象 ID 映射为可渲染位置（设备点 / 管线中心点）。
  const markers = useMemo(() => {
    const alarms = alarmsQuery.data ?? [];
    const deviceById = new Map(devices.map((device) => [device.id, device]));
    const pipelineById = new Map(pipelines.map((pipeline) => [pipeline.id, pipeline]));

    return alarms
      .map((alarm) => {
        if (alarm.targetType === 'device') {
          const device = deviceById.get(alarm.targetId);
          if (!device) {
            return null;
          }

          return {
            id: alarm.id,
            position: [device.position.x, device.position.y + 3, device.position.z] as [number, number, number],
          };
        }

        const pipeline = pipelineById.get(alarm.targetId);
        if (!pipeline) {
          return null;
        }

        return {
          id: alarm.id,
          position: [pipeline.center.x, pipeline.center.y, pipeline.center.z] as [number, number, number],
        };
      })
      .filter((item): item is { id: string; position: [number, number, number] } => Boolean(item));
  }, [alarmsQuery.data, devices, pipelines]);

  // 无告警时不渲染，避免空节点占用。
  if (alarmsQuery.isLoading || markers.length === 0) {
    return null;
  }

  return (
    <group>
      {markers.map((marker) => (
        <PulseMarker
          key={marker.id}
          alarmId={marker.id}
          position={marker.position}
          highlighted={marker.id === highlightedAlarmId}
          texture={texture}
        />
      ))}
    </group>
  );
}
