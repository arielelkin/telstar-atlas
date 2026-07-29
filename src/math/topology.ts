import type {
  BallRecord,
  DualEdge,
  DualGraph,
  Edge,
  FaceKind,
  PentagonComponent,
  PentagonDistanceData,
  TopologyMetadata,
} from "../domain/types";

interface MutableEdge {
  readonly vertices: [number, number];
  readonly faceIndices: number[];
}

const edgeKey = (a: number, b: number): string =>
  a < b ? `${a}:${b}` : `${b}:${a}`;

const faceKind = (sideCount: number): FaceKind => {
  if (sideCount === 5) return "pentagon";
  if (sideCount === 6) return "hexagon";
  throw new RangeError(`Dual nodes require 5- or 6-sided faces; got ${sideCount}.`);
};

function sortedUnique(values: Iterable<number>): number[] {
  return [...new Set(values)].sort((a, b) => a - b);
}

export function buildEdges(faces: readonly (readonly number[])[]): readonly Edge[] {
  const edgeMap = new Map<string, MutableEdge>();

  faces.forEach((face, faceIndex) => {
    for (let index = 0; index < face.length; index += 1) {
      const a = face[index];
      const b = face[(index + 1) % face.length];
      if (a === undefined || b === undefined) continue;
      const key = edgeKey(a, b);
      const existing = edgeMap.get(key);
      if (existing) {
        if (!existing.faceIndices.includes(faceIndex)) {
          existing.faceIndices.push(faceIndex);
        }
      } else {
        edgeMap.set(key, {
          vertices: a < b ? [a, b] : [b, a],
          faceIndices: [faceIndex],
        });
      }
    }
  });

  return [...edgeMap.values()]
    .sort(
      (left, right) =>
        left.vertices[0] - right.vertices[0] ||
        left.vertices[1] - right.vertices[1],
    )
    .map((edge) => ({
      vertices: edge.vertices,
      faceIndices: [...edge.faceIndices].sort((a, b) => a - b),
    }));
}

export function buildVertexAdjacency(
  vertexCount: number,
  edges: readonly Edge[],
): readonly (readonly number[])[] {
  const adjacency = Array.from({ length: vertexCount }, () => new Set<number>());
  for (const edge of edges) {
    const [a, b] = edge.vertices;
    adjacency[a]?.add(b);
    adjacency[b]?.add(a);
  }
  return adjacency.map((neighbors) => sortedUnique(neighbors));
}

export function buildFaceAdjacency(
  faceCount: number,
  edges: readonly Edge[],
): readonly (readonly number[])[] {
  const adjacency = Array.from({ length: faceCount }, () => new Set<number>());
  for (const edge of edges) {
    if (edge.faceIndices.length !== 2) continue;
    const a = edge.faceIndices[0];
    const b = edge.faceIndices[1];
    if (a === undefined || b === undefined) continue;
    adjacency[a]?.add(b);
    adjacency[b]?.add(a);
  }
  return adjacency.map((neighbors) => sortedUnique(neighbors));
}

export function buildDualGraph(
  faces: readonly (readonly number[])[],
  edges: readonly Edge[],
  faceAdjacency: readonly (readonly number[])[],
): DualGraph {
  const nodes = faces.map((face, faceIndex) => ({
    faceIndex,
    kind: faceKind(face.length),
    sideCount: face.length,
  }));
  const dualEdges: DualEdge[] = [];

  edges.forEach((edge, edgeIndex) => {
    if (edge.faceIndices.length !== 2) return;
    const a = edge.faceIndices[0];
    const b = edge.faceIndices[1];
    if (a === undefined || b === undefined) return;
    dualEdges.push({ edgeIndex, faceIndices: [a, b] });
  });

  return { nodes, edges: dualEdges, adjacency: faceAdjacency };
}

function connectedComponents(
  adjacency: readonly (readonly number[])[],
): readonly (readonly number[])[] {
  const seen = new Set<number>();
  const components: number[][] = [];

  for (let start = 0; start < adjacency.length; start += 1) {
    if (seen.has(start)) continue;
    const component: number[] = [];
    const queue = [start];
    seen.add(start);
    for (let cursor = 0; cursor < queue.length; cursor += 1) {
      const current = queue[cursor];
      if (current === undefined) continue;
      component.push(current);
      for (const neighbor of adjacency[current] ?? []) {
        if (seen.has(neighbor)) continue;
        seen.add(neighbor);
        queue.push(neighbor);
      }
    }
    components.push(component.sort((a, b) => a - b));
  }
  return components;
}

function componentLabel(
  component: readonly number[],
  adjacency: readonly (readonly number[])[],
): Pick<PentagonComponent, "kind" | "label"> {
  if (component.length === 1) return { kind: "isolated", label: "P" };
  const componentSet = new Set(component);
  let twiceEdgeCount = 0;
  let maximumDegree = 0;
  for (const node of component) {
    const degree = (adjacency[node] ?? []).filter((neighbor) =>
      componentSet.has(neighbor),
    ).length;
    twiceEdgeCount += degree;
    maximumDegree = Math.max(maximumDegree, degree);
  }
  const isPath =
    maximumDegree <= 2 && twiceEdgeCount / 2 === component.length - 1;
  return {
    kind: isPath ? "path" : "branched",
    label: `${isPath ? "P" : "B"}${component.length}`,
  };
}

