import { describe, expect, it } from "vitest";
import { createPentagonGraphSvg } from "../../src/ui/adjacency-graph";
import { BALLS } from "./fixtures";

describe("pentagon adjacency small multiple", () => {
  it("renders exactly twelve pentagon nodes and the supplied shared edges", () => {
    const ball = BALLS[1];
    expect(ball).toBeDefined();
    const svg = createPentagonGraphSvg(ball!);
    expect(svg.querySelectorAll(".pentagon-graph__node")).toHaveLength(12);
    expect(svg.querySelectorAll(".pentagon-graph__edge")).toHaveLength(3);
    expect(svg.getAttribute("aria-label")).toContain("3 adjacent pairs");
  });

  it("renders the IPR ball as twelve isolated nodes", () => {
    const ball = BALLS[0];
    expect(ball).toBeDefined();
    const svg = createPentagonGraphSvg(ball!);
    expect(svg.querySelectorAll(".pentagon-graph__node")).toHaveLength(12);
    expect(svg.querySelectorAll(".pentagon-graph__edge")).toHaveLength(0);
  });
});
