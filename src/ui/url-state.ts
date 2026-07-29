import type {
  BallView,
  ChiralityFilter,
  IprFilter,
  SmoothingLevel,
  ViewerProjection,
  ViewerOrientation,
} from "./contracts";
import type { AtlasState, SortKey } from "./state";
import { DEFAULT_STATE } from "./state";

const SORT_KEYS = new Set<SortKey>([
  "catalogue",
  "adjacency-asc",
  "adjacency-desc",
  "roundness-desc",
  "roundness-asc",
  "symmetry",
  "signature",
  "status",
]);
const VIEWS = new Set<BallView>(["panels", "primal", "dual"]);
const CHIRALITIES = new Set<ChiralityFilter>([
  "all",
  "chiral",
  "achiral",
  "unknown",
]);
const IPR_FILTERS = new Set<IprFilter>(["all", "ipr", "non-ipr"]);
const PROJECTIONS = new Set<ViewerProjection>(["perspective", "orthographic"]);

function finiteNumber(value: string | null): number | undefined {
  if (value === null || value.trim() === "") return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function stateFromUrl(url: URL): AtlasState {
  const params = url.searchParams;
  const adjacency = finiteNumber(params.get("adj"));
  const min = finiteNumber(params.get("min"));
  const max = finiteNumber(params.get("max"));
  const page = finiteNumber(params.get("page"));
  const size = finiteNumber(params.get("size"));
  const smoothing = finiteNumber(params.get("smooth"));
  const sortValue = params.get("sort") as SortKey | null;
  const viewValue = params.get("view") as BallView | null;
  const chiralityValue = params.get("chirality") as ChiralityFilter | null;
  const iprValue = params.get("ipr") as IprFilter | null;
  const projectionValue = params.get("projection") as ViewerProjection | null;
  const zoom = finiteNumber(params.get("zoom"));
  const orientationValues = (params.get("orientation") ?? "")
    .split(",")
    .map(Number);
  const orientation: ViewerOrientation =
    orientationValues.length === 4 &&
    orientationValues.every((value) => Number.isFinite(value))
      ? {
          x: orientationValues[0] ?? 0,
          y: orientationValues[1] ?? 0,
          z: orientationValues[2] ?? 0,
          w: orientationValues[3] ?? 1,
        }
      : DEFAULT_STATE.viewState.orientation;

  return {
    ...DEFAULT_STATE,
    filters: {
      query: params.get("q") ?? "",
      adjacency:
        adjacency === undefined ? null : Math.max(0, Math.floor(adjacency)),
      signature: params.get("signature") ?? "",
      pointGroup: params.get("symmetry") ?? "",
      chirality:
        chiralityValue !== null && CHIRALITIES.has(chiralityValue)
          ? chiralityValue
          : "all",
      ipr: iprValue !== null && IPR_FILTERS.has(iprValue) ? iprValue : "all",
      roundnessMin: min ?? DEFAULT_STATE.filters.roundnessMin,
      roundnessMax: max ?? DEFAULT_STATE.filters.roundnessMax,
      status: params.get("status") ?? "",
    },
    sort:
      sortValue !== null && SORT_KEYS.has(sortValue)
        ? sortValue
        : DEFAULT_STATE.sort,
    page: page === undefined ? 1 : Math.max(1, Math.floor(page)),
    pageSize:
      size !== undefined && [48, 72, 96, 144].includes(size)
        ? size
        : DEFAULT_STATE.pageSize,
    selectedId: params.get("ball"),
    compareIds: (params.get("compare") ?? "")
      .split(",")
      .filter((id, index, values) => id !== "" && values.indexOf(id) === index)
      .slice(0, 4),
    view:
      viewValue !== null && VIEWS.has(viewValue)
        ? viewValue
        : DEFAULT_STATE.view,
    smoothing:
      smoothing !== undefined && [0, 1, 2, 3].includes(smoothing)
        ? (smoothing as SmoothingLevel)
        : DEFAULT_STATE.smoothing,
    syncOrientation: params.get("sync") !== "0",
    viewState: {
      orientation,
      zoom:
        zoom === undefined
          ? DEFAULT_STATE.viewState.zoom
          : Math.max(0.35, Math.min(4, zoom)),
      projection:
        projectionValue !== null && PROJECTIONS.has(projectionValue)
          ? projectionValue
          : DEFAULT_STATE.viewState.projection,
    },
  };
}

function setIfNotDefault(
  params: URLSearchParams,
  key: string,
  value: string,
  defaultValue: string,
): void {
  if (value !== defaultValue && value !== "") params.set(key, value);
}

export function stateToUrl(state: AtlasState, current: URL): URL {
  const next = new URL(current);
  next.search = "";
  const params = next.searchParams;
  const filters = state.filters;

  setIfNotDefault(params, "q", filters.query, "");
  if (filters.adjacency !== null) params.set("adj", String(filters.adjacency));
  setIfNotDefault(params, "signature", filters.signature, "");
  setIfNotDefault(params, "symmetry", filters.pointGroup, "");
  setIfNotDefault(params, "chirality", filters.chirality, "all");
  setIfNotDefault(params, "ipr", filters.ipr, "all");
  if (filters.roundnessMin !== DEFAULT_STATE.filters.roundnessMin) {
    params.set("min", String(filters.roundnessMin));
  }
  if (filters.roundnessMax !== DEFAULT_STATE.filters.roundnessMax) {
    params.set("max", String(filters.roundnessMax));
  }
  setIfNotDefault(params, "status", filters.status, "");
  setIfNotDefault(params, "sort", state.sort, DEFAULT_STATE.sort);
  if (state.page > 1) params.set("page", String(state.page));
  if (state.pageSize !== DEFAULT_STATE.pageSize) {
    params.set("size", String(state.pageSize));
  }
  if (state.selectedId !== null) params.set("ball", state.selectedId);
  if (state.compareIds.length > 0) {
    params.set("compare", state.compareIds.join(","));
  }
  setIfNotDefault(params, "view", state.view, DEFAULT_STATE.view);
  if (state.smoothing !== DEFAULT_STATE.smoothing) {
    params.set("smooth", String(state.smoothing));
  }
  if (!state.syncOrientation) params.set("sync", "0");
  if (state.viewState.zoom !== DEFAULT_STATE.viewState.zoom) {
    params.set("zoom", state.viewState.zoom.toFixed(3).replace(/0+$/, "").replace(/\.$/, ""));
  }
  if (state.viewState.projection !== DEFAULT_STATE.viewState.projection) {
    params.set("projection", state.viewState.projection);
  }
  const orientation = state.viewState.orientation;
  const defaultOrientation = DEFAULT_STATE.viewState.orientation;
  if (
    orientation.x !== defaultOrientation.x ||
    orientation.y !== defaultOrientation.y ||
    orientation.z !== defaultOrientation.z ||
    orientation.w !== defaultOrientation.w
  ) {
    params.set(
      "orientation",
      [orientation.x, orientation.y, orientation.z, orientation.w]
        .map((value) => value.toFixed(5))
        .join(","),
    );
  }
  return next;
}
