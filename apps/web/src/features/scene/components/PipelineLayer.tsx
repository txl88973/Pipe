import { Line, useTexture } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { CatmullRomCurve3, Mesh, MeshStandardMaterial, RepeatWrapping, Texture } from 'three';
import type { Line2, LineSegments2 } from 'three-stdlib';
import { useUIStore } from '../../../app/store/uiStore';
import type { RenderPipeline } from '../runtime/prepareSceneData';

/**
 * 管线图层（PipelineLayer）
 *
 * 运行时优化重点：
 * - 管线路径不同，不适合 InstancedMesh；
 * - 近距离保留 TubeGeometry 视觉质量；
 * - 中远距离切到 Line 或隐藏 branch，降低三角面和 draw call；
 * - LOD 通过 ref.visible 切换，不在每帧 setState。
 */

const PIPE_TUBE_DISTANCE = 450;
const PIPE_BRANCH_LINE_DISTANCE = 850;
const PIPE_MAIN_LINE_DISTANCE = 1600;

type PipelineLayerProps = {
  interactive?: boolean;
  pipelines: RenderPipeline[];
};

type PipelineRuntimeRef = {
  pipeline: RenderPipeline;
  tube: Mesh | null;
  line: Line2 | LineSegments2 | null;
  material: MeshStandardMaterial | null;
};

