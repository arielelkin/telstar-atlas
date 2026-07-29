import { describe, expect, it } from "vitest";
import {
  isChiralPointGroup,
  pointGroupOrder,
} from "../../src/math/symmetry";

describe("Schoenflies point groups", () => {
  it.each([
    ["C1", 1],
    ["C2v", 4],
    ["D5", 10],
    ["D6h", 24],
    ["S4", 4],
    ["Ih", 120],
  ])("calculates the order of %s", (symbol, expected) => {
    expect(pointGroupOrder(symbol)).toBe(expected);
  });

  it("infers chirality from the point-group family", () => {
    expect(isChiralPointGroup("C1")).toBe(true);
    expect(isChiralPointGroup("C2")).toBe(true);
    expect(isChiralPointGroup("D5")).toBe(true);
    expect(isChiralPointGroup("Cs")).toBe(false);
    expect(isChiralPointGroup("C2v")).toBe(false);
    expect(isChiralPointGroup("Ih")).toBe(false);
    expect(isChiralPointGroup("not-a-group")).toBeNull();
  });
});
