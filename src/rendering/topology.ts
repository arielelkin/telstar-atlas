import type { BallGeometry, Mesh, Vec3 } from "./types";

export interface MeshEdge {
  readonly a: number;
  readonly b: number;
  readonly faces: readonly number[];
}

export interface DualGeometry {
  readonly vertices: readonly Vec3[];
  readonly edges: readonly (readonly [number, number])[];
  readonly faceSizes: readonly number[];
}

export function edgeKey(a: number, b: number): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

export function valveFaceIndex(ball: BallGeometry): number {
  return ball.valveFaceIndex ?? ball.valve ?? -1;
}

export function buildMeshEdges(
  faces: readonly (readonly number[])[],
): MeshEdge[] {
  const edges = new Map<string, { a: number; b: number; faces: number[] }>();
  faces.forEach((face, faceIndex) => {
    face.forEach((a, index) => {
      const b = face[(index + 1) % face.length];
      if (b === undefined) return;
      const key = edgeKey(a, b);
      const existing = edges.get(key);
      if (existing) {
        existing.faces.push(faceIndex);
      } else {
        edges.set(key, { a: Math.min(a, b), b: Math.max(a, b), faces: [faceIndex] });
      }
    });
  });
  return [...edges.values()];
}

export function edgeSourceFaces(edge: MeshEdge, mesh: Mesh): number[] {
  return [
    ...new Set(
      edge.faces
        .map((faceIndex) => mesh.sourceFaces[faceIndex])
        .filter((index): index is number => index !== undefined),
    ),
  ];
}

export function isPanelBoundary(edge: MeshEdge, mesh: Mesh): boolean {
  return edge.faces.length === 1 || edgeSourceFaces(edge, mesh).length > 1;
}

export function isPentagonPentagonEdge(
  edge: MeshEdge,
  mesh: Mesh,
  originalFaces: BallGeometry["faces"],
): boolean {
  const sources = edgeSourceFaces(edge, mesh);
  return (
    sources.length === 2 &&
    sources.every((source) => originalFaces[source]?.length === 5)
  );
}

export function faceCenter(
  face: readonly number[],
  vertices: readonly Vec3[],
): Vec3 {
  if (face.length === 0) return [0, 0, 0];
  let x = 0;
  let y = 0;
  let z = 0;
  for (const index of face) {
    const vertex = vertices[index];
    if (!vertex) continue;
    x += vertex[0];
    y += vertex[1];
    z += vertex[2];
  }
  return [x / face.length, y / face.length, z / face.length];
}

export function buildDualGeometry(ball: BallGeometry): DualGeometry {
  const vertices = ball.faces.map((face) => faceCenter(face, ball.vertices));
  const edges = buildMeshEdges(ball.faces)
    .filter((edge) => edge.faces.length === 2)
    .map((edge): readonly [number, number] => [
      edge.faces[0] ?? 0,
      edge.faces[1] ?? 0,
    ]);
  return {
    vertices,
    edges,
    faceSizes: ball.faces.map((face) => face.length),
  };
}
