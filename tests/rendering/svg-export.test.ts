import { describe, expect, it } from "vitest";
import { ballToSvg } from "../../src/rendering/svg-export";
import type { BallGeometry } from "../../src/rendering/types";

const twoPentagons: BallGeometry = {
  vertices: [
    [0, 0, 1],
    [1, 0, 1],
    [1.2, 1, 0],
    [0.5, 1.6, 0],
    [-0.2, 1, 0],
    [0.8, -1, 0],
    [0, -1.5, 0],
    [-0.8, -1, 0],
  ],
  faces: [
    [0, 1, 2, 3, 4],
    [1, 0, 7, 6, 5],
  ],
  valveFaceIndex: 0,
};

describe("SVG export", () => {
  it("exports a standalone, scalable and accessible SVG", () => {
    const svg = ballToSvg(twoPentagons, {
      width: 400,
      height: 300,
      title: "A & B",
    });
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('viewBox="0 0 400 300"');
    expect(svg).toContain("<title id=\"title\">A &amp; B</title>");
    expect(svg).toContain("</svg>");
  });

  it("exports the explicit pentagon-pentagon edge highlight", () => {
    const svg = ballToSvg(twoPentagons);
    expect(svg).toContain('stroke="#e24a33"');
    expect(svg).toContain('stroke-width="3.5"');
  });

  it("supports the primal and dual views", () => {
    expect(ballToSvg(twoPentagons, { mode: "primal" })).toContain(
      "<polygon",
    );
    expect(ballToSvg(twoPentagons, { mode: "dual" })).toContain("<circle");
  });
});
