import { getSmoothedMesh } from "./mesh";
import { resolvePalette } from "./palette";
import {
  DEFAULT_CANONICAL_ORIENTATION,
  normalizeQuaternion,
} from "./quaternion";
import {
  averageProjectedPoint,
  measureVertices,
  projectVertices,
} from "./projection";
import {
  buildDualGeometry,
  buildMeshEdges,
  edgeKey,
  isPanelBoundary,
  isPentagonPentagonEdge,
  valveFaceIndex,
} from "./topology";
import type {
  BallGeometry,
  Mesh,
  ProjectedVertex,
  RenderPalette,
  SvgExportOptions,
  ViewState,
} from "./types";

function escapeXml(text: string): string {
  return text.replace(
    /[<>&'"]/g,
    (character) =>
      ({
        "<": "&lt;",
        ">": "&gt;",
        "&": "&amp;",
        "'": "&apos;",
        '"': "&quot;",
      })[character] ?? character,
  );
}

function pointsAttribute(
  face: readonly number[],
  projected: readonly ProjectedVertex[],
): string {
  return face
    .map((index) => projected[index])
    .filter((point): point is ProjectedVertex => point !== undefined)
    .map(({ x, y }) => `${x.toFixed(2)},${y.toFixed(2)}`)
    .join(" ");
}

function faceDepth(
  face: readonly number[],
  projected: readonly ProjectedVertex[],
): number {
  return averageProjectedPoint(face, projected).z;
}

function panelElements(
  ball: BallGeometry,
  mesh: Mesh,
  projected: readonly ProjectedVertex[],
  palette: RenderPalette,
): string[] {
  const edgeKinds = new Map<string, "seam" | "pentagon-pentagon">();
  for (const edge of buildMeshEdges(mesh.faces)) {
    if (isPentagonPentagonEdge(edge, mesh, ball.faces)) {
      edgeKinds.set(edgeKey(edge.a, edge.b), "pentagon-pentagon");
    } else if (isPanelBoundary(edge, mesh)) {
      edgeKinds.set(edgeKey(edge.a, edge.b), "seam");
    }
  }
  const ordered = mesh.faces
    .map((face, index) => ({ face, index, depth: faceDepth(face, projected) }))
    .sort((a, b) => a.depth - b.depth);
  const elements: string[] = [];

  for (const { face, index } of ordered) {
    const source = mesh.sourceFaces[index] ?? index;
    const fill =
      ball.faces[source]?.length === 5 ? palette.pentagon : palette.hexagon;
    elements.push(
      `<polygon points="${pointsAttribute(face, projected)}" fill="${fill}" stroke="${fill}" stroke-width="1.25" stroke-linejoin="round"/>`,
    );
    face.forEach((a, edgeIndex) => {
      const b = face[(edgeIndex + 1) % face.length];
      if (b === undefined) return;
      const kind = edgeKinds.get(edgeKey(a, b));
      if (!kind) return;
      const from = projected[a];
      const to = projected[b];
      if (!from || !to) return;
      const stroke =
        kind === "pentagon-pentagon"
          ? palette.pentagonEdge
          : palette.seam;
      const width = kind === "pentagon-pentagon" ? 3.5 : 1.5;
      elements.push(
        `<line x1="${from.x.toFixed(2)}" y1="${from.y.toFixed(2)}" x2="${to.x.toFixed(2)}" y2="${to.y.toFixed(2)}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round"/>`,
      );
    });
  }

  const valve = valveFaceIndex(ball);
  const valveFaces = mesh.faces.filter(
    (_face, index) => mesh.sourceFaces[index] === valve,
  );
  const valveIndices = [...new Set(valveFaces.flat())];
  if (valveIndices.length > 0) {
    const valve = averageProjectedPoint(valveIndices, projected);
    if (valve.z >= 0) {
      elements.push(
        `<circle cx="${valve.x.toFixed(2)}" cy="${valve.y.toFixed(2)}" r="4.5" fill="${palette.valve}" stroke="${palette.hexagon}" stroke-width="1.5"/>`,
      );
    }
  }
  return elements;
}

function primalElements(
  ball: BallGeometry,
  projected: readonly ProjectedVertex[],
  palette: RenderPalette,
): string[] {
  const ordered = ball.faces
    .map((face) => ({ face, depth: faceDepth(face, projected) }))
    .sort((a, b) => a.depth - b.depth);
  const elements: string[] = [];
  for (const { face, depth } of ordered) {
    elements.push(
      `<polygon points="${pointsAttribute(face, projected)}" fill="${palette.background}" fill-opacity="${depth < 0 ? "0.72" : "0.94"}" stroke="${palette.seam}" stroke-width="1.6" stroke-linejoin="round"/>`,
    );
    for (const index of face) {
      const point = projected[index];
      if (!point) continue;
      elements.push(
        `<circle cx="${point.x.toFixed(2)}" cy="${point.y.toFixed(2)}" r="2.5" fill="${palette.vertex}"/>`,
      );
    }
  }
  return elements;
}

function dualElements(
  ball: BallGeometry,
  viewState: ViewState,
  width: number,
  height: number,
  palette: RenderPalette,
): string[] {
  const dual = buildDualGeometry(ball);
  const projected = projectVertices(dual.vertices, {
    width,
    height,
    orientation: viewState.orientation,
    zoom: viewState.zoom,
    projection: viewState.projection,
    bounds: measureVertices(ball.vertices),
  });
  const radius = Math.max(
    1,
    ...projected.map((point) => Math.abs(point.z)),
  );
  const elements: string[] = [];
  const orderedEdges = dual.edges
    .map(([a, b]) => ({
      a,
      b,
      depth: ((projected[a]?.z ?? 0) + (projected[b]?.z ?? 0)) / 2,
    }))
    .sort((a, b) => a.depth - b.depth);
  for (const { a, b, depth } of orderedEdges) {
    const from = projected[a];
    const to = projected[b];
    if (!from || !to) continue;
    const opacity = 0.2 + 0.75 * ((depth / radius + 1) / 2);
    elements.push(
      `<line x1="${from.x.toFixed(2)}" y1="${from.y.toFixed(2)}" x2="${to.x.toFixed(2)}" y2="${to.y.toFixed(2)}" stroke="${palette.seam}" stroke-width="1.5" stroke-linecap="round" opacity="${opacity.toFixed(3)}"/>`,
    );
  }
  projected
    .map((point, index) => ({ point, index }))
    .sort((a, b) => a.point.z - b.point.z)
    .forEach(({ point, index }) => {
      const pentagon = dual.faceSizes[index] === 5;
      const opacity = 0.35 + 0.65 * ((point.z / radius + 1) / 2);
      elements.push(
        `<circle cx="${point.x.toFixed(2)}" cy="${point.y.toFixed(2)}" r="${pentagon ? "5" : "3.5"}" fill="${pentagon ? palette.dualPentagon : palette.dualHexagon}" opacity="${opacity.toFixed(3)}"/>`,
      );
    });
  return elements;
}

export function ballToSvg(
  ball: BallGeometry,
  options: SvgExportOptions = {},
): string {
  const width = options.width ?? 900;
  const height = options.height ?? 900;
  const mode = options.mode ?? "panel";
  const palette = resolvePalette(options.palette);
  const viewState: ViewState = {
    orientation: normalizeQuaternion(
      options.viewState?.orientation ?? DEFAULT_CANONICAL_ORIENTATION,
    ),
    zoom: options.viewState?.zoom ?? 1,
    projection: options.viewState?.projection ?? "perspective",
  };
  let elements: string[];
  if (mode === "dual") {
    elements = dualElements(ball, viewState, width, height, palette);
  } else {
    const mesh = getSmoothedMesh(
      ball,
      mode === "panel" ? (options.smoothing ?? 0) : 0,
    );
    const projected = projectVertices(mesh.vertices, {
      width,
      height,
      orientation: viewState.orientation,
      zoom: viewState.zoom,
      projection: viewState.projection,
      bounds: measureVertices(ball.vertices),
    });
    elements =
      mode === "panel"
        ? panelElements(ball, mesh, projected, palette)
        : primalElements(ball, projected, palette);
  }
  const title = escapeXml(options.title ?? "Fullerene ball");
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title">`,
    `<title id="title">${title}</title>`,
    `<rect width="100%" height="100%" fill="${palette.background}"/>`,
    ...elements,
    "</svg>",
  ].join("\n");
}

/** Call this from a visible download control; it does not install UI handlers. */
export function downloadSvg(
  svg: string,
  filename = "telstar-ball.svg",
): void {
  const url = URL.createObjectURL(
    new Blob([svg], { type: "image/svg+xml;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
