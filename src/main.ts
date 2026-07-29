import "./styles.css";

import { loadBallDataset } from "./data";
import {
  STITCHING_STATUS_LABELS,
  type BallAtlasEntry,
  type BallDataset,
} from "./domain";
import {
  BallCanvasRenderer,
  ballToSvg,
  type RenderMode,
  type SmoothingDepth,
} from "./rendering";
import {
  mountTelstarAtlas,
  type AtlasDependencies,
  type BallDetail,
  type BallSummary,
  type ViewerController,
  type ViewerOptions,
  type ViewerViewState,
} from "./ui";

const DATASET_URL = `${import.meta.env.BASE_URL}balls.json.gz`;

let dataset: BallDataset | undefined;
let datasetPromise: Promise<readonly BallSummary[]> | undefined;
let summaries: readonly BallSummary[] = [];
const entriesByStableId = new Map<string, BallAtlasEntry>();
const thumbnailCache = new Map<string, SVGSVGElement>();
const MAX_CACHED_THUMBNAILS = 288;

function stableId(ordinal: number): string {
  return `C60-${String(ordinal).padStart(4, "0")}`;
}

function displaySignature(signature: string): string {
  const subscripts: Readonly<Record<string, string>> = {
    "0": "₀",
    "1": "₁",
    "2": "₂",
    "3": "₃",
    "4": "₄",
    "5": "₅",
    "6": "₆",
    "7": "₇",
    "8": "₈",
    "9": "₉",
  };
  return signature
    .replaceAll("*", "·")
    .replace(/([PB])(\d+)/g, (_term, family: string, size: string) => {
      const subscript = [...size]
        .map((digit) => subscripts[digit] ?? digit)
        .join("");
      return `${family}${subscript}`;
    })
    .replaceAll("+", " + ");
}

function componentMembership(entry: BallAtlasEntry): readonly number[] {
  const memberships = Array.from({ length: 12 }, () => 0);
  entry.metadata.topology.pentagonComponents.forEach((component, index) => {
    for (const pentagonIndex of component.pentagonIndices) {
      memberships[pentagonIndex] = index;
    }
  });
  return memberships;
}

function summaryFromEntry(entry: BallAtlasEntry): BallSummary {
  const { ball, metadata } = entry;
  return {
    id: stableId(ball.id),
    ordinal: ball.id,
    adjacentPentagonPairs: metadata.topology.pentagonPentagonEdgeCount,
    signature: displaySignature(ball.pentagonSignature),
    pointGroup: ball.pointGroup,
    chirality:
      metadata.chiral === null
        ? "unknown"
        : metadata.chiral
          ? "chiral"
          : "achiral",
    isIpr: metadata.topology.isolatedPentagonRule,
    roundnessPercent: metadata.roundness.value,
    stitchingStatus: STITCHING_STATUS_LABELS[ball.status],
    pentagonGraph: {
      edges: metadata.topology.pentagonAdjacencyEdges,
      componentByNode: componentMembership(entry),
    },
  };
}

function entryForSummary(ball: BallSummary): BallAtlasEntry {
  const entry = entriesByStableId.get(ball.id);
  if (!entry) throw new Error(`Unknown fullerene ID: ${ball.id}`);
  return entry;
}

function renderMode(view: ViewerOptions["view"]): RenderMode {
  switch (view) {
    case "panels":
      return "panel";
    case "primal":
      return "primal";
    case "dual":
      return "dual";
  }
}

function createViewer(
  host: HTMLElement,
  initialBall: BallSummary,
  initialOptions: ViewerOptions,
): ViewerController {
  const canvas = document.createElement("canvas");
  canvas.className = "ball-canvas";
  const ariaLabel =
    `Interactive ${initialOptions.view} view of ball ${initialBall.ordinal}`;
  canvas.setAttribute("aria-label", ariaLabel);
  host.replaceChildren(canvas);

  let currentBall = initialBall;
  let currentOptions = initialOptions;
  const renderer = new BallCanvasRenderer(canvas, {
    mode: renderMode(initialOptions.view),
    smoothing: initialOptions.smoothing,
    viewState: initialOptions.viewState,
    interactive: initialOptions.interactive,
    ariaLabel,
    onViewStateChange: (viewState) => {
      currentOptions.onViewStateChange(viewState);
    },
  });
  renderer.setBall(entryForSummary(initialBall).ball);

  const update = (
    ball: BallSummary,
    options: ViewerOptions,
  ): void => {
    currentBall = ball;
    currentOptions = options;
    canvas.setAttribute(
      "aria-label",
      `Interactive ${options.view} view of ball ${ball.ordinal}`,
    );
    renderer.setBall(entryForSummary(ball).ball);
    renderer.setMode(renderMode(options.view));
    renderer.setSmoothing(options.smoothing as SmoothingDepth);
    if (options.synchronizeView) {
      renderer.setViewState(options.viewState);
    }
  };

  return {
    update,
    resetOrientation: () => renderer.resetOrientation(),
    useCanonicalOrientation: () => renderer.useCanonicalOrientation(),
    setViewState: (viewState: Partial<ViewerViewState>) => {
      renderer.setViewState(viewState);
    },
    toSvg: () =>
      ballToSvg(entryForSummary(currentBall).ball, {
        mode: renderMode(currentOptions.view),
        smoothing: currentOptions.smoothing,
        viewState: renderer.viewState,
        title: `Telstar Atlas ball ${currentBall.ordinal}`,
      }),
    dispose: () => renderer.destroy(),
  };
}

