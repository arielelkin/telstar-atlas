import { describe, expect, it } from "vitest";
import { ballIdFromIndex, ballIndexFromId } from "../../src/data/ids";

describe("stable ball identifiers", () => {
  it("maps between one-based IDs and zero-based storage", () => {
    expect(ballIdFromIndex(0)).toBe(1);
    expect(ballIdFromIndex(1_811)).toBe(1_812);
    expect(ballIndexFromId(1)).toBe(0);
    expect(ballIndexFromId(1_812)).toBe(1_811);
  });

  it("rejects out-of-range identifiers", () => {
    expect(() => ballIdFromIndex(-1)).toThrow(RangeError);
    expect(() => ballIndexFromId(0)).toThrow(RangeError);
    expect(() => ballIndexFromId(1_813)).toThrow(RangeError);
  });
});
