import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { gunzipSync } from "node:zlib";
import { beforeAll, describe, expect, it } from "vitest";
import { DatasetLoadError, decodeBallDataset } from "../../src/data/loader";
import { validateBalls } from "../../src/math/validate";
import type { BallDataset, BallRecord } from "../../src/domain/types";

describe("published C60 dataset", () => {
  let dataset: BallDataset;
  const progress: string[] = [];

  beforeAll(async () => {
    const compressed = await readFile(resolve(process.cwd(), "balls.json.gz"));
    dataset = await decodeBallDataset(compressed, {
      expectedBallCount: 1_812,
      onProgress: ({ phase }) => progress.push(phase),
    });
  });

  it("loads and validates every fullerene, then derives atlas metadata", () => {
    expect(dataset.balls).toHaveLength(1_812);
    expect(dataset.entries).toHaveLength(1_812);
    expect(dataset.balls[0]?.id).toBe(1);
    expect(dataset.balls.at(-1)?.id).toBe(1_812);
    expect(dataset.referenceBallId).toBe(1);
    expect(progress).toContain("decompress");
    expect(progress.at(-1)).toBe("complete");

    const validation = validateBalls(dataset.balls);
    expect(validation.issues).toEqual([]);

    const iprEntries = dataset.entries.filter(
      ({ metadata }) => metadata.topology.isolatedPentagonRule,
    );
    expect(iprEntries.map(({ ball }) => ball.id)).toEqual([1]);
    expect(
      Math.max(
        ...dataset.entries.map(
          ({ metadata }) => metadata.topology.pentagonPentagonEdgeCount,
        ),
      ),
    ).toBe(20);
    expect(dataset.entries[0]?.metadata.roundness.value).toBe(100);
    expect(dataset.entries[0]?.metadata.topology.dual.nodes).toHaveLength(32);
    expect(dataset.entries[0]?.metadata.topology.dual.edges).toHaveLength(90);
    expect(
      Object.values(
        dataset.entries[0]?.metadata.topology.pentagonPairDistances
          .distribution ?? {},
      ).reduce((total, count) => total + count, 0),
    ).toBe(66);
  });

  it("serves a versioned copy of the source catalogue", async () => {
    const served = await readFile(
      resolve(process.cwd(), "public/balls.json.gz"),
    );
    const servedDataset = await decodeBallDataset(served, {
      expectedBallCount: 1_812,
    });
    expect(dataset.schemaVersion).toBe(0);
    expect(servedDataset.schemaVersion).toBe(1);
    expect(servedDataset.balls.map(({ volume }) => volume)).toEqual(
      dataset.balls.map(({ volume }) => volume),
    );
  });

  it("matches the handedness census and source volume order", () => {
    const chiral = dataset.entries.filter(
      ({ metadata }) => metadata.chiral === true,
    ).length;
    const achiral = dataset.entries.filter(
      ({ metadata }) => metadata.chiral === false,
    ).length;
    const unknown = dataset.entries.filter(
      ({ metadata }) => metadata.chiral === null,
    ).length;

    expect({ chiral, achiral, unknown }).toEqual({
      chiral: 1_720,
      achiral: 92,
      unknown: 0,
    });
    expect(achiral + 2 * chiral).toBe(3_532);
    expect(
      dataset.balls.every(
        (ball, index) =>
          index === 0 || (dataset.balls[index - 1]?.volume ?? 0) > ball.volume,
      ),
    ).toBe(true);
  });

  it("derives a degree-correct dual and 66 pentagon distances for every ball", () => {
    for (const { metadata } of dataset.entries) {
      const { dual, pentagonPairDistances } = metadata.topology;
      expect(
        dual.nodes.every(
          (node, index) =>
            dual.adjacency[index]?.length === node.sideCount,
        ),
      ).toBe(true);
      expect(
        Object.values(pentagonPairDistances.distribution).reduce(
          (total, count) => total + count,
          0,
        ),
      ).toBe(66);
    }
  });

  it("detects winding and signature corruption", () => {
    const source = dataset.balls[0];
    const firstFace = source?.faces[0];
    expect(source).toBeDefined();
    expect(firstFace).toBeDefined();
    const corrupted: BallRecord = {
      ...(source as BallRecord),
      pentagonSignature: "11*P",
      faces: [
        [...(firstFace as readonly number[])].reverse(),
        ...(source as BallRecord).faces.slice(1),
      ],
    };
    const validation = validateBalls([corrupted]);
    expect(validation.valid).toBe(false);
    expect(validation.issues.map(({ code }) => code)).toContain(
      "INCONSISTENT_FACE_WINDING",
    );
    expect(validation.issues.map(({ code }) => code)).toContain(
      "SIGNATURE_PENTAGON_COUNT",
    );
  });

  it("reports the phase when compressed input is corrupt", async () => {
    const error = await decodeBallDataset(new Uint8Array([1, 2, 3])).catch(
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(DatasetLoadError);
    expect(error).toMatchObject({ phase: "decompress" });
  });

  it("accepts a body already decompressed by the browser", async () => {
    const compressed = await readFile(resolve(process.cwd(), "balls.json.gz"));
    const datasetFromJson = await decodeBallDataset(gunzipSync(compressed), {
      expectedBallCount: 1_812,
    });

    expect(datasetFromJson.balls).toHaveLength(1_812);
    expect(datasetFromJson.referenceBallId).toBe(1);
  });
});
