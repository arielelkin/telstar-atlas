export { BallCanvasRenderer } from "./canvas-renderer";
export { clearMeshCache, getSmoothedMesh, subdivideMesh } from "./mesh";
export {
  DEFAULT_CANONICAL_ORIENTATION,
  IDENTITY_QUATERNION,
  multiplyQuaternions,
  normalizeQuaternion,
  quaternionFromAxisAngle,
  quaternionFromEuler,
  rotateVector,
} from "./quaternion";
export {
  averageProjectedPoint,
  measureVertices,
  projectVertices,
} from "./projection";
export { ballToSvg, downloadSvg } from "./svg-export";
export {
  buildDualGeometry,
  buildMeshEdges,
  edgeKey,
  edgeSourceFaces,
  isPanelBoundary,
  isPentagonPentagonEdge,
  valveFaceIndex,
} from "./topology";
export type {
  BallGeometry,
  BallRendererOptions,
  Mesh,
  ProjectedVertex,
  ProjectionMode,
  Quaternion,
  RenderMode,
  RenderPalette,
  SmoothingDepth,
  SvgExportOptions,
  Vec2,
  Vec3,
  ViewState,
} from "./types";
