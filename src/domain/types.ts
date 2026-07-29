export type Vec3 = readonly [x: number, y: number, z: number];

/** Stable, one-based identifier matching the order of the published atlas. */
export type BallId = number;

export type FaceKind = "pentagon" | "hexagon";

export type StitchingStatus = 0 | 1 | 2 | 3;

export const STITCHING_STATUS_LABELS: Readonly<Record<StitchingStatus, string>> = {
  0: "Available",
  1: "To be stitched",
  2: "Reserved",
  3: "Sold",
};

export interface RawBallRecord {
  readonly vol: number;
  readonly sym: string;
  readonly Psign: string;
  readonly status: number;
  readonly valve: number;
  readonly vertices: readonly (readonly number[])[];
  readonly faces: readonly (readonly number[])[];
}

export interface RawBallDataset {
  readonly schemaVersion: number;
  readonly balls: readonly RawBallRecord[];
}

export interface BallRecord {
  readonly id: BallId;
  readonly volume: number;
  readonly pointGroup: string;
  readonly pentagonSignature: string;
  readonly status: StitchingStatus;
  readonly mirroredStatus?: StitchingStatus;
  readonly valveFaceIndex: number;
  readonly vertices: readonly Vec3[];
  readonly faces: readonly (readonly number[])[];
}

export interface Edge {
  readonly vertices: readonly [number, number];
  readonly faceIndices: readonly number[];
}

export interface DualNode {
  readonly faceIndex: number;
  readonly kind: FaceKind;
  readonly sideCount: number;
}

export interface DualEdge {
  readonly edgeIndex: number;
  readonly faceIndices: readonly [number, number];
}

export interface DualGraph {
  readonly nodes: readonly DualNode[];
  readonly edges: readonly DualEdge[];
  readonly adjacency: readonly (readonly number[])[];
}

export interface PentagonComponent {
  /** Indices into `pentagonFaceIndices`, not primal face indices. */
  readonly pentagonIndices: readonly number[];
  readonly faceIndices: readonly number[];
  readonly size: number;
  readonly kind: "isolated" | "path" | "branched";
  readonly label: string;
}

export interface PentagonDistanceData {
  /** A 12×12 matrix of shortest-path distances in the face-dual graph. */
  readonly matrix: readonly (readonly number[])[];
  /** Counts for the 66 unordered pairs of pentagons, keyed by distance. */
  readonly distribution: Readonly<Record<number, number>>;
  readonly minimum: number;
  readonly maximum: number;
}

export interface TopologyMetadata {
  readonly vertexCount: number;
  readonly edgeCount: number;
  readonly faceCount: number;
  readonly pentagonCount: number;
  readonly hexagonCount: number;
  readonly eulerCharacteristic: number;
  readonly edges: readonly Edge[];
  readonly vertexAdjacency: readonly (readonly number[])[];
  readonly faceAdjacency: readonly (readonly number[])[];
  readonly dual: DualGraph;
  readonly pentagonFaceIndices: readonly number[];
  /** Adjacency over the twelve pentagons, indexed as `pentagonFaceIndices`. */
  readonly pentagonAdjacency: readonly (readonly number[])[];
  readonly pentagonAdjacencyEdges: readonly (readonly [number, number])[];
  readonly pentagonComponents: readonly PentagonComponent[];
  readonly pentagonPairDistances: PentagonDistanceData;
  readonly pentagonPentagonEdgeCount: number;
  readonly isolatedPentagonRule: boolean;
  readonly largestPentagonCluster: number;
  readonly derivedPentagonSignature: string;
}

export interface RoundnessMetadata {
  readonly value: number;
  readonly referenceBallId: BallId;
  readonly referenceVolume: number;
  readonly formula: "100 × (V / Vref)²";
  readonly description: string;
}

export interface BallMetadata {
  readonly topology: TopologyMetadata;
  readonly roundness: RoundnessMetadata;
  readonly symmetryOrder: number;
  /** Null when the source point-group symbol is not recognized. */
  readonly chiral: boolean | null;
}

export interface BallAtlasEntry {
  readonly ball: BallRecord;
  readonly metadata: BallMetadata;
}

export interface BallDataset {
  readonly schemaVersion: number;
  readonly balls: readonly BallRecord[];
  readonly entries: readonly BallAtlasEntry[];
  readonly referenceBallId: BallId;
}

export type DatasetLoadPhase =
  | "download"
  | "decompress"
  | "parse"
  | "validate"
  | "derive"
  | "complete";

export interface DatasetLoadProgress {
  readonly phase: DatasetLoadPhase;
  readonly loaded: number;
  readonly total?: number;
  readonly fraction?: number;
  readonly message: string;
}

export interface DatasetLoadOptions {
  readonly signal?: AbortSignal;
  readonly onProgress?: (progress: DatasetLoadProgress) => void;
  readonly expectedBallCount?: number;
  readonly validateTopology?: boolean;
}

export type ValidationSeverity = "error" | "warning";

export interface ValidationIssue {
  readonly code: string;
  readonly severity: ValidationSeverity;
  readonly message: string;
  readonly ballId?: BallId;
  readonly faceIndex?: number;
  readonly vertexIndex?: number;
}

export interface ValidationResult {
  readonly valid: boolean;
  readonly issues: readonly ValidationIssue[];
}
