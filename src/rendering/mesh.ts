import { edgeKey } from "./topology";
import type { BallGeometry, Mesh, SmoothingDepth, Vec3 } from "./types";

interface MutableEdge {
  readonly a: number;
  readonly b: number;
  readonly faces: number[];
}

const MAX_CACHED_BALLS = 16;
const meshCache = new Map<object, Map<SmoothingDepth, Mesh>>();

function markRecentlyUsed(
  key: object,
  levels: Map<SmoothingDepth, Mesh>,
): void {
  meshCache.delete(key);
  meshCache.set(key, levels);
  while (meshCache.size > MAX_CACHED_BALLS) {
    const oldest = meshCache.keys().next().value as object | undefined;
    if (oldest === undefined) break;
    meshCache.delete(oldest);
  }
}

function add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function scale(v: Vec3, factor: number): Vec3 {
  return [v[0] * factor, v[1] * factor, v[2] * factor];
}

function average(points: readonly Vec3[]): Vec3 {
  if (points.length === 0) return [0, 0, 0];
  let result: Vec3 = [0, 0, 0];
  for (const point of points) result = add(result, point);
  return scale(result, 1 / points.length);
}

function initialMesh(ball: BallGeometry): Mesh {
  return {
    vertices: ball.vertices.map((vertex) => [...vertex] as Vec3),
    faces: ball.faces.map((face) => [...face]),
    sourceFaces: ball.faces.map((_face, index) => index),
    depth: 0,
  };
}

/** One Catmull–Clark step for a closed polygon mesh. */
export function subdivideMesh(mesh: Mesh): Mesh {
  const facePoints = mesh.faces.map((face) =>
    average(face.map((index) => mesh.vertices[index] ?? [0, 0, 0])),
  );
  const edges = new Map<string, MutableEdge>();
  const vertexFaces = mesh.vertices.map(() => [] as number[]);
  const vertexEdges = mesh.vertices.map(() => new Set<string>());

  mesh.faces.forEach((face, faceIndex) => {
    for (const vertexIndex of face) vertexFaces[vertexIndex]?.push(faceIndex);
    face.forEach((a, index) => {
      const b = face[(index + 1) % face.length];
      if (b === undefined) return;
      const key = edgeKey(a, b);
      let edge = edges.get(key);
      if (!edge) {
        edge = { a: Math.min(a, b), b: Math.max(a, b), faces: [] };
        edges.set(key, edge);
      }
      edge.faces.push(faceIndex);
      vertexEdges[a]?.add(key);
      vertexEdges[b]?.add(key);
    });
  });

  const nextVertices: Vec3[] = [];
  const facePointIndices = facePoints.map((point) => {
    nextVertices.push(point);
    return nextVertices.length - 1;
  });
  const edgePointIndices = new Map<string, number>();
  for (const [key, edge] of edges) {
    const endpoints = average([
      mesh.vertices[edge.a] ?? [0, 0, 0],
      mesh.vertices[edge.b] ?? [0, 0, 0],
    ]);
    const point =
      edge.faces.length === 2
        ? average([
            endpoints,
            average(
              edge.faces.map((index) => facePoints[index] ?? [0, 0, 0]),
            ),
          ])
        : endpoints;
    nextVertices.push(point);
    edgePointIndices.set(key, nextVertices.length - 1);
  }

  const vertexPointIndices = mesh.vertices.map((vertex, vertexIndex) => {
    const incidentFaces = vertexFaces[vertexIndex] ?? [];
    const incidentEdgeKeys = [...(vertexEdges[vertexIndex] ?? [])];
    let point = vertex;
    if (incidentFaces.length >= 3) {
      const faceAverage = average(
        incidentFaces.map((index) => facePoints[index] ?? [0, 0, 0]),
      );
      const edgeAverage = average(
        incidentEdgeKeys.map((key) => {
          const edge = edges.get(key);
          return edge
            ? average([
                mesh.vertices[edge.a] ?? [0, 0, 0],
                mesh.vertices[edge.b] ?? [0, 0, 0],
              ])
            : vertex;
        }),
      );
      const n = incidentFaces.length;
      point = scale(
        add(add(faceAverage, scale(edgeAverage, 2)), scale(vertex, n - 3)),
        1 / n,
      );
    }
    nextVertices.push(point);
    return nextVertices.length - 1;
  });

  const nextFaces: number[][] = [];
  const nextSources: number[] = [];
  mesh.faces.forEach((face, faceIndex) => {
    face.forEach((vertex, index) => {
      const previous = face[(index - 1 + face.length) % face.length];
      const next = face[(index + 1) % face.length];
      if (previous === undefined || next === undefined) return;
      const previousEdge = edgePointIndices.get(edgeKey(previous, vertex));
      const nextEdge = edgePointIndices.get(edgeKey(vertex, next));
      const vertexPoint = vertexPointIndices[vertex];
      const facePoint = facePointIndices[faceIndex];
      if (
        previousEdge === undefined ||
        nextEdge === undefined ||
        vertexPoint === undefined ||
        facePoint === undefined
      ) {
        return;
      }
      nextFaces.push([previousEdge, vertexPoint, nextEdge, facePoint]);
      nextSources.push(mesh.sourceFaces[faceIndex] ?? faceIndex);
    });
  });

  const nextDepth = Math.min(3, mesh.depth + 1) as SmoothingDepth;
  return {
    vertices: nextVertices,
    faces: nextFaces,
    sourceFaces: nextSources,
    depth: nextDepth,
  };
}

export function getSmoothedMesh(
  ball: BallGeometry,
  depth: SmoothingDepth,
): Mesh {
  const key = ball as object;
  let levels = meshCache.get(key);
  if (!levels) {
    levels = new Map<SmoothingDepth, Mesh>();
    levels.set(0, initialMesh(ball));
  }
  markRecentlyUsed(key, levels);
  const existing = levels.get(depth);
  if (existing) return existing;

  let current = levels.get(0);
  if (!current) {
    current = initialMesh(ball);
    levels.set(0, current);
  }
  for (let level = 1; level <= depth; level += 1) {
    const typedLevel = level as SmoothingDepth;
    const cached = levels.get(typedLevel);
    current = cached ?? subdivideMesh(current);
    if (!cached) levels.set(typedLevel, current);
  }
  return current;
}

export function clearMeshCache(ball: BallGeometry): void {
  meshCache.delete(ball as object);
}
