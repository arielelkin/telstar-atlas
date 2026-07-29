import { describe, expect, it } from "vitest";
import {
  IDENTITY_QUATERNION,
  multiplyQuaternions,
  quaternionFromAxisAngle,
  rotateVector,
} from "../../src/rendering/quaternion";

describe("quaternion rotation", () => {
  it("rotates a vector around an axis", () => {
    const quarterTurn = quaternionFromAxisAngle([0, 0, 1], Math.PI / 2);
    const [x, y, z] = rotateVector([1, 0, 0], quarterTurn);
    expect(x).toBeCloseTo(0, 10);
    expect(y).toBeCloseTo(1, 10);
    expect(z).toBeCloseTo(0, 10);
  });

  it("composes normalized rotations", () => {
    const halfTurn = multiplyQuaternions(
      quaternionFromAxisAngle([0, 0, 1], Math.PI / 2),
      quaternionFromAxisAngle([0, 0, 1], Math.PI / 2),
    );
    const [x, y] = rotateVector([1, 0, 0], halfTurn);
    expect(x).toBeCloseTo(-1, 10);
    expect(y).toBeCloseTo(0, 10);
    expect(
      Math.hypot(halfTurn.x, halfTurn.y, halfTurn.z, halfTurn.w),
    ).toBeCloseTo(1, 12);
  });

  it("leaves vectors unchanged for the identity rotation", () => {
    expect(rotateVector([1, 2, 3], IDENTITY_QUATERNION)).toEqual([1, 2, 3]);
  });
});
