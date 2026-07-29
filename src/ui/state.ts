import type {
  BallView,
  ChiralityFilter,
  IprFilter,
  SmoothingLevel,
  ViewerViewState,
} from "./contracts";
import { DEFAULT_VIEW_STATE } from "./contracts";

export type SortKey =
  | "catalogue"
  | "adjacency-asc"
  | "adjacency-desc"
  | "roundness-desc"
  | "roundness-asc"
  | "symmetry"
  | "signature"
  | "status";

export interface AtlasFilters {
  readonly query: string;
  readonly adjacency: number | null;
  readonly signature: string;
  readonly pointGroup: string;
  readonly chirality: ChiralityFilter;
  readonly ipr: IprFilter;
  readonly roundnessMin: number;
  readonly roundnessMax: number;
  readonly status: string;
}

export interface AtlasState {
  readonly filters: AtlasFilters;
  readonly sort: SortKey;
  readonly page: number;
  readonly pageSize: number;
  readonly selectedId: string | null;
  readonly compareIds: readonly string[];
  readonly view: BallView;
  readonly smoothing: SmoothingLevel;
  readonly syncOrientation: boolean;
  readonly viewState: ViewerViewState;
}

export const DEFAULT_FILTERS: AtlasFilters = Object.freeze({
  query: "",
  adjacency: null,
  signature: "",
  pointGroup: "",
  chirality: "all",
  ipr: "all",
  roundnessMin: 0,
  roundnessMax: 100,
  status: "",
});

export const DEFAULT_STATE: AtlasState = Object.freeze({
  filters: DEFAULT_FILTERS,
  sort: "adjacency-asc",
  page: 1,
  pageSize: 72,
  selectedId: null,
  compareIds: [],
  view: "panels",
  smoothing: 1,
  syncOrientation: true,
  viewState: DEFAULT_VIEW_STATE,
});

export function clampPage(page: number, itemCount: number, pageSize: number): number {
  const maxPage = Math.max(1, Math.ceil(itemCount / pageSize));
  return Math.max(1, Math.min(Math.floor(page), maxPage));
}
