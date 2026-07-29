import { describe, expect, it } from "vitest";
import { IDENTITY_QUATERNION } from "../../src/rendering/quaternion";
import {
  measureVertices,
  projectVertices,
} from "../../src/rendering/projection";

describe("projection", () => {
  const vertices = [
    [-1, 0, 0],
    [1, 0, 0],
    [0, 1, 1],
  ] as const;

  it("measures a stable center and radius", () => {
    const bounds = measureVertices(vertices);
    expect(bounds.center).toEqual([0, 0.5, 0.5]);
    expect(bounds.radius).toBeCloseTo(Math.sqrt(1.5), 10);
  });

  it("projects the center of the bounds to the viewport center", () => {
    const projected = projectVertices([[0, 0.5, 0.5]], {
      width: 800,
      height: 600,
      orientation: IDENTITY_QUATERNION,
      zoom: 1,
      projection: "orthographic",
      bounds: measureVertices(vertices),
    });
    expect(projected[0]?.x).toBe(400);
    expect(projected[0]?.y).toBe(300);
  });

  it("makes near points larger in perspective projection", () => {
    const projected = projectVertices(
      [
        [1, 0, -1],
        [1, 0, 1],
      ],
      {
        width: 500,
        height: 500,
        orientation: IDENTITY_QUATERNION,
        zoom: 1,
        projection: "perspective",
        bounds: { center: [0, 0, 0], radius: 2 },
      },
    );
    expect(projected[1]?.scale).toBeGreaterThan(projected[0]?.scale ?? Infinity);
  });
});
