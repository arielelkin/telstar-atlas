export type BallView = "panels" | "primal" | "dual";
export type Chirality = "chiral" | "achiral" | "unknown";
export type IprFilter = "all" | "ipr" | "non-ipr";
export type ChiralityFilter = "all" | Chirality;
export type SmoothingLevel = 0 | 1 | 2 | 3;

export interface PentagonGraph {
  /** Twelve nodes, numbered 0–11. Each edge is a shared pentagon–pentagon edge. */
  readonly edges: readonly (readonly [number, number])[];
  /** Optional component index for each of the twelve nodes, for consistent colouring. */
  readonly componentByNode?: readonly number[];
}

export interface BallSummary {
  /** Stable canonical identifier, independent of sort order. */
  readonly id: string;
  /** Human-readable catalogue position (normally 1–1812). */
  readonly ordinal: number;
  readonly adjacentPentagonPairs: number;
  /** Plain-text cluster signature, for example "3·P₂ + 2·P₃". */
  readonly signature: string;
  /** Schoenflies point-group notation, for example "C1" or "Ih". */
  readonly pointGroup: string;
  readonly chirality: Chirality;
  readonly isIpr: boolean;
  /** Relative squared-volume score normalized to standard Telstar = 100. */
  readonly roundnessPercent: number;
  /** Workshop/prototype state; deliberately not a mathematical invariant. */
  readonly stitchingStatus: string;
  readonly pentagonGraph: PentagonGraph;
}

export interface BallDetail extends BallSummary {
  readonly volume?: number;
  readonly automorphismOrder?: number;
  readonly clusterSizes?: readonly number[];
  readonly largestClusterSize?: number;
  /** Shortest face-dual path between a pair of pentagons. */
  readonly pentagonDistanceMin?: number;
  /** Longest face-dual path between a pair of pentagons. */
  readonly pentagonDistanceMax?: number;
  readonly pentagonDistanceDistribution?: readonly {
    readonly distance: number;
    readonly count: number;
  }[];
  readonly sourceNote?: string;
}

export interface ViewerOrientation {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly w: number;
}

export type ViewerProjection = "perspective" | "orthographic";

export interface ViewerViewState {
  readonly orientation: ViewerOrientation;
  readonly zoom: number;
  readonly projection: ViewerProjection;
}

export interface ViewerOptions {
  readonly view: BallView;
  readonly smoothing: SmoothingLevel;
  readonly viewState: ViewerViewState;
  readonly interactive: boolean;
  /** Apply `viewState` during updates; false preserves an independent view. */
  readonly synchronizeView: boolean;
  readonly onViewStateChange: (viewState: ViewerViewState) => void;
}

export interface ViewerController {
  update(ball: BallSummary, options: ViewerOptions): void | Promise<void>;
  resetOrientation?(): void;
  useCanonicalOrientation?(): void;
  setViewState?(viewState: Partial<ViewerViewState>): void;
  toSvg?(): string | Promise<string>;
  dispose(): void;
}

export interface AtlasDependencies {
  loadBalls(
    onProgress?: (loaded: number, total?: number) => void,
    signal?: AbortSignal,
  ): Promise<readonly BallSummary[]>;
  loadBallDetail?(id: string): Promise<BallDetail>;
  /**
   * Mounts the interactive renderer in a supplied host. The atlas supplies a
   * graph-only fallback when this adapter is omitted.
   */
  mountViewer?(
    host: HTMLElement,
    ball: BallSummary,
    options: ViewerOptions,
  ): ViewerController | Promise<ViewerController>;
  /** Creates the non-interactive volumetric small multiple used by a card. */
  createThumbnail?(ball: BallSummary): SVGSVGElement;
  /** Used if a mounted viewer does not supply toSvg(). */
  exportSvg?(
    ball: BallSummary,
    options: Omit<ViewerOptions, "onViewStateChange">,
  ): string | Promise<string>;
  copyText?(text: string): void | Promise<void>;
  random?: () => number;
}

export interface MountedAtlas {
  destroy(): void;
  select(id: string): void;
  getSelectedId(): string | null;
}

export const IDENTITY_ORIENTATION: ViewerOrientation = Object.freeze({
  x: 0,
  y: 0,
  z: 0,
  w: 1,
});

export const DEFAULT_VIEW_STATE: ViewerViewState = Object.freeze({
  orientation: IDENTITY_ORIENTATION,
  zoom: 1,
  projection: "perspective",
});
