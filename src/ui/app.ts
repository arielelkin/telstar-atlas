import { createPentagonGraphSvg } from "./adjacency-graph";
import { TERMINOLOGY } from "../domain";
import type {
  AtlasDependencies,
  BallDetail,
  BallSummary,
  MountedAtlas,
  SmoothingLevel,
  ViewerController,
  ViewerOptions,
  ViewerProjection,
  ViewerViewState,
} from "./contracts";
import { IDENTITY_ORIENTATION } from "./contracts";
import {
  deriveFilterOptions,
  filterBalls,
  sortBalls,
  type FilterOptions,
} from "./filter";
import {
  clampPage,
  DEFAULT_FILTERS,
  type AtlasFilters,
  type AtlasState,
  type SortKey,
} from "./state";
import { stateFromUrl, stateToUrl } from "./url-state";

const EMPTY_OPTIONS: FilterOptions = {
  adjacencies: [],
  signatures: [],
  pointGroups: [],
  statuses: [],
  roundnessMin: 0,
  roundnessMax: 100,
};
const SVG_NS = "http://www.w3.org/2000/svg";
const TERM_DEFINITIONS = {
  fullerene: TERMINOLOGY.fullerene.detail,
  isomorphism: TERMINOLOGY.isomorphism.detail,
  ipr: TERMINOLOGY.ipr.detail,
  pointGroup: TERMINOLOGY.pointGroup.detail,
  signature: TERMINOLOGY.pentagonSignature.detail,
  roundness: TERMINOLOGY.roundness.detail,
  chirality: TERMINOLOGY.chirality.detail,
  adjacentPairs:
    "The number of fullerene edges shared by two pentagonal faces.",
  largestCluster:
    "The number of pentagons in the largest connected component of the pentagon adjacency graph.",
  pentagonDistances:
    "The shortest face-dual path lengths between pentagonal panels, counted in shared-panel edges.",
  distanceProfile:
    "Counts of all 66 unordered pentagon pairs at each face-dual distance.",
} as const;

type UrlMode = "push" | "replace" | "none";

function element<T extends Element>(root: ParentNode, selector: string): T {
  const found = root.querySelector<T>(selector);
  if (found === null) throw new Error(`Missing atlas element: ${selector}`);
  return found;
}

function option(value: string, label = value): HTMLOptionElement {
  const item = document.createElement("option");
  item.value = value;
  item.textContent = label;
  return item;
}

function setSelectOptions(
  select: HTMLSelectElement,
  values: readonly (string | number)[],
  allLabel: string,
): void {
  select.replaceChildren(option("", allLabel));
  for (const value of values) select.append(option(String(value)));
}

function formatRoundness(value: number): string {
  return `${value.toFixed(1).replace(/\.0$/, "")}%`;
}

function viewerOptions(
  state: AtlasState,
  interactive: boolean,
  onViewStateChange: (viewState: ViewerViewState) => void,
  viewState: ViewerViewState = state.viewState,
): ViewerOptions {
  return {
    view: state.view,
    smoothing: state.smoothing,
    viewState,
    interactive,
    synchronizeView: state.syncOrientation,
    onViewStateChange,
  };
}

function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLSelectElement ||
    target instanceof HTMLTextAreaElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  );
}

function downloadText(filename: string, contents: string): void {
  const blob = new Blob([contents], { type: "image/svg+xml;charset=utf-8" });
  const href = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(href);
}

function renderFallback(host: HTMLElement, ball: BallSummary): void {
  host.replaceChildren(
    createPentagonGraphSvg(
      ball,
      `Fallback view: pentagon adjacency graph for ball ${ball.id}`,
    ),
  );
  host.classList.add("viewer-host--fallback");
}

class TelstarAtlasApp implements MountedAtlas {
  readonly #root: HTMLElement;
  readonly #dependencies: AtlasDependencies;
  readonly #events = new AbortController();
  #state = stateFromUrl(new URL(window.location.href));
  #balls: readonly BallSummary[] = [];
  #filtered: readonly BallSummary[] = [];
  #filterOptions = EMPTY_OPTIONS;
  #inspectorController: ViewerController | null = null;
  #compareControllers = new Map<string, ViewerController>();
  #independentViewStates = new Map<string, ViewerViewState>();
  #comparisonRequest = 0;
  #comparisonRenderKey = "";
  #viewerRequest = 0;
  #detailRequest = 0;
  #destroyed = false;

  constructor(root: HTMLElement, dependencies: AtlasDependencies) {
    this.#root = root;
    this.#dependencies = dependencies;
    this.#root.innerHTML = this.#shell();
    this.#installTermDefinitions();
    this.#wireEvents();
    void this.#load();
  }

  destroy(): void {
    this.#destroyed = true;
    this.#events.abort();
    this.#disposeViewers();
    this.#root.replaceChildren();
  }

  select(id: string): void {
    if (!this.#balls.some((ball) => ball.id === id)) return;
    this.#setState({ ...this.#state, selectedId: id }, "push", true);
    if (window.matchMedia("(max-width: 1100px)").matches) {
      window.requestAnimationFrame(() => {
        element<HTMLElement>(this.#root, ".inspector").scrollIntoView({
          block: "start",
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "auto"
            : "smooth",
        });
      });
    }
  }

  getSelectedId(): string | null {
    return this.#state.selectedId;
  }

