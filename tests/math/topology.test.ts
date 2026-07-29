import { describe, expect, it } from "vitest";
import {
  calculatePentagonDistances,
  formatPentagonComponentSignature,
} from "../../src/math/topology";
import type { PentagonComponent } from "../../src/domain/types";

describe("pentagon topology summaries", () => {
  it("measures shortest paths in the face-dual graph", () => {
    const distances = calculatePentagonDistances(
      [0, 2, 3],
      [
        [1],
        [0, 2, 3],
        [1, 3],
        [1, 2],
      ],
    );

    expect(distances.matrix).toEqual([
      [0, 2, 2],
      [2, 0, 1],
      [2, 1, 0],
    ]);
    expect(distances.distribution).toEqual({ 1: 1, 2: 2 });
    expect(distances.minimum).toBe(1);
    expect(distances.maximum).toBe(2);
  });

  it("formats component inventories without implying unique topology", () => {
    const components: PentagonComponent[] = [
      {
        pentagonIndices: [0],
        faceIndices: [4],
        size: 1,
        kind: "isolated",
        label: "P",
      },
      {
        pentagonIndices: [1, 2, 3],
        faceIndices: [5, 6, 7],
        size: 3,
        kind: "path",
        label: "P3",
      },
      {
        pentagonIndices: [4, 5, 6],
        faceIndices: [8, 9, 10],
        size: 3,
        kind: "branched",
        label: "B3",
      },
    ];

    expect(formatPentagonComponentSignature(components)).toBe("P+P3+B3");
  });
});
