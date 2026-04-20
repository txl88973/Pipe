import { useTexture } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { CatmullRomCurve3, MeshStandardMaterial, RepeatWrapping, Texture, Vector3 } from 'three';
import type { PipelineSummary } from '../types';
import { projectLngLatLine } from '../adapters/coordinate';
import { useUIStore } from '../../../app/store/uiStore';

/**
 * 管线图层（PipelineLayer）
 *
 * 这个文件做三件事：
 * 1) 把后端返回的经纬度折线投影到场景坐标系
 * 2) 用 tubeGeometry 生成“有厚度的三维管线”
 * 3) 处理 hover/selected 高亮与点击联动详情
 */

type PipelineLayerProps = {
  interactive?: boolean;// 是否允许交互，默认可交互
  pipelines: PipelineSummary[];// 所有要渲染的管线数据
};

type PipelineMeshProps = {// 单条管线渲染需要
  interactive: boolean;
  pipeline: PipelineSummary;
  baseTexture: Texture;
};

// 按业务类型给不同主色，便于在场景里快速区分管线属性。
function getPipelineColor(type: string) {
  switch (type) {
    case 'water':
      return '#2f9bff';
    case 'gas':
      return '#f7a145';
    case 'electric':
      return '#5cf06b';
    default:
      return '#c87e7e';
  }
}

// 复制基础纹理并开启 repeat，让 UV 偏移时出现“流动条纹”效果。
function buildFlowTexture(baseTexture: Texture) {
  const texture = baseTexture.clone();// 克隆一份纹理
  texture.wrapS = RepeatWrapping;// 在横向允许重复铺贴
  texture.wrapT = RepeatWrapping;// 在纵向允许重复铺贴
  texture.repeat.set(20, 1);// 横向重复20次，纵向重复1次
  texture.needsUpdate = true;
  return texture;
}

// 单条管线渲染
function PipelineMesh({ interactive, pipeline, baseTexture }: PipelineMeshProps) {
  const materialRef = useRef<MeshStandardMaterial | null>(null);// 保存实例材质
  const hoveredEntity = useUIStore((state) => state.hoveredEntity);
  const selectedEntity = useUIStore((state) => state.selectedEntity);
  const setHoveredEntity = useUIStore((state) => state.setHoveredEntity);
  const setSelectedEntity = useUIStore((state) => state.setSelectedEntity);
  const setDetailDrawerOpen = useUIStore((state) => state.setDetailDrawerOpen);

  // 管线处于 hover 或 selected 任一状态时，统一按 active 样式渲染。
  const isHovered = hoveredEntity?.type === 'pipeline' && hoveredEntity.id === pipeline.id;
  const isSelected = selectedEntity?.type === 'pipeline' && selectedEntity.id === pipeline.id;
  const isActive = isSelected || isHovered;

  // CatmullRomCurve3: 把点序列拟合为平滑曲线，供 tubeGeometry 挤出管体。
  const curve = useMemo(() => {
    const projected = projectLngLatLine(pipeline.points, 7).map((point) => new Vector3(point[0], point[1], point[2]));
    return new CatmullRomCurve3(projected);
  }, [pipeline.points]);

  // 每条管线使用独立纹理实例，避免 offset 动画互相影响。
  const texture = useMemo(() => buildFlowTexture(baseTexture), [baseTexture]);// 给当前这条管线创建自己的流动纹理副本

  useEffect(() => () => texture.dispose(), [texture]);// 组件卸载时，把当前纹理释放掉，避免 GPU 资源泄漏

  const radius = Math.max(0.7, pipeline.diameter / 260);
  const segments = Math.max(12, pipeline.points.length * 10);

  // 通过持续修改 map.offset.x 形成“流向”动画。
  useFrame((_state, delta) => {
    if (!materialRef.current?.map) {
      return;
    }

    const flowSpeed = pipeline.type === 'gas' ? 0.81 : 0.57;
    materialRef.current.map.offset.x -= delta * flowSpeed;
  });

  return (
    <mesh
      castShadow
      receiveShadow
      onPointerOut={(event) => {
        if (!interactive) {
          return;
        }

        // draw 模式会把 interactive 置 false，此时不应抢占交互焦点。
        event.stopPropagation();
        setHoveredEntity(null);
      }}
      onPointerOver={(event) => {
        if (!interactive) {
          return;
        }

        event.stopPropagation();
        setHoveredEntity({ type: 'pipeline', id: pipeline.id });
      }}
      onClick={(event) => {
        if (!interactive) {
          return;
        }

        event.stopPropagation();
        setSelectedEntity({ type: 'pipeline', id: pipeline.id });
        setDetailDrawerOpen(true);
      }}
      onDoubleClick={(event) => {
        if (!interactive) {
          return;
        }

        event.stopPropagation();
        setSelectedEntity({ type: 'pipeline', id: pipeline.id });
        setDetailDrawerOpen(true);
      }}
    >
      <tubeGeometry args={[curve, segments, radius, 20, false]} />
      <meshStandardMaterial
        ref={materialRef}
        map={texture}
        transparent
        opacity={isActive ? 1 : 0.92}
        color={isActive ? '#ff7a45' : getPipelineColor(pipeline.type)}
        emissive={isActive ? '#7a2b00' : '#000000'}
        metalness={0.2}
        roughness={0.45}
      />
    </mesh>
  );
}

export function PipelineLayer({ interactive = true, pipelines }: PipelineLayerProps) {
  // 延用 legacy 纹理资源，减少重做美术素材成本。
  const baseTexture = useTexture('/legacy/texture/liu3.jpg');

  return (
    <group>
      {pipelines.map((pipeline) => (
        <PipelineMesh key={pipeline.id} interactive={interactive} pipeline={pipeline} baseTexture={baseTexture} />
      ))}
    </group>
  );
}