export function formatPentagonComponentSignature(
  components: readonly PentagonComponent[],
): string {
  const counts = new Map<string, { count: number; size: number; rank: number }>();
  for (const component of components) {
    const existing = counts.get(component.label);
    counts.set(component.label, {
      count: (existing?.count ?? 0) + 1,
      size: component.size,
      rank: component.kind === "isolated" ? 0 : component.kind === "path" ? 1 : 2,
    });
  }
  return [...counts.entries()]
    .sort(
      ([leftLabel, left], [rightLabel, right]) =>
        left.size - right.size ||
        left.rank - right.rank ||
        leftLabel.localeCompare(rightLabel),
    )
    .map(([label, { count }]) => `${count > 1 ? `${count}*` : ""}${label}`)
    .join("+");
}

function shortestDistances(
  start: number,
  adjacency: readonly (readonly number[])[],
): readonly number[] {
  const distances = Array.from({ length: adjacency.length }, () => Infinity);
  distances[start] = 0;
  const queue = [start];
  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const current = queue[cursor];
    if (current === undefined) continue;
    const nextDistance = (distances[current] ?? Infinity) + 1;
    for (const neighbor of adjacency[current] ?? []) {
      if ((distances[neighbor] ?? Infinity) !== Infinity) continue;
      distances[neighbor] = nextDistance;
      queue.push(neighbor);
    }
  }
  return distances;
}

export function calculatePentagonDistances(
  pentagonFaceIndices: readonly number[],
  faceAdjacency: readonly (readonly number[])[],
): PentagonDistanceData {
  const matrix = pentagonFaceIndices.map((faceIndex) => {
    const allDistances = shortestDistances(faceIndex, faceAdjacency);
    return pentagonFaceIndices.map(
      (otherFaceIndex) => allDistances[otherFaceIndex] ?? Infinity,
    );
  });
  const distribution: Record<number, number> = {};
  const finiteDistances: number[] = [];
  for (let left = 0; left < matrix.length; left += 1) {
    for (let right = left + 1; right < matrix.length; right += 1) {
      const distance = matrix[left]?.[right] ?? Infinity;
      if (!Number.isFinite(distance)) continue;
      distribution[distance] = (distribution[distance] ?? 0) + 1;
      finiteDistances.push(distance);
    }
  }
  return {
    matrix,
    distribution,
    minimum: finiteDistances.length > 0 ? Math.min(...finiteDistances) : 0,
    maximum: finiteDistances.length > 0 ? Math.max(...finiteDistances) : 0,
  };
}

export function deriveTopology(ball: BallRecord): TopologyMetadata {
  const edges = buildEdges(ball.faces);
  const vertexAdjacency = buildVertexAdjacency(ball.vertices.length, edges);
  const faceAdjacency = buildFaceAdjacency(ball.faces.length, edges);
  const pentagonFaceIndices = ball.faces
    .map((face, faceIndex) => (face.length === 5 ? faceIndex : -1))
    .filter((faceIndex) => faceIndex >= 0);
  const pentagonIndexByFace = new Map(
    pentagonFaceIndices.map((faceIndex, pentagonIndex) => [
      faceIndex,
      pentagonIndex,
    ]),
  );
  const pentagonAdjacencySets = pentagonFaceIndices.map(() => new Set<number>());
  const pentagonAdjacencyEdges: [number, number][] = [];

  for (const edge of edges) {
    if (edge.faceIndices.length !== 2) continue;
    const leftFace = edge.faceIndices[0];
    const rightFace = edge.faceIndices[1];
    if (leftFace === undefined || rightFace === undefined) continue;
    const left = pentagonIndexByFace.get(leftFace);
    const right = pentagonIndexByFace.get(rightFace);
    if (left === undefined || right === undefined) continue;
    pentagonAdjacencySets[left]?.add(right);
    pentagonAdjacencySets[right]?.add(left);
    pentagonAdjacencyEdges.push(left < right ? [left, right] : [right, left]);
  }
  pentagonAdjacencyEdges.sort(
    (left, right) => left[0] - right[0] || left[1] - right[1],
  );
  const pentagonAdjacency = pentagonAdjacencySets.map((neighbors) =>
    sortedUnique(neighbors),
  );
  const pentagonComponents = connectedComponents(pentagonAdjacency).map(
    (pentagonIndices): PentagonComponent => {
      const classification = componentLabel(
        pentagonIndices,
        pentagonAdjacency,
      );
      return {
        pentagonIndices,
        faceIndices: pentagonIndices.map(
          (pentagonIndex) => pentagonFaceIndices[pentagonIndex] ?? -1,
        ),
        size: pentagonIndices.length,
        ...classification,
      };
    },
  );
  const pentagonCount = pentagonFaceIndices.length;
  const hexagonCount = ball.faces.filter((face) => face.length === 6).length;

  return {
    vertexCount: ball.vertices.length,
    edgeCount: edges.length,
    faceCount: ball.faces.length,
    pentagonCount,
    hexagonCount,
    eulerCharacteristic: ball.vertices.length - edges.length + ball.faces.length,
    edges,
    vertexAdjacency,
    faceAdjacency,
    dual: buildDualGraph(ball.faces, edges, faceAdjacency),
    pentagonFaceIndices,
    pentagonAdjacency,
    pentagonAdjacencyEdges,
    pentagonComponents,
    pentagonPairDistances: calculatePentagonDistances(
      pentagonFaceIndices,
      faceAdjacency,
    ),
    pentagonPentagonEdgeCount: pentagonAdjacencyEdges.length,
    isolatedPentagonRule: pentagonAdjacencyEdges.length === 0,
    largestPentagonCluster: Math.max(
      0,
      ...pentagonComponents.map((component) => component.size),
    ),
    derivedPentagonSignature:
      formatPentagonComponentSignature(pentagonComponents),
  };
}
