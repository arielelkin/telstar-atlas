export type Vec2 = readonly [number, number];
export type Vec3 = readonly [number, number, number];

export interface Quaternion {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly w: number;
}

/**
 * The minimal, structural shape the renderer needs. `BallRecord` is assignable
 * to this type without the rendering layer depending on dataset metadata.
 */
export interface BallGeometry {
  readonly vertices: readonly Vec3[];
  readonly faces: readonly (readonly number[])[];
  /** Normalized dataset field. */
  readonly valveFaceIndex?: number;
  /** Raw dataset compatibility. */
  readonly valve?: number;
}

export type RenderMode = "panel" | "primal" | "dual";
export type ProjectionMode = "perspective" | "orthographic";
export type SmoothingDepth = 0 | 1 | 2 | 3;

export interface ViewState {
  readonly orientation: Quaternion;
  readonly zoom: number;
  readonly projection: ProjectionMode;
}

export interface ProjectedVertex {
  readonly x: number;
  readonly y: number;
  /** Rotated model-space depth. Larger values are nearer the camera. */
  readonly z: number;
  readonly scale: number;
}

export interface Mesh {
  readonly vertices: readonly Vec3[];
  readonly faces: readonly (readonly number[])[];
  /** Original panel index for each current face. */
  readonly sourceFaces: readonly number[];
  readonly depth: SmoothingDepth;
}

export interface RenderPalette {
  readonly background: string;
  readonly pentagon: string;
  readonly hexagon: string;
  readonly seam: string;
  readonly pentagonEdge: string;
  readonly valve: string;
  readonly vertex: string;
  readonly dualPentagon: string;
  readonly dualHexagon: string;
}

export interface BallRendererOptions {
  readonly mode?: RenderMode;
  readonly smoothing?: SmoothingDepth;
  readonly viewState?: Partial<ViewState>;
  readonly canonicalOrientation?: Quaternion;
  readonly interactive?: boolean;
  readonly ariaLabel?: string;
  readonly palette?: Partial<RenderPalette>;
  readonly onViewStateChange?: (state: ViewState) => void;
}

export interface SvgExportOptions {
  readonly width?: number;
  readonly height?: number;
  readonly mode?: RenderMode;
  readonly smoothing?: SmoothingDepth;
  readonly viewState?: Partial<ViewState>;
  readonly palette?: Partial<RenderPalette>;
  readonly title?: string;
}