type PipelineMeshProps = {
  interactive: boolean;
  pipeline: RenderPipeline;
  baseTexture: Texture;
  onRegister: (id: string, runtimeRef: PipelineRuntimeRef | null) => void;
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

function getPipelineLineWidth(pipeline: RenderPipeline, isActive: boolean) {
  if (isActive) {
    return 2.6;
  }

  return pipeline.lodLevel === 'main' ? 1.8 : 1.2;
}

// 复制基础纹理并开启 repeat，让 UV 偏移时出现“流动条纹”效果。
function buildFlowTexture(baseTexture: Texture) {
  const texture = baseTexture.clone();
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(20, 1);
  texture.needsUpdate = true;
  return texture;
}

function resolvePipelineVisibility(pipeline: RenderPipeline, distance: number, isActive: boolean) {
  const mustKeepVisible = pipeline.isAlarm || isActive;

  if (distance <= PIPE_TUBE_DISTANCE) {
    return { line: false, tube: true };
  }

  if (distance <= PIPE_BRANCH_LINE_DISTANCE) {
    if (pipeline.lodLevel === 'main') {
      return { line: false, tube: true };
    }

    return { line: true, tube: false };
  }

  if (pipeline.lodLevel === 'main' && distance <= PIPE_MAIN_LINE_DISTANCE) {
    return { line: true, tube: false };
  }

  if (mustKeepVisible) {
    return { line: true, tube: false };
  }

  return { line: false, tube: false };
}

function PipelineMesh({ interactive, pipeline, baseTexture, onRegister }: PipelineMeshProps) {
  const tubeRef = useRef<Mesh | null>(null);
  const lineRef = useRef<Line2 | LineSegments2 | null>(null);
  const materialRef = useRef<MeshStandardMaterial | null>(null);
  const hoveredEntity = useUIStore((state) => state.hoveredEntity);
  const selectedEntity = useUIStore((state) => state.selectedEntity);
  const setHoveredEntity = useUIStore((state) => state.setHoveredEntity);
  const setSelectedEntity = useUIStore((state) => state.setSelectedEntity);
  const setDetailDrawerOpen = useUIStore((state) => state.setDetailDrawerOpen);

  const isHovered = hoveredEntity?.type === 'pipeline' && hoveredEntity.id === pipeline.id;
  const isSelected = selectedEntity?.type === 'pipeline' && selectedEntity.id === pipeline.id;
  const isActive = isSelected || isHovered;
  const color = isActive ? '#ff7a45' : getPipelineColor(pipeline.raw.type);

  // CatmullRomCurve3 只在管线点变化时创建，避免 render 时重复投影和构造 Vector3。
  const curve = useMemo(() => new CatmullRomCurve3(pipeline.vectorPoints), [pipeline.vectorPoints]);

  // 每条管线使用独立纹理实例，避免 offset 动画互相影响。
  const texture = useMemo(() => buildFlowTexture(baseTexture), [baseTexture]);

  useEffect(() => () => texture.dispose(), [texture]);

  useEffect(() => {
    onRegister(pipeline.id, {
      pipeline,
      tube: tubeRef.current,
      line: lineRef.current,
      material: materialRef.current,
    });

    return () => onRegister(pipeline.id, null);
  }, [onRegister, pipeline]);

  const handlePointerOut = (event: ThreeEvent<PointerEvent>) => {
    if (!interactive) {
      return;
    }

    event.stopPropagation();
    setHoveredEntity(null);
  };

  const handlePointerOver = (event: ThreeEvent<PointerEvent>) => {
    if (!interactive) {
      return;
    }

    event.stopPropagation();
    setHoveredEntity({ type: 'pipeline', id: pipeline.id });
  };

  const handleSelect = (event: ThreeEvent<MouseEvent>) => {
    if (!interactive) {
      return;
    }

    event.stopPropagation();
    setSelectedEntity({ type: 'pipeline', id: pipeline.id });
    setDetailDrawerOpen(true);
  };

  return (
    <group>
      <mesh
        ref={tubeRef}
        castShadow
        receiveShadow
        onPointerOut={handlePointerOut}
        onPointerOver={handlePointerOver}
        onClick={handleSelect}
        onDoubleClick={handleSelect}
      >
        <tubeGeometry args={[curve, pipeline.segments, pipeline.radius, pipeline.lodLevel === 'main' ? 12 : 8, false]} />
        <meshStandardMaterial
          ref={materialRef}
          map={texture}
          transparent
          opacity={isActive ? 1 : 0.92}
          color={color}
          emissive={isActive || pipeline.isAlarm ? '#7a2b00' : '#000000'}
          metalness={0.2}
          roughness={0.45}
        />
      </mesh>

      <Line
        ref={lineRef}
        points={pipeline.vectorPoints}
        color={color}
        lineWidth={getPipelineLineWidth(pipeline, isActive)}
        visible={false}
        onPointerOut={handlePointerOut}
        onPointerOver={handlePointerOver}
        onClick={handleSelect}
        onDoubleClick={handleSelect}
      />
    </group>
  );
}

export function PipelineLayer({ interactive = true, pipelines }: PipelineLayerProps) {
  // 延用 legacy 纹理资源，减少重做美术素材成本。
  const baseTexture = useTexture('/legacy/texture/liu3.jpg');
  const runtimeRefs = useRef(new Map<string, PipelineRuntimeRef>());
  const lodElapsed = useRef(0);

  const registerRuntimeRef = useCallback((id: string, runtimeRef: PipelineRuntimeRef | null) => {
    if (!runtimeRef) {
      runtimeRefs.current.delete(id);
      return;
    }

    runtimeRefs.current.set(id, runtimeRef);
  }, []);

  useFrame(({ camera }, delta) => {
    runtimeRefs.current.forEach((runtimeRef) => {
      if (!runtimeRef.material?.map) {
        return;
      }

      const flowSpeed = runtimeRef.pipeline.raw.type === 'gas' ? 0.81 : 0.57;
      runtimeRef.material.map.offset.x -= delta * flowSpeed;
    });

    lodElapsed.current += delta;

    if (lodElapsed.current < 0.2) {
      return;
    }

    lodElapsed.current = 0;

    const { hoveredEntity, selectedEntity } = useUIStore.getState();

    runtimeRefs.current.forEach((runtimeRef) => {
      const isActive =
        (hoveredEntity?.type === 'pipeline' && hoveredEntity.id === runtimeRef.pipeline.id) ||
        (selectedEntity?.type === 'pipeline' && selectedEntity.id === runtimeRef.pipeline.id);
      const distance = camera.position.distanceTo(runtimeRef.pipeline.center);
      const visibility = resolvePipelineVisibility(runtimeRef.pipeline, distance, isActive);

      if (runtimeRef.tube) {
        runtimeRef.tube.visible = visibility.tube;
      }

      if (runtimeRef.line) {
        runtimeRef.line.visible = visibility.line;
      }
    });
  });

  return (
    <group>
      {pipelines.map((pipeline) => (
        <PipelineMesh
          key={pipeline.id}
          interactive={interactive}
          pipeline={pipeline}
          baseTexture={baseTexture}
          onRegister={registerRuntimeRef}
        />
      ))}
    </group>
  );
}
