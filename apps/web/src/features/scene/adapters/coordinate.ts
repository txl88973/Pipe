import { geoMercator } from 'd3-geo';

const projection = geoMercator()
  .center([106.10967213942362, 38.502444036154806])
  .scale(2800000)
  .translate([400, -285]);

export type LngLatAlt = [number, number, number];
export type ScenePoint = [number, number, number];

export function projectLngLat([lng, lat, altitude = 0]: LngLatAlt): ScenePoint {
  const projected = projection([lng, lat]);

  if (!projected) {
    return [0, altitude * 0.05, 0];
  }

  const [x, y] = projected;
  return [-x, altitude * 0.05, -y];
}

export function projectLngLatLine(points: LngLatAlt[], yOffset = 7): ScenePoint[] {
  return points.map((point) => {
    const [x, y, z] = projectLngLat(point);
    return [x, y + yOffset, z];
  });
}

export function unprojectScenePoint([x, _y, z]: ScenePoint, altitude = -1.5): LngLatAlt {
  const invert = projection.invert;
  const inverted = invert ? invert([-x, -z]) : null;

  if (!inverted) {
    const [lngCenter, latCenter] = projection.center();
    return [Number(lngCenter.toFixed(8)), Number(latCenter.toFixed(8)), altitude];
  }

  const [lng, lat] = inverted;
  return [Number(lng.toFixed(8)), Number(lat.toFixed(8)), altitude];
}
