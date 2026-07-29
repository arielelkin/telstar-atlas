import { describe, expect, it } from "vitest";
import { DEFAULT_STATE } from "../../src/ui/state";
import { stateFromUrl, stateToUrl } from "../../src/ui/url-state";

describe("atlas URL state", () => {
  it("parses shareable selection, comparison, view, and filters", () => {
    const state = stateFromUrl(
      new URL(
        "https://example.test/?ball=C60-0116&compare=C60-0001,C60-0116&view=dual&smooth=3&adj=6&chirality=unknown&ipr=non-ipr&page=2&projection=orthographic&zoom=1.75&orientation=0,0.5,0,0.86603",
      ),
    );
    expect(state).toMatchObject({
      selectedId: "C60-0116",
      compareIds: ["C60-0001", "C60-0116"],
      view: "dual",
      smoothing: 3,
      page: 2,
      filters: {
        adjacency: 6,
        chirality: "unknown",
        ipr: "non-ipr",
      },
      viewState: {
        projection: "orthographic",
        zoom: 1.75,
        orientation: { x: 0, y: 0.5, z: 0, w: 0.86603 },
      },
    });
  });

  it("rejects invalid enum and numeric values", () => {
    const state = stateFromUrl(
      new URL("https://example.test/?view=inside-out&sort=nope&page=-3&smooth=9"),
    );
    expect(state.view).toBe(DEFAULT_STATE.view);
    expect(state.sort).toBe(DEFAULT_STATE.sort);
    expect(state.page).toBe(1);
    expect(state.smoothing).toBe(DEFAULT_STATE.smoothing);
  });

  it("round-trips non-default state without noisy default parameters", () => {
    const state = {
      ...DEFAULT_STATE,
      selectedId: "C60-0042",
      compareIds: ["C60-0001", "C60-0042"],
      view: "primal" as const,
      syncOrientation: false,
      viewState: {
        orientation: { x: 0.1, y: 0.2, z: 0.3, w: 0.9 },
        zoom: 1.4,
        projection: "orthographic" as const,
      },
      filters: {
        ...DEFAULT_STATE.filters,
        query: "0042",
        roundnessMin: 90,
      },
    };
    const url = stateToUrl(state, new URL("https://example.test/atlas?old=1#top"));
    expect(url.searchParams.get("ball")).toBe("C60-0042");
    expect(url.searchParams.get("compare")).toBe("C60-0001,C60-0042");
    expect(url.searchParams.get("sync")).toBe("0");
    expect(url.searchParams.get("projection")).toBe("orthographic");
    expect(url.searchParams.get("zoom")).toBe("1.4");
    expect(url.searchParams.get("orientation")).toBe("0.10000,0.20000,0.30000,0.90000");
    expect(url.searchParams.has("sort")).toBe(false);
    expect(stateFromUrl(url)).toMatchObject({
      selectedId: state.selectedId,
      compareIds: state.compareIds,
      view: state.view,
      syncOrientation: false,
      viewState: state.viewState,
      filters: {
        query: "0042",
        roundnessMin: 90,
      },
    });
  });
});
