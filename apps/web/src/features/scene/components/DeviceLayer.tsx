import { Html } from '@react-three/drei';
import type { DeviceSummary } from '../types';
import { projectLngLat } from '../adapters/coordinate';
import { useUIStore } from '../../../app/store/uiStore';

/**
 * 设备图层（DeviceLayer）
 *
 * 负责：
 * - 把设备经纬度点位投影到场景坐标
 * - 渲染设备球体与 hover 标签
 * - 点击后同步 selectedEntity 并打开右侧详情
 */

type DeviceLayerProps = {
  interactive?: boolean;
  devices: DeviceSummary[];
};

// 状态色：warning 用橙红，normal 用绿色。
function getDeviceColor(status: DeviceSummary['status']) {
  return status === 'warning' ? '#ff7a45' : '#00b96b';
}

export function DeviceLayer({ interactive = true, devices }: DeviceLayerProps) {
  const hoveredEntity = useUIStore((state) => state.hoveredEntity);
  const selectedEntity = useUIStore((state) => state.selectedEntity);
  const setHoveredEntity = useUIStore((state) => state.setHoveredEntity);
  const setSelectedEntity = useUIStore((state) => state.setSelectedEntity);
  const setDetailDrawerOpen = useUIStore((state) => state.setDetailDrawerOpen);

  return (
    <group>
      {devices.map((device) => {
        // 设备点位来自真实经纬度，先做坐标投影，再抬升到地面以上避免被遮挡。
        const [x, y, z] = projectLngLat(device.position);
        const position = [x, y + 8, z] as [number, number, number];
        // active = hover 或 selected，用于放大和显示标签。
        const isHovered = hoveredEntity?.type === 'device' && hoveredEntity.id === device.id;
        const isSelected = selectedEntity?.type === 'device' && selectedEntity.id === device.id;
        const isActive = isHovered || isSelected;

        return (
          <mesh
            key={device.id}
            position={position}
            castShadow
            receiveShadow
            onPointerOut={(event) => {
              if (!interactive) {
                return;
              }

              // 防止事件继续冒泡到 Canvas（否则会触发 onPointerMissed）。
              event.stopPropagation();
              setHoveredEntity(null);
            }}
            onPointerOver={(event) => {
              if (!interactive) {
                return;
              }

              event.stopPropagation();
              setHoveredEntity({ type: 'device', id: device.id });
            }}
            onClick={(event) => {
              if (!interactive) {
                return;
              }

              event.stopPropagation();
              setSelectedEntity({ type: 'device', id: device.id });
              setDetailDrawerOpen(true);
            }}
          >
            <sphereGeometry args={[isActive ? 2.7 : 2.1, 16, 16]} />
            <meshStandardMaterial color={isSelected ? '#1677ff' : getDeviceColor(device.status)} emissive="#102030" />

            {/* 仅在 active 时显示浮层标签，避免全量标签导致画面拥挤。 */}
            {isActive ? (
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
                  {device.name} ({device.id})
                </div>
              </Html>
            ) : null}
          </mesh>
        );
      })}
    </group>
  );
}
