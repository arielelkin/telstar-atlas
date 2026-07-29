import { describe, expect, it } from "vitest";
import {
  DatasetSchemaError,
  normalizeBallDataset,
  parseRawBallDataset,
} from "../../src/data/schema";

const rawBall = {
  vol: 40,
  sym: "C1",
  Psign: "12*P",
  status: 23,
  valve: 0,
  vertices: [
    [0, 0, 0],
    [1, 0, 0],
    [0, 1, 0],
  ],
  faces: [[0, 1, 2]],
};

describe("dataset schema", () => {
  it("assigns stable one-based IDs and decodes mirrored status", () => {
    const raw = parseRawBallDataset({ schemaVersion: 1, balls: [rawBall] }, 1);
    expect(raw.schemaVersion).toBe(1);
    const balls = normalizeBallDataset(raw);
    expect(balls[0]).toMatchObject({
      id: 1,
      volume: 40,
      pointGroup: "C1",
      status: 3,
      mirroredStatus: 2,
      valveFaceIndex: 0,
    });
  });

  it("accepts the legacy source wrapper but rejects future schemas", () => {
    expect(parseRawBallDataset({ balls: [rawBall] }).schemaVersion).toBe(0);
    expect(() =>
      parseRawBallDataset({ schemaVersion: 2, balls: [rawBall] }),
    ).toThrow("unsupported schema version 2");
  });

  it("reports the precise path of malformed data", () => {
    expect(() =>
      parseRawBallDataset({
        balls: [{ ...rawBall, vertices: [[0, "bad", 0]] }],
      }),
    ).toThrowError(
      new DatasetSchemaError(
        "dataset.balls[0].vertices[0][1]",
        "expected a finite number",
      ),
    );
  });

  it("enforces an expected atlas size when requested", () => {
    expect(() => parseRawBallDataset({ balls: [rawBall] }, 1_812)).toThrow(
      "expected 1812 records",
    );
  });
});
