import { rotateVector } from "./quaternion";
import type { ProjectedVertex, Quaternion, Vec3 } from "./types";

export interface ProjectionBounds {
  readonly center: Vec3;
  readonly radius: number;
}

export interface ProjectionOptions {
  readonly width: number;
  readonly height: number;
  readonly orientation: Quaternion;
  readonly zoom: number;
  readonly projection: "perspective" | "orthographic";
  readonly bounds?: ProjectionBounds;
  /** Camera distance in normalized radii. Must be greater than one. */
  readonly cameraDistance?: number;
}

export function measureVertices(vertices: readonly Vec3[]): ProjectionBounds {
  if (vertices.length === 0) return { center: [0, 0, 0], radius: 1 };
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  for (const [x, y, z] of vertices) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    minZ = Math.min(minZ, z);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
    maxZ = Math.max(maxZ, z);
  }
  const center: Vec3 = [
    (minX + maxX) / 2,
    (minY + maxY) / 2,
    (minZ + maxZ) / 2,
  ];
  let radius = 0;
  for (const [x, y, z] of vertices) {
    radius = Math.max(
      radius,
      Math.hypot(x - center[0], y - center[1], z - center[2]),
    );
  }
  return { center, radius: Math.max(radius, Number.EPSILON) };
}

/**
 * Projects all vertices in one pass. Callers should reuse the returned array
 * for depth sorting, fills, edges, labels, and hit testing during that frame.
 */
export function projectVertices(
  vertices: readonly Vec3[],
  options: ProjectionOptions,
): ProjectedVertex[] {
  const bounds = options.bounds ?? measureVertices(vertices);
  const baseScale =
    (Math.min(options.width, options.height) * 0.42 * options.zoom) /
    bounds.radius;
  const cameraDistance = Math.max(1.25, options.cameraDistance ?? 5);

  return vertices.map((vertex) => {
    const centered: Vec3 = [
      vertex[0] - bounds.center[0],
      vertex[1] - bounds.center[1],
      vertex[2] - bounds.center[2],
    ];
    const rotated = rotateVector(centered, options.orientation);
    const normalizedDepth = rotated[2] / bounds.radius;
    const perspective =
      options.projection === "perspective"
        ? cameraDistance / (cameraDistance - normalizedDepth)
        : 1;
    const scale = baseScale * perspective;
    return {
      x: options.width / 2 + rotated[0] * scale,
      y: options.height / 2 - rotated[1] * scale,
      z: rotated[2],
      scale,
    };
  });
}

export function averageProjectedPoint(
  indices: readonly number[],
  projected: readonly ProjectedVertex[],
): ProjectedVertex {
  if (indices.length === 0) return { x: 0, y: 0, z: 0, scale: 1 };
  let x = 0;
  let y = 0;
  let z = 0;
  let scale = 0;
  for (const index of indices) {
    const point = projected[index];
    if (!point) continue;
    x += point.x;
    y += point.y;
    z += point.z;
    scale += point.scale;
  }
  return {
    x: x / indices.length,
    y: y / indices.length,
    z: z / indices.length,
    scale: scale / indices.length,
  };
}