  #shell(): string {
    return `
      <header class="masthead">
        <div class="masthead__inner">
          <p class="eyebrow">A visual catalogue of C<sub>60</sub> fullerene graphs</p>
          <h1>Telstar Atlas</h1>
          <p class="lede">
            A standard Telstar separates all twelve pentagons with twenty hexagons.
            Let pentagons touch and <strong>1,812</strong> non-isomorphic balls appear.
            Each small multiple below shows the resulting volumetric panel geometry.
          </p>
          <p class="source-citation">
            Source catalogue:
            Thomas Fernique,
            <cite><a href="https://arxiv.org/abs/2606.28415">Telstar Balls Gone Wild</a></cite>
            (2026), arXiv:2606.28415.
          </p>
          <details class="method-note">
            <summary>What exactly is in the atlas?</summary>
            <p>
              Every object is a cubic planar
              <dfn class="defined-term" tabindex="0" data-definition-key="fullerene">fullerene graph</dfn>
              with 60 vertices, 90 edges,
              twelve pentagonal faces and twenty hexagonal faces. Objects are counted
              up to <dfn class="defined-term" tabindex="0" data-definition-key="isomorphism">graph isomorphism</dfn>.
              The standard ball is the unique
              <dfn class="defined-term" tabindex="0" data-definition-key="ipr">IPR</dfn>
              case: it has no
              pentagon–pentagon edges.
            </p>
          </details>
        </div>
      </header>

      <main class="atlas-shell">
        <section class="explorer" aria-labelledby="atlas-heading">
          <div class="section-heading">
            <div>
              <p class="eyebrow">Overview first</p>
              <h2 id="atlas-heading">All arrangements</h2>
            </div>
            <div class="quick-actions" aria-label="Catalogue shortcuts">
              <button class="button button--quiet" type="button" data-action="standard">Standard Telstar</button>
              <button class="button button--quiet" type="button" data-action="random">Random ball</button>
            </div>
          </div>

          <form class="filters" aria-label="Filter the atlas">
            <div class="filter filter--search">
              <label for="filter-search">Stable ID</label>
              <input id="filter-search" name="q" type="search" autocomplete="off" placeholder="e.g. C60-0001" />
            </div>
            <div class="filter">
              <label for="filter-adjacency">Adjacent pairs</label>
              <select id="filter-adjacency" name="adjacency"><option value="">Any</option></select>
            </div>
            <div class="filter">
              <label for="filter-signature">Cluster signature</label>
              <select id="filter-signature" name="signature"><option value="">Any</option></select>
            </div>
            <div class="filter">
              <label for="filter-symmetry">Point group</label>
              <select id="filter-symmetry" name="pointGroup"><option value="">Any</option></select>
            </div>
            <div class="filter">
              <label for="filter-chirality">Chirality</label>
              <select id="filter-chirality" name="chirality">
                <option value="all">Any</option>
                <option value="chiral">Chiral</option>
                <option value="achiral">Achiral</option>
                <option value="unknown">Unknown</option>
              </select>
            </div>
            <div class="filter">
              <label for="filter-ipr">Pentagon isolation</label>
              <select id="filter-ipr" name="ipr">
                <option value="all">Any</option>
                <option value="ipr">IPR only</option>
                <option value="non-ipr">Adjacent pentagons</option>
              </select>
            </div>
            <fieldset class="filter filter--range">
              <legend>Roundness (%)</legend>
              <label><span>Min</span><input name="roundnessMin" type="number" min="0" max="100" step="0.1" value="0" /></label>
              <span aria-hidden="true">–</span>
              <label><span>Max</span><input name="roundnessMax" type="number" min="0" max="100" step="0.1" value="100" /></label>
            </fieldset>
            <div class="filter">
              <label for="filter-status">Stitching status</label>
              <select id="filter-status" name="status"><option value="">Any</option></select>
            </div>
            <div class="filter filter--sort">
              <label for="sort">Sort by</label>
              <select id="sort" name="sort">
                <option value="adjacency-asc">Adjacent pairs, low → high</option>
                <option value="adjacency-desc">Adjacent pairs, high → low</option>
                <option value="roundness-desc">Roundness, high → low</option>
                <option value="roundness-asc">Roundness, low → high</option>
                <option value="catalogue">Catalogue number</option>
                <option value="symmetry">Point group</option>
                <option value="signature">Cluster signature</option>
                <option value="status">Stitching status</option>
              </select>
            </div>
            <button class="button button--text filters__reset" type="reset">Clear filters</button>
          </form>

          <div class="results-bar">
            <p id="result-count" class="result-count" aria-live="polite">Loading the atlas…</p>
            <div class="legend" aria-label="Diagram legend">
              <span><i class="legend__pentagon" aria-hidden="true"></i> pentagon</span>
              <span><i class="legend__hexagon" aria-hidden="true"></i> hexagon</span>
              <span><i class="legend__touching" aria-hidden="true"></i> touching pentagons</span>
            </div>
          </div>

          <div id="atlas-status" class="load-state" role="status" aria-live="polite">
            <span class="load-state__mark" aria-hidden="true"></span>
            <span data-role="load-copy">Loading and checking the dataset…</span>
            <progress data-role="load-progress" aria-label="Dataset loading progress"></progress>
          </div>

          <div id="atlas-results" class="card-grid" tabindex="-1" aria-busy="true"></div>
          <nav class="pagination" aria-label="Atlas pages" hidden>
            <button class="button button--quiet" type="button" data-action="previous-page">Previous</button>
            <p data-role="page-label"></p>
            <label>Per page
              <select data-role="page-size">
                <option>48</option><option selected>72</option><option>96</option><option>144</option>
              </select>
            </label>
            <button class="button button--quiet" type="button" data-action="next-page">Next</button>
          </nav>
        </section>

        <aside class="inspector" aria-label="Ball detail">
          <div class="inspector__empty" data-role="inspector-empty">
            <p class="eyebrow">Detail</p>
            <h2>Choose a ball</h2>
            <p>Select any diagram to inspect its surface, graph and invariants.</p>
          </div>
          <div class="inspector__content" data-role="inspector-content" hidden>
            <header class="inspector__header">
              <div>
                <p class="eyebrow">Selected fullerene</p>
                <h2 id="selected-ball-title" data-role="ball-title"></h2>
                <p class="stable-id" data-role="ball-id"></p>
              </div>
              <div class="inspector__header-actions">
                <button class="icon-button" type="button" data-action="copy-link" title="Copy a link to this view" aria-label="Copy a link to this view">↗</button>
              </div>
            </header>

            <div class="view-tabs" role="tablist" aria-label="Ball representation">
              <button id="tab-panels" role="tab" aria-controls="viewer-panel" type="button" data-view="panels">Panels</button>
              <button id="tab-primal" role="tab" aria-controls="viewer-panel" type="button" data-view="primal">Primal graph</button>
              <button id="tab-dual" role="tab" aria-controls="viewer-panel" type="button" data-view="dual">Dual graph</button>
            </div>
            <div class="viewer-frame">
              <div id="viewer-panel" class="viewer-host" data-role="viewer" role="tabpanel" aria-labelledby="tab-panels" aria-describedby="viewer-hint"></div>
              <p class="viewer-caption" data-role="view-caption"></p>
              <p id="viewer-hint" class="viewer-hint">Drag to rotate · wheel to zoom · focused viewer: arrows rotate · elsewhere: left/right selects</p>
            </div>
            <div class="viewer-tools" aria-label="Viewer controls">
              <button class="button button--quiet" type="button" data-action="reset-view">Reset view</button>
              <button class="button button--quiet" type="button" data-action="canonical-view">Canonical view</button>
              <label>Smoothing
                <select data-role="smoothing">
                  <option value="0">None</option>
                  <option value="1">Low</option>
                  <option value="2">Medium</option>
                  <option value="3">High</option>
                </select>
              </label>
              <label>Projection
                <select data-role="projection">
                  <option value="perspective">Perspective</option>
                  <option value="orthographic">Orthographic</option>
                </select>
              </label>
              <button class="button button--quiet" type="button" data-action="download-svg">Download SVG</button>
            </div>

            <section class="metrics" aria-labelledby="metrics-title">
              <h3 id="metrics-title">Structure and modeled shape</h3>
              <dl>
                <div>
                  <dt><dfn class="defined-term" tabindex="0" data-definition-key="adjacentPairs">Adjacent pairs</dfn></dt>
                  <dd data-metric="adjacency"></dd>
                </div>
                <div>
                  <dt><dfn class="defined-term" tabindex="0" data-definition-key="signature">Cluster signature</dfn></dt>
                  <dd data-metric="signature"></dd>
                </div>
                <div>
                  <dt><dfn class="defined-term" tabindex="0" data-definition-key="largestCluster">Largest cluster</dfn></dt>
                  <dd data-metric="largest-cluster">Loading…</dd>
                </div>
                <div>
                  <dt><dfn class="defined-term" tabindex="0" data-definition-key="pentagonDistances">Pentagon distances</dfn></dt>
                  <dd data-metric="distance-range">Loading…</dd>
                </div>
                <div>
                  <dt><dfn class="defined-term" tabindex="0" data-definition-key="distanceProfile">Distance profile</dfn></dt>
                  <dd data-metric="distance-profile">Loading…</dd>
                </div>
                <div>
                  <dt><dfn class="defined-term" tabindex="0" data-definition-key="ipr">IPR</dfn></dt>
                  <dd data-metric="ipr"></dd>
                </div>
                <div>
                  <dt><dfn class="defined-term" tabindex="0" data-definition-key="pointGroup">Point group</dfn></dt>
                  <dd data-metric="symmetry"></dd>
                </div>
                <div>
                  <dt><dfn class="defined-term" tabindex="0" data-definition-key="chirality">Chirality</dfn></dt>
                  <dd data-metric="chirality"></dd>
                </div>
                <div>
                  <dt><dfn class="defined-term" tabindex="0" data-definition-key="roundness">Roundness</dfn></dt>
                  <dd data-metric="roundness"></dd>
                </div>
              </dl>
              <p class="formula"><i>R</i> = 100 × (<i>V</i> / <i>V</i><sub>Telstar</sub>)²</p>
              <p class="source-note" data-role="source-note" hidden></p>
            </section>

            <section class="workshop-status" aria-labelledby="workshop-title">
              <h3 id="workshop-title">Physical prototype</h3>
              <p>This status tracks the stitching project; it is not a mathematical property.</p>
              <p class="status-chip" data-metric="status"></p>
            </section>

            <button class="button button--primary button--wide" type="button" data-action="toggle-compare">Add to comparison</button>

            <figure class="collection-map" data-role="collection-map" hidden>
              <figcaption>
                <strong>The whole catalogue at once.</strong>
                Horizontal position is adjacent pentagon pairs; vertical
                position is modeled roundness. Dark points match the current
                filters; the outlined point is selected.
              </figcaption>
              <svg data-role="collection-map-svg" viewBox="0 0 680 210" role="img"
                aria-label="Scatterplot of all 1,812 balls by adjacent pentagon pairs and roundness"></svg>
            </figure>
          </div>
        </aside>
      </main>

      <section class="compare-tray" data-role="compare-tray" aria-labelledby="compare-title" hidden>
        <header class="compare-tray__header">
          <div>
            <p class="eyebrow">Side by side</p>
            <h2 id="compare-title">Comparison <span data-role="compare-count"></span></h2>
          </div>
          <div class="compare-tray__actions">
            <label class="switch"><input type="checkbox" data-role="sync" checked /> Synchronize view</label>
            <label>Projection
              <select data-role="comparison-projection">
                <option value="perspective">Perspective</option>
                <option value="orthographic">Orthographic</option>
              </select>
            </label>
            <label>Smoothing
              <select data-role="comparison-smoothing">
                <option value="0">None</option>
                <option value="1">Low</option>
                <option value="2">Medium</option>
                <option value="3">High</option>
              </select>
            </label>
            <button class="button button--text" type="button" data-action="clear-compare">Clear</button>
          </div>
        </header>
        <p class="compare-note">Pin two to four balls. Synchronize view to align rotation, zoom and projection; smoothing is shared.</p>
        <div class="compare-grid" data-role="compare-grid"></div>
      </section>
      <button class="comparison-jump button button--primary" type="button"
        data-role="compare-jump" data-action="view-comparison" hidden>
        View comparison
      </button>
      <div class="toast" data-role="toast" role="status" aria-live="polite"></div>
    `;
  }

  #installTermDefinitions(): void {
    for (const term of this.#root.querySelectorAll<HTMLElement>(
      "[data-definition-key]",
    )) {
      const key = term.dataset.definitionKey as
        | keyof typeof TERM_DEFINITIONS
        | undefined;
      if (key === undefined) continue;
      const definition = TERM_DEFINITIONS[key];
      term.dataset.definition = definition;
      term.title = definition;
    }
  }

  #wireEvents(): void {
    const signal = this.#events.signal;
    const filters = element<HTMLFormElement>(this.#root, ".filters");

    filters.addEventListener(
      "input",
      () => this.#readFiltersFromForm(),
      { signal },
    );
    filters.addEventListener(
      "change",
      () => this.#readFiltersFromForm(),
      { signal },
    );
    filters.addEventListener(
      "reset",
      () => {
        window.setTimeout(() => {
          this.#state = { ...this.#state, filters: DEFAULT_FILTERS, page: 1 };
          this.#syncControls();
          this.#refresh("replace");
        });
      },
      { signal },
    );

    this.#root.addEventListener(
      "click",
      (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const card = target.closest<HTMLElement>("[data-ball-id]");
        const action = target.closest<HTMLElement>("[data-action]")?.dataset.action;
        if (action !== undefined) {
          event.preventDefault();
          void this.#handleAction(action, target);
          return;
        }
        if (target.closest("[data-view]") !== null) {
          event.preventDefault();
          void this.#handleAction("change-view", target);
          return;
        }
        if (card !== null) this.select(card.dataset.ballId ?? "");
      },
      { signal },
    );

    element(this.#root, ".view-tabs").addEventListener(
      "keydown",
      (event) => {
        if (!(event instanceof KeyboardEvent)) return;
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        event.stopPropagation();
        const views = ["panels", "primal", "dual"] as const;
        const current = views.indexOf(this.#state.view);
        const offset = event.key === "ArrowLeft" ? -1 : 1;
        const next = views[(current + offset + views.length) % views.length];
        if (next === undefined) return;
        this.#setState({ ...this.#state, view: next }, "replace", false);
        element<HTMLButtonElement>(
          this.#root,
          `[data-view='${next}']`,
        ).focus();
      },
      { signal },
    );

    this.#root.addEventListener(
      "change",
      (event) => {
        const target = event.target;
        if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement)) {
          return;
        }
        if (target.matches("[data-role='page-size']")) {
          this.#setState(
            { ...this.#state, pageSize: Number(target.value), page: 1 },
            "replace",
            false,
          );
        } else if (
          target.matches("[data-role='smoothing']") ||
          target.matches("[data-role='comparison-smoothing']")
        ) {
          this.#setState(
            {
              ...this.#state,
              smoothing: Number(target.value) as SmoothingLevel,
            },
            "replace",
            false,
          );
        } else if (target.matches("[data-role='sync']")) {
          this.#independentViewStates.clear();
          this.#setState(
            {
              ...this.#state,
              syncOrientation:
                target instanceof HTMLInputElement && target.checked,
            },
            "replace",
            false,
          );
        } else if (
          target.matches("[data-role='projection']") ||
          target.matches("[data-role='comparison-projection']")
        ) {
          const projection = target.value as ViewerProjection;
          if (projection !== "perspective" && projection !== "orthographic") {
            return;
          }
          this.#state = {
            ...this.#state,
            viewState: { ...this.#state.viewState, projection },
          };
          for (const [id, viewState] of this.#independentViewStates) {
            this.#independentViewStates.set(id, { ...viewState, projection });
          }
          this.#inspectorController?.setViewState?.({ projection });
          for (const controller of this.#compareControllers.values()) {
            controller.setViewState?.({ projection });
          }
          this.#syncControls();
          this.#writeUrl("replace");
        }
      },
      { signal },
    );

    window.addEventListener(
      "keydown",
      (event) => {
        if (
          event.defaultPrevented ||
          event.altKey ||
          event.ctrlKey ||
          event.metaKey ||
          isTypingTarget(event.target)
        ) {
          return;
        }
        if (event.key === "ArrowLeft") {
          event.preventDefault();
          this.#moveSelection(-1);
        } else if (event.key === "ArrowRight") {
          event.preventDefault();
          this.#moveSelection(1);
        } else if (event.key.toLocaleLowerCase() === "r") {
          event.preventDefault();
          this.#selectRandom();
        }
      },
      { signal },
    );

    window.addEventListener(
      "popstate",
      () => {
        this.#state = stateFromUrl(new URL(window.location.href));
        this.#syncControls();
        this.#refresh("none", true);
      },
      { signal },
    );
  }

  async #load(): Promise<void> {
    try {
      const balls = await this.#dependencies.loadBalls((loaded, total) => {
        const progress = element<HTMLProgressElement>(
          this.#root,
          "[data-role='load-progress']",
        );
        const copy = element<HTMLElement>(this.#root, "[data-role='load-copy']");
        if (total !== undefined && total > 0) {
          progress.max = total;
          progress.value = loaded;
          copy.textContent = `Loading the dataset… ${Math.round((loaded / total) * 100)}%`;
        } else {
          progress.removeAttribute("value");
          copy.textContent = `Loading the dataset… ${loaded.toLocaleString()} bytes`;
        }
      }, this.#events.signal);
      if (this.#destroyed) return;
      this.#balls = balls;
      this.#filterOptions = deriveFilterOptions(balls);
      this.#populateFilterOptions();
      this.#normalizeLoadedState();
      this.#syncControls();
      element<HTMLElement>(this.#root, "#atlas-status").hidden = true;
      element(this.#root, "#atlas-results").setAttribute("aria-busy", "false");
      this.#refresh("replace", true);
    } catch (error: unknown) {
      if (this.#destroyed) return;
      const status = element<HTMLElement>(this.#root, "#atlas-status");
      status.classList.add("load-state--error");
      const message = error instanceof Error ? error.message : "Unknown loading error";
      element(status, "[data-role='load-copy']").textContent =
        `The atlas could not be loaded. ${message}`;
      element<HTMLProgressElement>(status, "progress").hidden = true;
      const retry = document.createElement("button");
      retry.className = "button button--quiet";
      retry.type = "button";
      retry.dataset.action = "retry";
      retry.textContent = "Try again";
      status.append(retry);
      element(this.#root, "#result-count").textContent = "Dataset unavailable";
    }
  }

  #normalizeLoadedState(): void {
    const ids = new Set(this.#balls.map((ball) => ball.id));
    const selectedId =
      this.#state.selectedId !== null && ids.has(this.#state.selectedId)
        ? this.#state.selectedId
        : null;
    const compareIds = this.#state.compareIds.filter((id) => ids.has(id)).slice(0, 4);
    this.#state = { ...this.#state, selectedId, compareIds };
  }

  #populateFilterOptions(): void {
    setSelectOptions(
      element(this.#root, "#filter-adjacency"),
      this.#filterOptions.adjacencies,
      "Any",
    );
    setSelectOptions(
      element(this.#root, "#filter-signature"),
      this.#filterOptions.signatures,
      "Any",
    );
    setSelectOptions(
      element(this.#root, "#filter-symmetry"),
      this.#filterOptions.pointGroups,
      "Any",
    );
    setSelectOptions(
      element(this.#root, "#filter-status"),
      this.#filterOptions.statuses,
      "Any",
    );
  }

  #readFiltersFromForm(): void {
    const data = new FormData(
      element<HTMLFormElement>(this.#root, ".filters"),
    );
    const numberValue = (name: string, fallback: number): number => {
      const parsed = Number(data.get(name));
      return Number.isFinite(parsed) ? parsed : fallback;
    };
    const min = numberValue("roundnessMin", 0);
    const max = numberValue("roundnessMax", 100);
    const filters: AtlasFilters = {
      query: String(data.get("q") ?? ""),
      adjacency:
        String(data.get("adjacency") ?? "") === ""
          ? null
          : Number(data.get("adjacency")),
      signature: String(data.get("signature") ?? ""),
      pointGroup: String(data.get("pointGroup") ?? ""),
      chirality: String(data.get("chirality") ?? "all") as AtlasFilters["chirality"],
      ipr: String(data.get("ipr") ?? "all") as AtlasFilters["ipr"],
      roundnessMin: Math.min(min, max),
      roundnessMax: Math.max(min, max),
      status: String(data.get("status") ?? ""),
    };
    const sort = String(data.get("sort") ?? "adjacency-asc") as SortKey;
    this.#setState({ ...this.#state, filters, sort, page: 1 }, "replace", false);
    this.#syncControls();
  }

  #syncControls(): void {
    const filters = this.#state.filters;
    const setValue = (selector: string, value: string | number): void => {
      const control = element<HTMLInputElement | HTMLSelectElement>(
        this.#root,
        selector,
      );
      control.value = String(value);
    };
    setValue("#filter-search", filters.query);
    setValue("#filter-adjacency", filters.adjacency ?? "");
    setValue("#filter-signature", filters.signature);
    setValue("#filter-symmetry", filters.pointGroup);
    setValue("#filter-chirality", filters.chirality);
    setValue("#filter-ipr", filters.ipr);
    setValue("[name='roundnessMin']", filters.roundnessMin);
    setValue("[name='roundnessMax']", filters.roundnessMax);
    setValue("#filter-status", filters.status);
    setValue("#sort", this.#state.sort);
    setValue("[data-role='page-size']", this.#state.pageSize);
    for (const smoothing of this.#root.querySelectorAll<HTMLSelectElement>(
      "[data-role='smoothing'], [data-role='comparison-smoothing']",
    )) {
      smoothing.value = String(this.#state.smoothing);
    }
    for (const projection of this.#root.querySelectorAll<HTMLSelectElement>(
      "[data-role='projection'], [data-role='comparison-projection']",
    )) {
      projection.value = this.#state.viewState.projection;
    }
    element<HTMLInputElement>(this.#root, "[data-role='sync']").checked =
      this.#state.syncOrientation;
  }

  #setState(next: AtlasState, mode: UrlMode, inspectorChanged: boolean): void {
    this.#state = next;
    this.#refresh(mode, inspectorChanged);
  }

  #refresh(mode: UrlMode, inspectorChanged = false): void {
    this.#filtered = sortBalls(
      filterBalls(this.#balls, this.#state.filters),
      this.#state.sort,
    );
    const page = clampPage(
      this.#state.page,
      this.#filtered.length,
      this.#state.pageSize,
    );
    if (page !== this.#state.page) this.#state = { ...this.#state, page };
    this.#renderResults();
    this.#renderOverview();
    if (inspectorChanged) void this.#renderInspector();
    else this.#renderInspectorControls();
    void this.#renderComparison();
    this.#writeUrl(mode);
  }

  #writeUrl(mode: UrlMode): void {
    if (mode === "none") return;
    const url = stateToUrl(this.#state, new URL(window.location.href));
    if (mode === "push") window.history.pushState(null, "", url);
    else window.history.replaceState(null, "", url);
  }

  #renderResults(): void {
    const resultCount = element(this.#root, "#result-count");
    resultCount.textContent = `${this.#filtered.length.toLocaleString()} of ${this.#balls.length.toLocaleString()} balls`;
    const grid = element(this.#root, "#atlas-results");
    grid.replaceChildren();

    if (this.#filtered.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      const heading = document.createElement("h3");
      heading.textContent = "No balls match these filters";
      const copy = document.createElement("p");
      copy.textContent = "Try a wider roundness range or clear one of the categorical filters.";
      const clear = document.createElement("button");
      clear.className = "button button--quiet";
      clear.type = "button";
      clear.dataset.action = "clear-filters";
      clear.textContent = "Clear filters";
      empty.append(heading, copy, clear);
      grid.append(empty);
    } else {
      const start = (this.#state.page - 1) * this.#state.pageSize;
      const pageBalls = this.#filtered.slice(start, start + this.#state.pageSize);
      const fragment = document.createDocumentFragment();
      for (const ball of pageBalls) fragment.append(this.#createCard(ball));
      grid.append(fragment);
    }

    const pagination = element<HTMLElement>(this.#root, ".pagination");
    const pageCount = Math.max(1, Math.ceil(this.#filtered.length / this.#state.pageSize));
    pagination.hidden = this.#filtered.length === 0;
    element(pagination, "[data-role='page-label']").textContent =
      `Page ${this.#state.page.toLocaleString()} of ${pageCount.toLocaleString()}`;
    element<HTMLButtonElement>(pagination, "[data-action='previous-page']").disabled =
      this.#state.page <= 1;
    element<HTMLButtonElement>(pagination, "[data-action='next-page']").disabled =
      this.#state.page >= pageCount;
  }

  #renderOverview(): void {
    const figure = element<HTMLElement>(this.#root, "[data-role='collection-map']");
    const svg = element<SVGSVGElement>(
      this.#root,
      "[data-role='collection-map-svg']",
    );
    if (this.#balls.length === 0) {
      figure.hidden = true;
      return;
    }
    figure.hidden = false;
    svg.replaceChildren();

    const width = 680;
    const height = 210;
    const margin = { left: 38, right: 12, top: 10, bottom: 29 };
    const xMaximum = Math.max(
      1,
      ...this.#balls.map((ball) => ball.adjacentPentagonPairs),
    );
    const yMinimum = Math.floor(
      Math.min(...this.#balls.map((ball) => ball.roundnessPercent)),
    );
    const yMaximum = Math.ceil(
      Math.max(...this.#balls.map((ball) => ball.roundnessPercent)),
    );
    const x = (value: number): number =>
      margin.left +
      (value / xMaximum) * (width - margin.left - margin.right);
    const y = (value: number): number =>
      height -
      margin.bottom -
      ((value - yMinimum) / Math.max(1, yMaximum - yMinimum)) *
        (height - margin.top - margin.bottom);
    const filteredIds = new Set(this.#filtered.map((ball) => ball.id));

    const axis = document.createElementNS(SVG_NS, "path");
    axis.setAttribute(
      "d",
      `M${margin.left} ${margin.top}V${height - margin.bottom}H${width - margin.right}`,
    );
    axis.classList.add("collection-map__axis");
    svg.append(axis);

    for (const ball of this.#balls) {
      if (ball.id === this.#state.selectedId) continue;
      const point = document.createElementNS(SVG_NS, "circle");
      point.setAttribute("cx", String(x(ball.adjacentPentagonPairs)));
      point.setAttribute("cy", String(y(ball.roundnessPercent)));
      point.setAttribute("r", filteredIds.has(ball.id) ? "1.5" : "1");
      point.classList.add(
        "collection-map__point",
        filteredIds.has(ball.id)
          ? "collection-map__point--match"
          : "collection-map__point--muted",
      );
      svg.append(point);
    }

    const selected = this.#selectedBall();
    if (selected !== undefined) {
      const point = document.createElementNS(SVG_NS, "circle");
      point.setAttribute("cx", String(x(selected.adjacentPentagonPairs)));
      point.setAttribute("cy", String(y(selected.roundnessPercent)));
      point.setAttribute("r", "4");
      point.classList.add("collection-map__point", "collection-map__point--selected");
      svg.append(point);
    }

    const label = (
      copy: string,
      xPosition: number,
      yPosition: number,
      anchor = "middle",
    ): void => {
      const text = document.createElementNS(SVG_NS, "text");
      text.textContent = copy;
      text.setAttribute("x", String(xPosition));
      text.setAttribute("y", String(yPosition));
      text.setAttribute("text-anchor", anchor);
      text.classList.add("collection-map__label");
      svg.append(text);
    };
    label("adjacent pentagon pairs", (margin.left + width - margin.right) / 2, 206);
    label("0", x(0), 196);
    label(String(xMaximum), x(xMaximum), 196);
    label(`${yMaximum}%`, margin.left - 5, margin.top + 4, "end");
    label(`${yMinimum}%`, margin.left - 5, height - margin.bottom + 3, "end");
  }

  #createCard(ball: BallSummary): HTMLElement {
    const article = document.createElement("article");
    article.className = "ball-card";
    article.dataset.ballId = ball.id;
    if (ball.id === this.#state.selectedId) article.classList.add("is-selected");

    const selectButton = document.createElement("button");
    selectButton.type = "button";
    selectButton.className = "ball-card__select";
    selectButton.dataset.ballId = ball.id;
    selectButton.setAttribute("aria-pressed", String(ball.id === this.#state.selectedId));
    selectButton.setAttribute(
      "aria-label",
      `Inspect ball ${ball.id}, ${ball.adjacentPentagonPairs} adjacent pentagon pairs`,
    );
    const graphWrap = document.createElement("span");
    graphWrap.className = "ball-card__graph";
    if (this.#dependencies.createThumbnail === undefined) {
      graphWrap.append(createPentagonGraphSvg(ball));
    } else {
      try {
        graphWrap.append(this.#dependencies.createThumbnail(ball));
      } catch {
        graphWrap.append(createPentagonGraphSvg(ball));
      }
    }
    const identity = document.createElement("span");
    identity.className = "ball-card__identity";
    const ordinal = document.createElement("strong");
    ordinal.textContent = `No. ${ball.ordinal}`;
    identity.append(ordinal);
    const adjacent = document.createElement("span");
    adjacent.className = "ball-card__adjacency";
    adjacent.innerHTML = `<strong>${ball.adjacentPentagonPairs}</strong><small>pair${ball.adjacentPentagonPairs === 1 ? "" : "s"}</small>`;
    const signature = document.createElement("span");
    signature.className = "ball-card__signature";
    signature.textContent = ball.signature || "12 isolated pentagons";
    selectButton.append(graphWrap, identity, adjacent, signature);

    const compare = document.createElement("button");
    compare.type = "button";
    compare.className = "ball-card__pin";
    compare.dataset.action = "toggle-card-compare";
    compare.dataset.id = ball.id;
    const pinned = this.#state.compareIds.includes(ball.id);
    compare.setAttribute("aria-pressed", String(pinned));
    compare.setAttribute(
      "aria-label",
      `${pinned ? "Remove" : "Add"} ball ${ball.id} ${pinned ? "from" : "to"} comparison`,
    );
    compare.textContent = pinned ? "Pinned" : "Compare";
    article.append(selectButton, compare);
    return article;
  }

  async #renderInspector(): Promise<void> {
    const ball = this.#selectedBall();
    const empty = element<HTMLElement>(this.#root, "[data-role='inspector-empty']");
    const content = element<HTMLElement>(this.#root, "[data-role='inspector-content']");
    if (ball === undefined) {
      empty.hidden = false;
      content.hidden = true;
      this.#inspectorController?.dispose();
      this.#inspectorController = null;
      return;
    }
    empty.hidden = true;
    content.hidden = false;
    this.#paintInspectorMetrics(ball);
    this.#renderInspectorControls();
    await this.#mountInspectorViewer(ball);
    void this.#loadDetail(ball);
  }

  #renderInspectorControls(): void {
    const ball = this.#selectedBall();
    if (ball === undefined) return;
    for (const tab of this.#root.querySelectorAll<HTMLButtonElement>("[data-view]")) {
      const selected = tab.dataset.view === this.#state.view;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      if (selected) {
        element<HTMLElement>(this.#root, "#viewer-panel").setAttribute(
          "aria-labelledby",
          tab.id,
        );
      }
    }
    element<HTMLSelectElement>(this.#root, "[data-role='smoothing']").value =
      String(this.#state.smoothing);
    const captions: Readonly<Record<AtlasState["view"], string>> = {
      panels:
        "Panels: pentagons are dark; emphasized red seams mark touching pentagons.",
      primal:
        "Primal graph: the fullerene’s 60 carbon-like vertices and 90 edges.",
      dual:
        "Dual graph: one node per panel; node size distinguishes pentagons from hexagons.",
    };
    element(this.#root, "[data-role='view-caption']").textContent =
      captions[this.#state.view];
    const compare = element<HTMLButtonElement>(
      this.#root,
      "[data-action='toggle-compare']",
    );
    const pinned = this.#state.compareIds.includes(ball.id);
    compare.textContent = pinned ? "Remove from comparison" : "Add to comparison";
    compare.setAttribute("aria-pressed", String(pinned));

    const options = this.#viewerOptionsFor("inspector");
    void this.#inspectorController?.update(ball, options);
  }

  #paintInspectorMetrics(ball: BallSummary | BallDetail): void {
    element(this.#root, "[data-role='ball-title']").textContent = `Ball ${ball.ordinal}`;
    element(this.#root, "[data-role='ball-id']").textContent = ball.id;
    element(this.#root, "[data-metric='adjacency']").textContent =
      String(ball.adjacentPentagonPairs);
    element(this.#root, "[data-metric='signature']").textContent =
      ball.signature || "12 isolated pentagons";
    element(this.#root, "[data-metric='symmetry']").textContent = ball.pointGroup;
    element(this.#root, "[data-metric='chirality']").textContent =
      ball.chirality[0]?.toLocaleUpperCase() + ball.chirality.slice(1);
    element(this.#root, "[data-metric='ipr']").textContent = ball.isIpr
      ? "Yes — all pentagons isolated"
      : "No";
    element(this.#root, "[data-metric='roundness']").textContent =
      formatRoundness(ball.roundnessPercent);
    element(this.#root, "[data-metric='status']").textContent =
      ball.stitchingStatus || "Not recorded";
    const detail = "largestClusterSize" in ball ? ball : undefined;
    element(this.#root, "[data-metric='largest-cluster']").textContent =
      detail?.largestClusterSize === undefined
        ? "Loading…"
        : `${detail.largestClusterSize} pentagon${detail.largestClusterSize === 1 ? "" : "s"}`;
    element(this.#root, "[data-metric='distance-range']").textContent =
      detail?.pentagonDistanceMin === undefined ||
      detail.pentagonDistanceMax === undefined
        ? "Loading…"
        : `${detail.pentagonDistanceMin}–${detail.pentagonDistanceMax} dual edges`;
    element(this.#root, "[data-metric='distance-profile']").textContent =
      detail?.pentagonDistanceDistribution === undefined
        ? "Loading…"
        : detail.pentagonDistanceDistribution
            .map(({ distance, count }) => `d${distance}: ${count}`)
            .join(" · ");
    const source = element<HTMLElement>(this.#root, "[data-role='source-note']");
    const sourceNote = "sourceNote" in ball ? ball.sourceNote : undefined;
    source.hidden = sourceNote === undefined;
    source.textContent = sourceNote ?? "";
  }

  async #loadDetail(ball: BallSummary): Promise<void> {
    if (this.#dependencies.loadBallDetail === undefined) return;
    const request = ++this.#detailRequest;
    try {
      const detail = await this.#dependencies.loadBallDetail(ball.id);
      if (
        request !== this.#detailRequest ||
        this.#state.selectedId !== ball.id ||
        this.#destroyed
      ) {
        return;
      }
      this.#paintInspectorMetrics(detail);
    } catch {
      this.#toast("Additional detail could not be loaded.");
    }
  }

  async #mountInspectorViewer(ball: BallSummary): Promise<void> {
    const request = ++this.#viewerRequest;
    this.#inspectorController?.dispose();
    this.#inspectorController = null;
    const host = element<HTMLElement>(this.#root, "[data-role='viewer']");
    host.classList.remove("viewer-host--fallback");
    host.replaceChildren();
    if (this.#dependencies.mountViewer === undefined) {
      renderFallback(host, ball);
      return;
    }
    try {
      const controller = await this.#dependencies.mountViewer(
        host,
        ball,
        this.#viewerOptionsFor("inspector"),
      );
      if (request !== this.#viewerRequest || this.#destroyed) {
        controller.dispose();
        return;
      }
      this.#inspectorController = controller;
    } catch {
      renderFallback(host, ball);
      this.#toast("The 3D view failed; showing the adjacency graph instead.");
    }
  }

  async #renderComparison(): Promise<void> {
    const tray = element<HTMLElement>(this.#root, "[data-role='compare-tray']");
    const grid = element<HTMLElement>(this.#root, "[data-role='compare-grid']");
    const compareBalls = this.#state.compareIds
      .map((id) => this.#balls.find((ball) => ball.id === id))
      .filter((ball): ball is BallSummary => ball !== undefined);
    tray.hidden = compareBalls.length === 0;
    const jump = element<HTMLButtonElement>(
      this.#root,
      "[data-role='compare-jump']",
    );
    jump.hidden = compareBalls.length === 0;
    jump.textContent = `View comparison (${compareBalls.length}/4)`;
    element(this.#root, "[data-role='compare-count']").textContent =
      `${compareBalls.length}/4`;
    element<HTMLInputElement>(this.#root, "[data-role='sync']").checked =
      this.#state.syncOrientation;
    const renderKey = compareBalls.map((ball) => ball.id).join(",");
    if (
      renderKey === this.#comparisonRenderKey &&
      this.#compareControllers.size === compareBalls.length
    ) {
      for (const ball of compareBalls) {
        const controller = this.#compareControllers.get(ball.id);
        await controller?.update(
          ball,
          this.#viewerOptionsFor(ball.id),
        );
      }
      return;
    }

    const request = ++this.#comparisonRequest;
    this.#comparisonRenderKey = renderKey;
    for (const controller of this.#compareControllers.values()) controller.dispose();
    this.#compareControllers.clear();
    grid.replaceChildren();
    if (compareBalls.length === 0) return;

    const mounts: Promise<void>[] = [];
    for (const ball of compareBalls) {
      const slot = document.createElement("article");
      slot.className = "compare-slot";
      const header = document.createElement("header");
      const title = document.createElement("h3");
      title.textContent = `No. ${ball.ordinal}`;
      const remove = document.createElement("button");
      remove.className = "icon-button";
      remove.type = "button";
      remove.dataset.action = "remove-compare";
      remove.dataset.id = ball.id;
      remove.setAttribute("aria-label", `Remove ball ${ball.id} from comparison`);
      remove.textContent = "×";
      header.append(title, remove);
      const host = document.createElement("div");
      host.className = "viewer-host compare-slot__viewer";
      const evidence = document.createElement("div");
      evidence.className = "compare-slot__evidence";
      evidence.append(createPentagonGraphSvg(ball));
      const metrics = document.createElement("dl");
      metrics.className = "compare-slot__metrics";
      const comparisonMetrics: readonly (readonly [string, string])[] = [
        ["Adjacent", String(ball.adjacentPentagonPairs)],
        ["Signature", ball.signature],
        ["Roundness", formatRoundness(ball.roundnessPercent)],
        ["Point group", ball.pointGroup],
      ];
      for (const [term, value] of comparisonMetrics) {
        const row = document.createElement("div");
        const name = document.createElement("dt");
        const description = document.createElement("dd");
        name.textContent = term;
        description.textContent = value;
        row.append(name, description);
        metrics.append(row);
      }
      evidence.append(metrics);
      slot.append(header, host, evidence);
      grid.append(slot);
      mounts.push(this.#mountCompareViewer(host, ball, request));
    }
    await Promise.all(mounts);
  }

  async #mountCompareViewer(
    host: HTMLElement,
    ball: BallSummary,
    request: number,
  ): Promise<void> {
    if (this.#dependencies.mountViewer === undefined) {
      renderFallback(host, ball);
      return;
    }
    try {
      const controller = await this.#dependencies.mountViewer(
        host,
        ball,
        this.#viewerOptionsFor(ball.id),
      );
      if (
        request !== this.#comparisonRequest ||
        this.#destroyed ||
        !this.#state.compareIds.includes(ball.id)
      ) {
        controller.dispose();
        return;
      }
      this.#compareControllers.set(ball.id, controller);
    } catch {
      renderFallback(host, ball);
    }
  }

  #viewerOptionsFor(sourceId: string): ViewerOptions {
    return viewerOptions(
      this.#state,
      true,
      (viewState) => this.#viewStateChanged(viewState, sourceId),
      this.#state.syncOrientation
        ? this.#state.viewState
        : (this.#independentViewStates.get(sourceId) ?? this.#state.viewState),
    );
  }

  #viewStateChanged(viewState: ViewerViewState, sourceId: string): void {
    if (!this.#state.syncOrientation) {
      this.#independentViewStates.set(sourceId, viewState);
      if (sourceId === "inspector") {
        this.#state = { ...this.#state, viewState };
        this.#writeUrl("replace");
      }
      return;
    }
    this.#state = { ...this.#state, viewState };
    this.#writeUrl("replace");
    if (sourceId !== "inspector") {
      this.#inspectorController?.setViewState?.(viewState);
    }
    for (const [id, controller] of this.#compareControllers) {
      if (id !== sourceId) controller.setViewState?.(viewState);
    }
  }

  async #handleAction(action: string, target: Element): Promise<void> {
    switch (action) {
      case "standard": {
        const standard =
          this.#balls.find((ball) => ball.isIpr) ??
          this.#balls.find((ball) => ball.ordinal === 1);
        if (standard !== undefined) this.select(standard.id);
        return;
      }
      case "random":
        this.#selectRandom();
        return;
      case "retry":
        element(this.#root, "#atlas-status").classList.remove("load-state--error");
        await this.#load();
        return;
      case "clear-filters":
        this.#state = { ...this.#state, filters: DEFAULT_FILTERS, page: 1 };
        this.#syncControls();
        this.#refresh("replace");
        return;
      case "previous-page":
        this.#changePage(-1);
        return;
      case "next-page":
        this.#changePage(1);
        return;
      case "copy-link":
        await this.#copyLink();
        return;
      case "reset-view":
        this.#state = {
          ...this.#state,
          viewState: {
            ...this.#state.viewState,
            orientation: IDENTITY_ORIENTATION,
            zoom: 1,
          },
        };
        this.#independentViewStates.clear();
        this.#inspectorController?.setViewState?.(this.#state.viewState);
        for (const controller of this.#compareControllers.values()) {
          controller.setViewState?.(this.#state.viewState);
        }
        this.#writeUrl("replace");
        return;
      case "canonical-view":
        this.#inspectorController?.useCanonicalOrientation?.();
        for (const controller of this.#compareControllers.values()) {
          controller.useCanonicalOrientation?.();
        }
        return;
      case "download-svg":
        await this.#downloadSvg();
        return;
      case "view-comparison":
        element<HTMLElement>(this.#root, "[data-role='compare-tray']").scrollIntoView({
          block: "start",
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "auto"
            : "smooth",
        });
        return;
      case "toggle-compare": {
        const selected = this.#selectedBall();
        if (selected !== undefined) this.#toggleCompare(selected.id);
        return;
      }
      case "toggle-card-compare":
      case "remove-compare": {
        const id = target.closest<HTMLElement>("[data-id]")?.dataset.id;
        if (id !== undefined) this.#toggleCompare(id);
        return;
      }
      case "clear-compare":
        this.#setState({ ...this.#state, compareIds: [] }, "replace", false);
        return;
    }
    const view = target.closest<HTMLElement>("[data-view]")?.dataset.view;
    if (view === "panels" || view === "primal" || view === "dual") {
      this.#setState({ ...this.#state, view }, "replace", false);
    }
  }

  #toggleCompare(id: string): void {
    const current = this.#state.compareIds;
    const exists = current.includes(id);
    if (!exists && current.length >= 4) {
      this.#toast("Comparison is full. Remove a ball before adding another.");
      return;
    }
    const compareIds = exists
      ? current.filter((candidate) => candidate !== id)
      : [...current, id];
    this.#setState({ ...this.#state, compareIds }, "replace", false);
  }

  #changePage(offset: number): void {
    this.#setState(
      { ...this.#state, page: this.#state.page + offset },
      "replace",
      false,
    );
    element(this.#root, "#atlas-results").scrollIntoView({
      block: "start",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  }

  #moveSelection(offset: number): void {
    if (this.#filtered.length === 0) return;
    const current = this.#filtered.findIndex(
      (ball) => ball.id === this.#state.selectedId,
    );
    const index =
      current < 0
        ? 0
        : Math.max(0, Math.min(this.#filtered.length - 1, current + offset));
    const ball = this.#filtered[index];
    if (ball === undefined) return;
    const page = Math.floor(index / this.#state.pageSize) + 1;
    this.#state = { ...this.#state, page };
    this.select(ball.id);
  }

  #selectRandom(): void {
    const source = this.#filtered.length > 0 ? this.#filtered : this.#balls;
    if (source.length === 0) return;
    const random = this.#dependencies.random?.() ?? Math.random();
    const index = Math.min(source.length - 1, Math.floor(Math.max(0, random) * source.length));
    const ball = source[index];
    if (ball !== undefined) this.select(ball.id);
  }

  #selectedBall(): BallSummary | undefined {
    return this.#balls.find((ball) => ball.id === this.#state.selectedId);
  }

  async #copyLink(): Promise<void> {
    const url = stateToUrl(this.#state, new URL(window.location.href)).toString();
    try {
      if (this.#dependencies.copyText !== undefined) {
        await this.#dependencies.copyText(url);
      } else if (navigator.clipboard !== undefined) {
        await navigator.clipboard.writeText(url);
      } else {
        throw new Error("Clipboard unavailable");
      }
      this.#toast("Link copied.");
    } catch {
      window.prompt("Copy this link", url);
    }
  }

  async #downloadSvg(): Promise<void> {
    const ball = this.#selectedBall();
    if (ball === undefined) return;
    const options = {
      view: this.#state.view,
      smoothing: this.#state.smoothing,
      viewState: this.#state.viewState,
      interactive: false,
      synchronizeView: true,
    } as const;
    let svg: string | undefined;
    try {
      svg = await this.#inspectorController?.toSvg?.();
      if (svg === undefined && this.#dependencies.exportSvg !== undefined) {
        svg = await this.#dependencies.exportSvg(ball, options);
      }
      if (svg === undefined) {
        svg = new XMLSerializer().serializeToString(createPentagonGraphSvg(ball));
      }
      downloadText(`telstar-${ball.id}-${this.#state.view}.svg`, svg);
      this.#toast("SVG downloaded.");
    } catch {
      this.#toast("SVG export failed.");
    }
  }

  #toast(message: string): void {
    const toast = element<HTMLElement>(this.#root, "[data-role='toast']");
    toast.textContent = message;
    toast.classList.add("toast--visible");
    window.setTimeout(() => toast.classList.remove("toast--visible"), 2400);
  }

  #disposeViewers(): void {
    this.#comparisonRequest += 1;
    this.#comparisonRenderKey = "";
    this.#inspectorController?.dispose();
    this.#inspectorController = null;
    for (const controller of this.#compareControllers.values()) controller.dispose();
    this.#compareControllers.clear();
    this.#independentViewStates.clear();
  }
}

export function mountTelstarAtlas(
  root: HTMLElement,
  dependencies: AtlasDependencies,
): MountedAtlas {
  return new TelstarAtlasApp(root, dependencies);
}
