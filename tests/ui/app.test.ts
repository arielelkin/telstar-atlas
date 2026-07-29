import { beforeEach, describe, expect, it, vi } from "vitest";
import { mountTelstarAtlas } from "../../src/ui/app";
import type {
  AtlasDependencies,
  ViewerController,
} from "../../src/ui/contracts";
import { BALLS } from "./fixtures";

async function settle(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe("Telstar atlas application", () => {
  beforeEach(() => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn(() => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });
  });

  it("shows every loaded ball in the macro overview and paginated cards", async () => {
    const root = document.createElement("div");
    document.body.append(root);
    const createThumbnail = vi.fn((ball: (typeof BALLS)[number]) => {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.classList.add("ball-thumbnail");
      svg.dataset.ballId = ball.id;
      return svg;
    });
    const app = mountTelstarAtlas(root, {
      loadBalls: async () => BALLS,
      createThumbnail,
    });
    await settle();

    expect(root.querySelectorAll(".collection-map__point")).toHaveLength(3);
    expect(root.querySelectorAll(".ball-card")).toHaveLength(3);
    expect(root.querySelectorAll(".ball-card .ball-thumbnail")).toHaveLength(3);
    expect(createThumbnail).toHaveBeenCalledTimes(3);
    expect(root.querySelector("#result-count")?.textContent).toBe("3 of 3 balls");
    const inspectorContent = root.querySelector("[data-role='inspector-content']");
    expect(
      inspectorContent?.querySelector(".button--wide + .collection-map"),
    ).not.toBeNull();
    app.destroy();
  });

  it("updates mounted viewers in place when smoothing and projection change", async () => {
    const root = document.createElement("div");
    document.body.append(root);
    const controllers: ViewerController[] = [];
    const mountViewer = vi.fn<NonNullable<AtlasDependencies["mountViewer"]>>(
      (host) => {
        host.append(document.createElement("canvas"));
        const controller: ViewerController = {
          update: vi.fn(),
          setViewState: vi.fn(),
          dispose: vi.fn(),
        };
        controllers.push(controller);
        return controller;
      },
    );
    const app = mountTelstarAtlas(root, {
      loadBalls: async () => BALLS,
      mountViewer,
    });
    await settle();
    app.select("C60-0042");
    await settle();

    const compare = root.querySelector<HTMLButtonElement>(
      ".ball-card[data-ball-id='C60-0042'] .ball-card__pin",
    );
    compare?.click();
    await settle();
    expect(mountViewer).toHaveBeenCalledTimes(2);

    const smoothing = root.querySelector<HTMLSelectElement>(
      "[data-role='smoothing']",
    );
    expect(smoothing).not.toBeNull();
    smoothing!.value = "3";
    smoothing!.dispatchEvent(new Event("change", { bubbles: true }));
    await settle();
    expect(mountViewer).toHaveBeenCalledTimes(2);
    expect(controllers.every((controller) => vi.mocked(controller.update).mock.calls.length > 0))
      .toBe(true);

    const projection = root.querySelector<HTMLSelectElement>(
      "[data-role='projection']",
    );
    projection!.value = "orthographic";
    projection!.dispatchEvent(new Event("change", { bubbles: true }));
    expect(
      controllers.every(
        (controller) =>
          vi.mocked(controller.setViewState!).mock.calls.at(-1)?.[0].projection ===
          "orthographic",
      ),
    ).toBe(true);
    expect(new URL(window.location.href).searchParams.get("projection")).toBe(
      "orthographic",
    );
    app.destroy();
  });

  it("preserves independent comparison views when membership changes", async () => {
    const root = document.createElement("div");
    document.body.append(root);
    const mountViewer = vi.fn<NonNullable<AtlasDependencies["mountViewer"]>>(
      () => ({
        update: vi.fn(),
        setViewState: vi.fn(),
        dispose: vi.fn(),
      }),
    );
    const app = mountTelstarAtlas(root, {
      loadBalls: async () => BALLS,
      mountViewer,
    });
    await settle();
    app.select("C60-0042");
    await settle();

    for (const id of ["C60-0001", "C60-0042"]) {
      root
        .querySelector<HTMLButtonElement>(
          `.ball-card[data-ball-id='${id}'] .ball-card__pin`,
        )
        ?.click();
      await settle();
    }
    const sync = root.querySelector<HTMLInputElement>("[data-role='sync']");
    sync!.checked = false;
    sync!.dispatchEvent(new Event("change", { bubbles: true }));
    await settle();

    const firstBallCalls = mountViewer.mock.calls.filter(
      ([, ball]) => ball.id === "C60-0001",
    );
    const beforeMembershipChange = firstBallCalls.at(-1);
    expect(beforeMembershipChange).toBeDefined();
    beforeMembershipChange![2].onViewStateChange({
      orientation: { x: 0, y: 0.5, z: 0, w: 0.866 },
      zoom: 2,
      projection: "orthographic",
    });

    root
      .querySelector<HTMLButtonElement>(
        ".ball-card[data-ball-id='C60-0116'] .ball-card__pin",
      )
      ?.click();
    await settle();
    const remountedFirstBall = mountViewer.mock.calls
      .filter(([, ball]) => ball.id === "C60-0001")
      .at(-1);
    expect(remountedFirstBall?.[2].viewState).toMatchObject({
      zoom: 2,
      projection: "orthographic",
    });
    app.destroy();
  });
});
