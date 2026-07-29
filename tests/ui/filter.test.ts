import { describe, expect, it } from "vitest";
import { deriveFilterOptions, filterBalls, sortBalls } from "../../src/ui/filter";
import { DEFAULT_FILTERS } from "../../src/ui/state";
import { BALLS } from "./fixtures";

describe("atlas filtering", () => {
  it("searches stable IDs and catalogue ordinals", () => {
    expect(
      filterBalls(BALLS, { ...DEFAULT_FILTERS, query: "0042" }).map(
        (ball) => ball.id,
      ),
    ).toEqual(["C60-0042"]);
    expect(
      filterBalls(BALLS, { ...DEFAULT_FILTERS, query: "116" }).map(
        (ball) => ball.id,
      ),
    ).toEqual(["C60-0116"]);
  });

  it("combines mathematical and workshop filters", () => {
    const matches = filterBalls(BALLS, {
      ...DEFAULT_FILTERS,
      adjacency: 3,
      chirality: "chiral",
      ipr: "non-ipr",
      roundnessMin: 94,
      roundnessMax: 95,
      status: "in progress",
    });
    expect(matches.map((ball) => ball.id)).toEqual(["C60-0042"]);
  });

  it("derives stable, de-duplicated option lists", () => {
    expect(deriveFilterOptions(BALLS)).toMatchObject({
      adjacencies: [0, 3, 6],
      pointGroups: ["C1", "C2", "Ih"],
      statuses: ["in progress", "stitched", "to be stitched"],
      roundnessMin: 0,
      roundnessMax: 100,
    });
  });
});

describe("atlas sorting", () => {
  it("sorts roundness numerically with catalogue order as a tie-breaker", () => {
    expect(
      sortBalls(BALLS, "roundness-asc").map((ball) => ball.ordinal),
    ).toEqual([116, 42, 1]);
  });

  it("sorts adjacent-pentagon pairs in both directions", () => {
    expect(sortBalls(BALLS, "adjacency-asc").map((ball) => ball.ordinal)).toEqual([
      1, 42, 116,
    ]);
    expect(
      sortBalls(BALLS, "adjacency-desc").map((ball) => ball.ordinal),
    ).toEqual([116, 42, 1]);
  });
});
