import {
  DEFAULT_CANONICAL_ORIENTATION,
  IDENTITY_QUATERNION,
  multiplyQuaternions,
  normalizeQuaternion,
  quaternionFromAxisAngle,
} from "./quaternion";
import { resolvePalette } from "./palette";
import {
  averageProjectedPoint,
  measureVertices,
  projectVertices,
} from "./projection";
import { getSmoothedMesh } from "./mesh";
import {
  buildDualGeometry,
  buildMeshEdges,
  edgeKey,
  faceCenter,
  isPanelBoundary,
  isPentagonPentagonEdge,
  valveFaceIndex,
} from "./topology";
import type {
  BallGeometry,
  BallRendererOptions,
  Mesh,
  ProjectedVertex,
  Quaternion,
  RenderMode,
  RenderPalette,
  SmoothingDepth,
  ViewState,
} from "./types";

const MIN_ZOOM = 0.35;
const MAX_ZOOM = 4;
type PanelEdgeKind = "internal" | "seam" | "pentagon-pentagon";
const panelEdgeKindCache = new WeakMap<Mesh, ReadonlyMap<string, PanelEdgeKind>>();

function clampZoom(zoom: number): number {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));
}

function pointerDistance(
  pointers: ReadonlyMap<number, readonly [number, number]>,
): number | undefined {
  const [a, b] = [...pointers.values()];
  if (!a || !b) return undefined;
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function normalizedViewState(state: Partial<ViewState>): ViewState {
  return {
    orientation: normalizeQuaternion(
      state.orientation ?? DEFAULT_CANONICAL_ORIENTATION,
    ),
    zoom: clampZoom(state.zoom ?? 1),
    projection: state.projection ?? "perspective",
  };
}

function polygonPath(
  context: CanvasRenderingContext2D,
  face: readonly number[],
  projected: readonly ProjectedVertex[],
): boolean {
  const first = projected[face[0] ?? -1];
  if (!first) return false;
  context.beginPath();
  context.moveTo(first.x, first.y);
  for (let index = 1; index < face.length; index += 1) {
    const point = projected[face[index] ?? -1];
    if (point) context.lineTo(point.x, point.y);
  }
  context.closePath();
  return true;
}

function faceDepth(
  face: readonly number[],
  projected: readonly ProjectedVertex[],
): number {
  return averageProjectedPoint(face, projected).z;
}

function drawPanelMode(
  context: CanvasRenderingContext2D,
  ball: BallGeometry,
  mesh: Mesh,
  projected: readonly ProjectedVertex[],
  palette: RenderPalette,
): void {
  let edgeKinds = panelEdgeKindCache.get(mesh);
  if (edgeKinds === undefined) {
    const kinds = new Map<string, PanelEdgeKind>();
    for (const edge of buildMeshEdges(mesh.faces)) {
      let kind: PanelEdgeKind = "internal";
      if (isPentagonPentagonEdge(edge, mesh, ball.faces)) {
        kind = "pentagon-pentagon";
      } else if (isPanelBoundary(edge, mesh)) {
        kind = "seam";
      }
      kinds.set(edgeKey(edge.a, edge.b), kind);
    }
    edgeKinds = kinds;
    panelEdgeKindCache.set(mesh, kinds);
  }

  const faceOrder = mesh.faces
    .map((face, index) => ({ face, index, depth: faceDepth(face, projected) }))
    .sort((a, b) => a.depth - b.depth);

  context.lineJoin = "round";
  context.lineCap = "round";
  for (const { face, index } of faceOrder) {
    if (!polygonPath(context, face, projected)) continue;
    const sourceFace = mesh.sourceFaces[index] ?? index;
    const isPentagon = ball.faces[sourceFace]?.length === 5;
    context.fillStyle = isPentagon ? palette.pentagon : palette.hexagon;
    context.fill();
    context.strokeStyle = isPentagon ? palette.pentagon : palette.hexagon;
    context.lineWidth = 1.25;
    context.stroke();

    face.forEach((a, edgeIndex) => {
      const b = face[(edgeIndex + 1) % face.length];
      if (b === undefined) return;
      const kind = edgeKinds.get(edgeKey(a, b));
      if (kind === "internal") return;
      const from = projected[a];
      const to = projected[b];
      if (!from || !to) return;
      context.beginPath();
      context.moveTo(from.x, from.y);
      context.lineTo(to.x, to.y);
      context.strokeStyle =
        kind === "pentagon-pentagon"
          ? palette.pentagonEdge
          : palette.seam;
      context.lineWidth = kind === "pentagon-pentagon" ? 3.5 : 1.5;
      context.stroke();
    });
  }

  drawValve(context, ball, mesh, projected, palette);
}

function drawValve(
  context: CanvasRenderingContext2D,
  ball: BallGeometry,
  mesh: Mesh,
  projected: readonly ProjectedVertex[],
  palette: RenderPalette,
): void {
  const valve = valveFaceIndex(ball);
  if (!ball.faces[valve]) return;
  const sourceFaces = mesh.faces.filter(
    (_face, index) => mesh.sourceFaces[index] === valve,
  );
  const indices = [...new Set(sourceFaces.flat())];
  if (indices.length === 0) return;
  const point = averageProjectedPoint(indices, projected);
  const meshCenter = faceCenter(indices, mesh.vertices);
  const ballBounds = measureVertices(ball.vertices);
  const direction: readonly [number, number, number] = [
    meshCenter[0] - ballBounds.center[0],
    meshCenter[1] - ballBounds.center[1],
    meshCenter[2] - ballBounds.center[2],
  ];
  // The average projected depth reliably suppresses the marker on the rear
  // hemisphere while retaining it at the silhouette.
  if (point.z < -Math.hypot(...direction) * 0.12) return;

  context.beginPath();
  context.arc(point.x, point.y, 4.5, 0, Math.PI * 2);
  context.fillStyle = palette.valve;
  context.fill();
  context.strokeStyle = palette.hexagon;
  context.lineWidth = 1.5;
  context.stroke();
}

function drawPrimalMode(
  context: CanvasRenderingContext2D,
  ball: BallGeometry,
  projected: readonly ProjectedVertex[],
  palette: RenderPalette,
): void {
  const orderedFaces = ball.faces
    .map((face) => ({ face, depth: faceDepth(face, projected) }))
    .sort((a, b) => a.depth - b.depth);
  context.lineJoin = "round";

  for (const { face, depth } of orderedFaces) {
    if (!polygonPath(context, face, projected)) continue;
    context.fillStyle = palette.background;
    context.globalAlpha = depth < 0 ? 0.72 : 0.94;
    context.fill();
    context.globalAlpha = 1;
    context.strokeStyle = palette.seam;
    context.lineWidth = 1.6;
    context.stroke();
    for (const index of face) {
      const point = projected[index];
      if (!point) continue;
      context.beginPath();
      context.arc(point.x, point.y, 2.5, 0, Math.PI * 2);
      context.fillStyle = palette.vertex;
      context.fill();
    }
  }
}

function drawDualMode(
  context: CanvasRenderingContext2D,
  ball: BallGeometry,
  viewState: ViewState,
  width: number,
  height: number,
  palette: RenderPalette,
): void {
  const dual = buildDualGeometry(ball);
  const bounds = measureVertices(ball.vertices);
  const projected = projectVertices(dual.vertices, {
    width,
    height,
    orientation: viewState.orientation,
    zoom: viewState.zoom,
    projection: viewState.projection,
    bounds,
  });
  const depthRange = Math.max(
    bounds.radius,
    ...projected.map((point) => Math.abs(point.z)),
  );
  const orderedEdges = dual.edges
    .map(([a, b]) => ({
      a,
      b,
      depth: ((projected[a]?.z ?? 0) + (projected[b]?.z ?? 0)) / 2,
    }))
    .sort((a, b) => a.depth - b.depth);
  context.lineCap = "round";
  for (const { a, b, depth } of orderedEdges) {
    const from = projected[a];
    const to = projected[b];
    if (!from || !to) continue;
    context.globalAlpha = 0.2 + 0.75 * ((depth / depthRange + 1) / 2);
    context.strokeStyle = palette.seam;
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(from.x, from.y);
    context.lineTo(to.x, to.y);
    context.stroke();
  }
  const nodes = projected
    .map((point, index) => ({ point, index }))
    .sort((a, b) => a.point.z - b.point.z);
  for (const { point, index } of nodes) {
    context.globalAlpha = 0.35 + 0.65 * ((point.z / depthRange + 1) / 2);
    context.beginPath();
    context.arc(point.x, point.y, dual.faceSizes[index] === 5 ? 5 : 3.5, 0, Math.PI * 2);
    context.fillStyle =
      dual.faceSizes[index] === 5
        ? palette.dualPentagon
        : palette.dualHexagon;
    context.fill();
  }
  context.globalAlpha = 1;
}

export class BallCanvasRenderer {
  readonly canvas: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D;
  private readonly canonicalOrientation: Quaternion;
  private readonly interactive: boolean;
  private readonly onViewStateChange:
    | ((state: ViewState) => void)
    | undefined;
  private readonly palette: RenderPalette;
  private ball: BallGeometry | undefined;
  private currentViewState: ViewState;
  private mode: RenderMode;
  private smoothing: SmoothingDepth;
  private logicalWidth = 640;
  private logicalHeight = 640;
  private animationFrame: number | undefined;
  private resizeObserver: ResizeObserver | undefined;
  private readonly pointers = new Map<
    number,
    readonly [number, number]
  >();
  private readonly cleanupCallbacks: Array<() => void> = [];

  constructor(canvas: HTMLCanvasElement, options: BallRendererOptions = {}) {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("A 2D canvas context is required");
    this.canvas = canvas;
    this.context = context;
    this.mode = options.mode ?? "panel";
    this.smoothing = options.smoothing ?? 0;
    this.currentViewState = normalizedViewState(options.viewState ?? {});
    this.canonicalOrientation = normalizeQuaternion(
      options.canonicalOrientation ?? DEFAULT_CANONICAL_ORIENTATION,
    );
    this.interactive = options.interactive ?? true;
    this.onViewStateChange = options.onViewStateChange;
    this.palette = resolvePalette(options.palette);

    canvas.setAttribute("role", "img");
    canvas.setAttribute(
      "aria-label",
      options.ariaLabel ??
        "Interactive three-dimensional view of a fullerene soccer ball",
    );
    if (!canvas.hasAttribute("tabindex")) canvas.tabIndex = 0;
    canvas.style.touchAction = "none";
    this.installResizeHandling();
    if (this.interactive) this.installInteractions();
    this.resize();
  }

  get viewState(): ViewState {
    return {
      ...this.currentViewState,
      orientation: { ...this.currentViewState.orientation },
    };
  }

  setBall(ball: BallGeometry): void {
    this.ball = ball;
    this.invalidate();
  }

  setMode(mode: RenderMode): void {
    if (mode === this.mode) return;
    this.mode = mode;
    this.invalidate();
  }

  setSmoothing(depth: SmoothingDepth): void {
    if (depth === this.smoothing) return;
    this.smoothing = depth;
    this.invalidate();
  }

  /**
   * External synchronization does not notify by default, avoiding callback
   * loops when one shared state drives several comparison renderers.
   */
  setViewState(state: Partial<ViewState>, notify = false): void {
    this.currentViewState = normalizedViewState({
      ...this.currentViewState,
      ...state,
    });
    this.invalidate();
    if (notify) this.onViewStateChange?.(this.viewState);
  }

  resetOrientation(): void {
    this.setViewState({ orientation: IDENTITY_QUATERNION }, true);
  }

  useCanonicalOrientation(): void {
    this.setViewState({ orientation: this.canonicalOrientation }, true);
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.logicalWidth =
      rect.width || Number.parseFloat(this.canvas.style.width) || 640;
    this.logicalHeight =
      rect.height || Number.parseFloat(this.canvas.style.height) || 640;
    const dpr = Math.max(1, globalThis.devicePixelRatio ?? 1);
    const width = Math.round(this.logicalWidth * dpr);
    const height = Math.round(this.logicalHeight * dpr);
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
    this.context.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.invalidate();
  }

  render(): void {
    this.animationFrame = undefined;
    const { context } = this;
    context.save();
    context.setTransform(
      this.canvas.width / this.logicalWidth,
      0,
      0,
      this.canvas.height / this.logicalHeight,
      0,
      0,
    );
    context.clearRect(0, 0, this.logicalWidth, this.logicalHeight);
    context.fillStyle = this.palette.background;
    context.fillRect(0, 0, this.logicalWidth, this.logicalHeight);
    if (!this.ball) {
      context.restore();
      return;
    }

    if (this.mode === "dual") {
      drawDualMode(
        context,
        this.ball,
        this.currentViewState,
        this.logicalWidth,
        this.logicalHeight,
        this.palette,
      );
      context.restore();
      return;
    }

    const mesh =
      this.mode === "primal"
        ? getSmoothedMesh(this.ball, 0)
        : getSmoothedMesh(this.ball, this.smoothing);
    const projected = projectVertices(mesh.vertices, {
      width: this.logicalWidth,
      height: this.logicalHeight,
      orientation: this.currentViewState.orientation,
      zoom: this.currentViewState.zoom,
      projection: this.currentViewState.projection,
      bounds: measureVertices(this.ball.vertices),
    });
    if (this.mode === "panel") {
      drawPanelMode(context, this.ball, mesh, projected, this.palette);
    } else {
      drawPrimalMode(context, this.ball, projected, this.palette);
    }
    context.restore();
  }

  destroy(): void {
    if (this.animationFrame !== undefined) {
      cancelAnimationFrame(this.animationFrame);
      this.animationFrame = undefined;
    }
    this.resizeObserver?.disconnect();
    this.cleanupCallbacks.splice(0).forEach((cleanup) => cleanup());
  }

  private invalidate(): void {
    if (this.animationFrame !== undefined) return;
    this.animationFrame = requestAnimationFrame(() => this.render());
  }

  private updateFromInteraction(state: Partial<ViewState>): void {
    this.setViewState(state);
    this.onViewStateChange?.(this.viewState);
  }

  private installResizeHandling(): void {
    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.canvas);
      return;
    }
    const resize = (): void => this.resize();
    globalThis.addEventListener("resize", resize);
    this.cleanupCallbacks.push(() =>
      globalThis.removeEventListener("resize", resize),
    );
  }

  private installInteractions(): void {
    const pointerDown = (event: PointerEvent): void => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      this.pointers.set(event.pointerId, [event.clientX, event.clientY]);
      this.canvas.setPointerCapture(event.pointerId);
    };
    const pointerMove = (event: PointerEvent): void => {
      const previousPointer = this.pointers.get(event.pointerId);
      if (!previousPointer) return;
      const previousDistance = pointerDistance(this.pointers);
      this.pointers.set(event.pointerId, [event.clientX, event.clientY]);
      const nextDistance = pointerDistance(this.pointers);
      if (
        this.pointers.size >= 2 &&
        previousDistance !== undefined &&
        nextDistance !== undefined &&
        previousDistance > 0
      ) {
        this.updateFromInteraction({
          zoom: clampZoom(
            this.currentViewState.zoom * (nextDistance / previousDistance),
          ),
        });
        return;
      }
      const dx = event.clientX - previousPointer[0];
      const dy = event.clientY - previousPointer[1];
      const length = Math.hypot(dx, dy);
      if (length === 0) return;
      const rotation = quaternionFromAxisAngle(
        [dy / length, dx / length, 0],
        length * 0.008,
      );
      this.updateFromInteraction({
        orientation: multiplyQuaternions(
          rotation,
          this.currentViewState.orientation,
        ),
      });
    };
    const pointerUp = (event: PointerEvent): void => {
      if (!this.pointers.has(event.pointerId)) return;
      if (this.canvas.hasPointerCapture(event.pointerId)) {
        this.canvas.releasePointerCapture(event.pointerId);
      }
      this.pointers.delete(event.pointerId);
    };
    const wheel = (event: WheelEvent): void => {
      event.preventDefault();
      this.updateFromInteraction({
        zoom: clampZoom(
          this.currentViewState.zoom * Math.exp(-event.deltaY * 0.0015),
        ),
      });
    };
    const keydown = (event: KeyboardEvent): void => {
      const rotations: Partial<Record<string, readonly [number, number]>> = {
        ArrowLeft: [0, -1],
        ArrowRight: [0, 1],
        ArrowUp: [-1, 0],
        ArrowDown: [1, 0],
      };
      const direction = rotations[event.key];
      if (direction) {
        event.preventDefault();
        const rotation = quaternionFromAxisAngle(
          [direction[0], direction[1], 0],
          Math.PI / 24,
        );
        this.updateFromInteraction({
          orientation: multiplyQuaternions(
            rotation,
            this.currentViewState.orientation,
          ),
        });
      } else if (event.key === "+" || event.key === "=") {
        event.preventDefault();
        this.updateFromInteraction({
          zoom: clampZoom(this.currentViewState.zoom * 1.1),
        });
      } else if (event.key === "-" || event.key === "_") {
        event.preventDefault();
        this.updateFromInteraction({
          zoom: clampZoom(this.currentViewState.zoom / 1.1),
        });
      } else if (event.key === "Home") {
        event.preventDefault();
        this.useCanonicalOrientation();
      }
    };

    this.canvas.addEventListener("pointerdown", pointerDown);
    this.canvas.addEventListener("pointermove", pointerMove);
    this.canvas.addEventListener("pointerup", pointerUp);
    this.canvas.addEventListener("pointercancel", pointerUp);
    this.canvas.addEventListener("wheel", wheel, { passive: false });
    this.canvas.addEventListener("keydown", keydown);
    this.cleanupCallbacks.push(
      () => this.canvas.removeEventListener("pointerdown", pointerDown),
      () => this.canvas.removeEventListener("pointermove", pointerMove),
      () => this.canvas.removeEventListener("pointerup", pointerUp),
      () => this.canvas.removeEventListener("pointercancel", pointerUp),
      () => this.canvas.removeEventListener("wheel", wheel),
      () => this.canvas.removeEventListener("keydown", keydown),
    );
  }
}