function createThumbnail(ball: BallSummary): SVGSVGElement {
  const cached = thumbnailCache.get(ball.id);
  if (cached !== undefined) {
    thumbnailCache.delete(ball.id);
    thumbnailCache.set(ball.id, cached);
    return cached.cloneNode(true) as SVGSVGElement;
  }
  const markup = ballToSvg(entryForSummary(ball).ball, {
    width: 220,
    height: 220,
    mode: "panel",
    smoothing: 0,
    title: `Ball ${ball.ordinal}`,
  });
  const parsed = new DOMParser().parseFromString(markup, "image/svg+xml");
  const svg = document.importNode(
    parsed.documentElement,
    true,
  ) as unknown as SVGSVGElement;
  svg.removeAttribute("width");
  svg.removeAttribute("height");
  svg.removeAttribute("role");
  svg.removeAttribute("aria-labelledby");
  svg.querySelector("title")?.remove();
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("ball-thumbnail");
  thumbnailCache.set(ball.id, svg);
  while (thumbnailCache.size > MAX_CACHED_THUMBNAILS) {
    const oldest = thumbnailCache.keys().next().value;
    if (oldest === undefined) break;
    thumbnailCache.delete(oldest);
  }
  return svg.cloneNode(true) as SVGSVGElement;
}

async function ensureDataset(
  onProgress?: (loaded: number, total?: number) => void,
  signal?: AbortSignal,
): Promise<readonly BallSummary[]> {
  if (dataset) return summaries;
  datasetPromise ??= (async () => {
    dataset = await loadBallDataset(DATASET_URL, {
      ...(signal === undefined ? {} : { signal }),
      onProgress: (progress) => {
        if (!onProgress) return;
        if (progress.phase === "download") {
          onProgress(progress.loaded, progress.total);
          return;
        }
        const phaseProgress = {
          decompress: 55,
          parse: 65,
          validate: 75,
          derive: 90,
          complete: 100,
        } as const;
        onProgress(phaseProgress[progress.phase], 100);
      },
    });
    summaries = dataset.entries.map((entry) => {
      const summary = summaryFromEntry(entry);
      entriesByStableId.set(summary.id, entry);
      return summary;
    });
    return summaries;
  })();
  try {
    return await datasetPromise;
  } catch (error) {
    datasetPromise = undefined;
    throw error;
  }
}

const dependencies: AtlasDependencies = {
  loadBalls: ensureDataset,
  loadBallDetail: async (id): Promise<BallDetail> => {
    await ensureDataset();
    const entry = entriesByStableId.get(id);
    if (!entry) throw new Error(`Unknown fullerene ID: ${id}`);
    const summary = summaryFromEntry(entry);
    return {
      ...summary,
      volume: entry.ball.volume,
      clusterSizes: entry.metadata.topology.pentagonComponents.map(
        (component) => component.size,
      ),
      largestClusterSize:
        entry.metadata.topology.largestPentagonCluster,
      pentagonDistanceMin:
        entry.metadata.topology.pentagonPairDistances.minimum,
      pentagonDistanceMax:
        entry.metadata.topology.pentagonPairDistances.maximum,
      pentagonDistanceDistribution: Object.entries(
        entry.metadata.topology.pentagonPairDistances.distribution,
      ).map(([distance, count]) => ({
        distance: Number(distance),
        count,
      })),
      sourceNote:
        "Roundness uses the source’s modeled-volume estimate after force embedding and three Catmull–Clark subdivisions; it is independent of the selected display smoothing.",
    };
  },
  mountViewer: createViewer,
  createThumbnail,
  exportSvg: async (ball, options) =>
    ballToSvg(entryForSummary(ball).ball, {
      mode: renderMode(options.view),
      smoothing: options.smoothing,
      viewState: options.viewState,
      title: `Telstar Atlas ball ${ball.ordinal}`,
    }),
  copyText: async (text) => {
    await navigator.clipboard.writeText(text);
  },
};

const root = document.querySelector<HTMLElement>("#app");
if (!root) throw new Error("Missing #app mount point.");

mountTelstarAtlas(root, dependencies);
