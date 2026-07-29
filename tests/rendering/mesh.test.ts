import { describe, expect, it } from "vitest";
import {
  getSmoothedMesh,
  subdivideMesh,
} from "../../src/rendering/mesh";
import type { BallGeometry, Mesh } from "../../src/rendering/types";

const cube: BallGeometry = {
  vertices: [
    [-1, -1, -1],
    [1, -1, -1],
    [1, 1, -1],
    [-1, 1, -1],
    [-1, -1, 1],
    [1, -1, 1],
    [1, 1, 1],
    [-1, 1, 1],
  ],
  faces: [
    [0, 3, 2, 1],
    [4, 5, 6, 7],
    [0, 1, 5, 4],
    [1, 2, 6, 5],
    [2, 3, 7, 6],
    [3, 0, 4, 7],
  ],
  valveFaceIndex: 0,
};

describe("Catmull-Clark subdivision", () => {
  it("creates one point per face, edge, and vertex", () => {
    const source: Mesh = {
      vertices: cube.vertices,
      faces: cube.faces,
      sourceFaces: cube.faces.map((_face, index) => index),
      depth: 0,
    };
    const result = subdivideMesh(source);
    expect(result.vertices).toHaveLength(6 + 12 + 8);
    expect(result.faces).toHaveLength(24);
    expect(result.faces.every((face) => face.length === 4)).toBe(true);
    expect(result.depth).toBe(1);
  });

  it("retains original panel identity across levels", () => {
    const levelTwo = getSmoothedMesh(cube, 2);
    expect(levelTwo.faces).toHaveLength(96);
    expect(levelTwo.sourceFaces.filter((source) => source === 0)).toHaveLength(
      16,
    );
  });

  it("caches meshes by ball and depth", () => {
    expect(getSmoothedMesh(cube, 3)).toBe(getSmoothedMesh(cube, 3));
  });
});
