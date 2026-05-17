import { Html } from '@react-three/drei';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { InstancedMesh, Object3D } from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import { useUIStore } from '../../../app/store/uiStore';
import type { RenderDevice } from '../runtime/prepareSceneData';

/**
 * 设备图层（DeviceLayer）
 *
 * 运行时优化重点：
 * - 设备形状重复、只是位置和状态不同，适合 InstancedMesh；
 * - 按 type/status/alarm 分组，每组一个 draw call；
 * - 点击时通过 event.instanceId 映射回业务设备；
 * - selected/hover 用额外单体 overlay 表达，不频繁重写全量 instanceColor。
 */

type DeviceLayerProps = {
  interactive?: boolean;
  devices: RenderDevice[];
};

type DeviceGroup = {
  key: string;
  devices: RenderDevice[];
  color: string;
};

function getDeviceColor(status: RenderDevice['status'], isAlarm: boolean) {
  if (isAlarm || status === 'warning') {
    return '#ff7a45';
  }

  return '#00b96b';
}

function getDeviceScale(type: string) {
  switch (type) {
    case 'valve':
      return 2.25;
    case 'sensor':
      return 1.95;
    case 'pump':
      return 2.45;
    default:
      return 2.1;
  }
}

function groupDevices(devices: RenderDevice[]): DeviceGroup[] {
  const groups = new Map<string, DeviceGroup>();

  devices.forEach((device) => {
    const alarmState = device.isAlarm ? 'alarm' : 'normal';
    const key = `${device.type}-${device.status}-${alarmState}`;
    const existing = groups.get(key);

    if (existing) {
      existing.devices.push(device);
      return;
    }

    groups.set(key, {
      key,
      devices: [device],
      color: getDeviceColor(device.status, device.isAlarm),
    });
  });

  return [...groups.values()];
}

type DeviceInstanceGroupProps = {
  group: DeviceGroup;
  interactive: boolean;
  onHover: (device: RenderDevice | null) => void;
  onSelect: (device: RenderDevice) => void;
};

function DeviceInstanceGroup({ group, interactive, onHover, onSelect }: DeviceInstanceGroupProps) {
  const meshRef = useRef<InstancedMesh | null>(null);
  const matrixHelper = useMemo(() => new Object3D(), []);

  useLayoutEffect(() => {
    const mesh = meshRef.current;

    if (!mesh) {
      return;
    }

    group.devices.forEach((device, index) => {
      const scale = getDeviceScale(device.type);
      matrixHelper.position.copy(device.position);
      matrixHelper.scale.setScalar(scale);
      matrixHelper.rotation.set(0, 0, 0);
      matrixHelper.updateMatrix();
      mesh.setMatrixAt(index, matrixHelper.matrix);
    });

    mesh.instanceMatrix.needsUpdate = true;
  }, [group.devices, matrixHelper]);

  const handlePointerOut = (event: ThreeEvent<PointerEvent>) => {
    if (!interactive) {
      return;
    }

    event.stopPropagation();
    onHover(null);
  };

  const handlePointerOver = (event: ThreeEvent<PointerEvent>) => {
    if (!interactive || event.instanceId === undefined) {
      return;
    }

    const device = group.devices[event.instanceId];
    if (!device) {
      return;
    }

    event.stopPropagation();
    onHover(device);
  };

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    if (!interactive || event.instanceId === undefined) {
      return;
    }

    const device = group.devices[event.instanceId];
    if (!device) {
      return;
    }

    event.stopPropagation();
    onSelect(device);
  };

  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, group.devices.length]}
      castShadow
      receiveShadow
      onPointerOut={handlePointerOut}
      onPointerOver={handlePointerOver}
      onClick={handleClick}
    >
      <sphereGeometry args={[1, 12, 12]} />
      <meshStandardMaterial color={group.color} emissive="#102030" />
    </instancedMesh>
  );
}

function getPositionTuple(device: RenderDevice): [number, number, number] {
  return [device.position.x, device.position.y, device.position.z];
}

export function DeviceLayer({ interactive = true, devices }: DeviceLayerProps) {
  const hoveredEntity = useUIStore((state) => state.hoveredEntity);
  const selectedEntity = useUIStore((state) => state.selectedEntity);
  const setHoveredEntity = useUIStore((state) => state.setHoveredEntity);
  const setSelectedEntity = useUIStore((state) => state.setSelectedEntity);
  const setDetailDrawerOpen = useUIStore((state) => state.setDetailDrawerOpen);
  const groups = useMemo(() => groupDevices(devices), [devices]);

  const activeDevice = useMemo(() => {
    const entity = selectedEntity?.type === 'device' ? selectedEntity : hoveredEntity?.type === 'device' ? hoveredEntity : null;

    if (!entity) {
      return null;
    }

    return devices.find((device) => device.id === entity.id) ?? null;
  }, [devices, hoveredEntity, selectedEntity]);

  const handleHover = (device: RenderDevice | null) => {
    setHoveredEntity(device ? { type: 'device', id: device.id } : null);
  };

  const handleSelect = (device: RenderDevice) => {
    setSelectedEntity({ type: 'device', id: device.id });
    setDetailDrawerOpen(true);
  };

  return (
    <group>
      {groups.map((group) => (
        <DeviceInstanceGroup
          key={`${group.key}-${group.devices.length}`}
          group={group}
          interactive={interactive}
          onHover={handleHover}
          onSelect={handleSelect}
        />
      ))}

      {activeDevice ? (
        <mesh position={getPositionTuple(activeDevice)} scale={1.25} castShadow receiveShadow>
          <sphereGeometry args={[2.4, 20, 20]} />
          <meshStandardMaterial color="#1677ff" emissive="#102030" />
          <Html distanceFactor={30} center>
            <div
              style={{
                background: 'rgba(15, 23, 42, 0.85)',
                color: '#fff',
                border: '1px solid rgba(255,255,255,0.35)',
                borderRadius: 4,
                padding: '4px 8px',
                fontSize: 12,
                whiteSpace: 'nowrap',
              }}
            >
              {activeDevice.raw.name} ({activeDevice.id})
            </div>
          </Html>
        </mesh>
      ) : null}
    </group>
  );
}
