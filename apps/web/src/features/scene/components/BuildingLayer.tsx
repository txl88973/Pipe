import { useMemo } from 'react';
import { useTexture } from '@react-three/drei';
import { useLoader } from '@react-three/fiber';
import { ExtrudeGeometry, FileLoader, Shape } from 'three';
import { projectLngLat } from '../adapters/coordinate';

type BuildingFeature = {
  type?: string;
  geometry?: {
    coordinates?: unknown;
  };
  properties?: {
    ['Building:levels']?: number | string;
  };
};

type BuildingCollection = {
  features?: BuildingFeature[];
};

type BuildingMesh = {
  key: string;
  geometry: ExtrudeGeometry;
};

function isLngLat(point: unknown): point is [number, number] {
  return Array.isArray(point) && typeof point[0] === 'number' && typeof point[1] === 'number';
}

function collectRings(node: unknown, rings: [number, number][][] = []) {
  if (!Array.isArray(node) || node.length === 0) {
    return rings;
  }

  if (isLngLat(node[0])) {
    rings.push(node as [number, number][]);
    return rings;
  }

  node.forEach((child) => collectRings(child, rings));
  return rings;
}

function createBuildingGeometry(ring: [number, number][], depth: number) {
  const shape = new Shape();

  ring.forEach((point, index) => {
    const [x, _y, z] = projectLngLat([point[0], point[1], 0]);
    if (index === 0) {
      shape.moveTo(x, -z);
      return;
    }
    shape.lineTo(x, -z);
  });

  const geometry = new ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments: 1,
  });

  geometry.rotateX(Math.PI / 2);
  geometry.rotateZ(Math.PI);
  geometry.computeVertexNormals();

  return geometry;
}

export function BuildingLayer() {
  const groundTexture = useTexture('/legacy/texture/school.png');
  const buildingsJson = useLoader(FileLoader, '/legacy/json/building.json') as string;

  const meshes = useMemo<BuildingMesh[]>(() => {
    const collection = JSON.parse(buildingsJson) as BuildingCollection;
    const features = collection.features ?? [];

    return features
      .filter((feature) => feature.type === 'Basic')
      .flatMap((feature, featureIndex) => {
        const levelsRaw = feature.properties?.['Building:levels'];
        const levels = Number(levelsRaw ?? 16);
        const depth = Number.isFinite(levels) ? Math.max(4, levels) : 16;
        const rings = collectRings(feature.geometry?.coordinates).filter((ring) => ring.length >= 3);

        return rings.map((ring, ringIndex) => ({
          key: `${featureIndex}-${ringIndex}`,
          geometry: createBuildingGeometry(ring, depth),
        }));
      });
  }, [buildingsJson]);

  return (
    <group>
      <mesh position={[0, -0.5, 0]} receiveShadow>
        <boxGeometry args={[1200, 1, 3200]} />
        <meshStandardMaterial color="#292421" />
      </mesh>

      <mesh position={[+60, 1, +62]} rotation={[0, 0 , 0]} receiveShadow>
        <boxGeometry args={[680, 0.1, 485]} />
        <meshBasicMaterial map={groundTexture} transparent opacity={0.56} />
      </mesh>

      {meshes.map((item) => (
        <mesh key={item.key} geometry={item.geometry} castShadow receiveShadow>
          <meshStandardMaterial color="#fffafa" transparent opacity={0.62} roughness={0.8} metalness={0.1} />
        </mesh>
      ))}
    </group>
  );
}
