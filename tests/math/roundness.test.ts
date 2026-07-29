import { describe, expect, it } from "vitest";
import {
  calculateRoundness,
  createRoundnessMetadata,
  ROUNDNESS_FORMULA,
} from "../../src/math/roundness";

describe("relative squared-volume score", () => {
  it("normalizes the reference ball to 100", () => {
    expect(calculateRoundness(40, 40)).toBe(100);
    expect(calculateRoundness(20, 40)).toBe(25);
  });

  it("carries an explicit formula and reference", () => {
    const metadata = createRoundnessMetadata(
      { volume: 30 },
      { id: 1, volume: 40 },
    );
    expect(metadata.value).toBe(56.25);
    expect(metadata.formula).toBe(ROUNDNESS_FORMULA);
    expect(metadata.referenceBallId).toBe(1);
  });

  it("rejects invalid volumes", () => {
    expect(() => calculateRoundness(-1, 40)).toThrow(RangeError);
    expect(() => calculateRoundness(1, 0)).toThrow(RangeError);
  });
});
