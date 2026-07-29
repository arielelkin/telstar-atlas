import type { BallSummary, PentagonGraph } from "./contracts";

const SVG_NS = "http://www.w3.org/2000/svg";
const NODE_COUNT = 12;

function graphStructure(graph: PentagonGraph): {
  readonly adjacency: readonly (readonly number[])[];
  readonly components: readonly (readonly number[])[];
} {
  const adjacency = Array.from({ length: NODE_COUNT }, () => [] as number[]);
  for (const [left, right] of graph.edges) {
    if (adjacency[left] !== undefined && adjacency[right] !== undefined) {
      adjacency[left].push(right);
      adjacency[right].push(left);
    }
  }
  const seen = new Set<number>();
  const components: number[][] = [];
  for (let start = 0; start < NODE_COUNT; start += 1) {
    if (seen.has(start)) continue;
    const queue = [start];
    const component: number[] = [];
    seen.add(start);
    while (queue.length > 0) {
      const node = queue.shift();
      if (node === undefined) break;
      component.push(node);
      for (const neighbor of adjacency[node] ?? []) {
        if (!seen.has(neighbor)) {
          seen.add(neighbor);
          queue.push(neighbor);
        }
      }
    }
    components.push(component);
  }
  components.sort((left, right) => {
    const leftDegrees = left
      .map((node) => adjacency[node]?.length ?? 0)
      .sort((a, b) => b - a)
      .join("");
    const rightDegrees = right
      .map((node) => adjacency[node]?.length ?? 0)
      .sort((a, b) => b - a)
      .join("");
    return (
      right.length - left.length ||
      leftDegrees.localeCompare(rightDegrees) ||
      (left[0] ?? 0) - (right[0] ?? 0)
    );
  });
  return {
    adjacency: adjacency.map((neighbors) => [...neighbors].sort((a, b) => a - b)),
    components,
  };
}

function componentOrder(
  component: readonly number[],
  adjacency: readonly (readonly number[])[],
): readonly number[] {
  if (component.length <= 1) return component;
  const componentSet = new Set(component);
  const degrees = (node: number): number =>
    (adjacency[node] ?? []).filter((neighbor) => componentSet.has(neighbor)).length;
  const edgeCount =
    component.reduce((total, node) => total + degrees(node), 0) / 2;
  const path =
    edgeCount === component.length - 1 &&
    component.every((node) => degrees(node) <= 2);
  if (path) {
    const start =
      component
        .filter((node) => degrees(node) === 1)
        .sort((a, b) => a - b)[0] ?? component[0];
    if (start === undefined) return component;
    const ordered = [start];
    let previous = -1;
    let current = start;
    while (ordered.length < component.length) {
      const next = (adjacency[current] ?? [])
        .filter((node) => componentSet.has(node) && node !== previous)
        .sort((a, b) => a - b)[0];
      if (next === undefined || ordered.includes(next)) break;
      ordered.push(next);
      previous = current;
      current = next;
    }
    return ordered;
  }
  return [...component].sort(
    (left, right) =>
      degrees(right) - degrees(left) ||
      (adjacency[right] ?? []).reduce((sum, node) => sum + degrees(node), 0) -
        (adjacency[left] ?? []).reduce((sum, node) => sum + degrees(node), 0) ||
      left - right,
  );
}

function layoutGraph(graph: PentagonGraph): readonly (readonly [number, number])[] {
  const { adjacency, components } = graphStructure(graph);
  const points: Array<readonly [number, number]> = Array.from(
    { length: NODE_COUNT },
    () => [50, 50],
  );
  const columns =
    components.length <= 2 ? components.length : components.length <= 6 ? 3 : 4;
  const rows = Math.ceil(components.length / Math.max(1, columns));
  const cellWidth = 88 / Math.max(1, columns);
  const cellHeight = 84 / Math.max(1, rows);

  components.forEach((component, componentIndex) => {
    const column = componentIndex % Math.max(1, columns);
    const row = Math.floor(componentIndex / Math.max(1, columns));
    const centerX = 6 + cellWidth * (column + 0.5);
    const centerY = 8 + cellHeight * (row + 0.5);
    const order = componentOrder(component, adjacency);
    const radius = Math.max(3, Math.min(cellWidth, cellHeight) * 0.32);
    const componentEdges =
      component.reduce(
        (sum, node) =>
          sum +
          (adjacency[node] ?? []).filter((neighbor) => component.includes(neighbor))
            .length,
        0,
      ) / 2;
    const isPath =
      componentEdges === component.length - 1 &&
      component.every(
        (node) =>
          (adjacency[node] ?? []).filter((neighbor) => component.includes(neighbor))
            .length <= 2,
      );
    order.forEach((node, nodeIndex) => {
      if (order.length === 1) {
        points[node] = [centerX, centerY];
      } else if (isPath) {
        points[node] = [
          centerX - radius + (2 * radius * nodeIndex) / (order.length - 1),
          centerY,
        ];
      } else {
        const angle = -Math.PI / 2 + (nodeIndex / order.length) * Math.PI * 2;
        points[node] = [
          centerX + Math.cos(angle) * radius,
          centerY + Math.sin(angle) * radius,
        ];
      }
    });
  });
  return points;
}

export function createPentagonGraphSvg(
  ball: BallSummary,
  label = `Pentagon adjacency graph for ball ${ball.id}: ${ball.adjacentPentagonPairs} adjacent pairs`,
): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", label);
  svg.classList.add("pentagon-graph");

  const points = layoutGraph(ball.pentagonGraph);
  for (const [left, right] of ball.pentagonGraph.edges) {
    if (left < 0 || right < 0 || left >= NODE_COUNT || right >= NODE_COUNT) continue;
    const [x1, y1] = points[left] ?? [50, 50];
    const [x2, y2] = points[right] ?? [50, 50];
    const edge = document.createElementNS(SVG_NS, "line");
    edge.setAttribute("x1", String(x1));
    edge.setAttribute("y1", String(y1));
    edge.setAttribute("x2", String(x2));
    edge.setAttribute("y2", String(y2));
    edge.classList.add("pentagon-graph__edge");
    svg.append(edge);
  }

  for (let node = 0; node < NODE_COUNT; node += 1) {
    const [x, y] = points[node] ?? [50, 50];
    const circle = document.createElementNS(SVG_NS, "circle");
    circle.setAttribute("cx", String(x));
    circle.setAttribute("cy", String(y));
    circle.setAttribute("r", "4");
    circle.classList.add("pentagon-graph__node");
    svg.append(circle);
  }
  return svg;
}
