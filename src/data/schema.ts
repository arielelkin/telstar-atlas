import type {
  BallRecord,
  RawBallDataset,
  RawBallRecord,
  StitchingStatus,
  Vec3,
} from "../domain/types";
import { ballIdFromIndex } from "./ids";

export class DatasetSchemaError extends Error {
  public readonly path: string;

  public constructor(path: string, message: string) {
    super(`${path}: ${message}`);
    this.name = "DatasetSchemaError";
    this.path = path;
  }
}

function assertObject(
  value: unknown,
  path: string,
): asserts value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new DatasetSchemaError(path, "expected an object");
  }
}

function assertFiniteNumber(value: unknown, path: string): asserts value is number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new DatasetSchemaError(path, "expected a finite number");
  }
}

function assertInteger(value: unknown, path: string): asserts value is number {
  if (typeof value !== "number" || !Number.isSafeInteger(value)) {
    throw new DatasetSchemaError(path, "expected an integer");
  }
}

function assertString(value: unknown, path: string): asserts value is string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new DatasetSchemaError(path, "expected a non-empty string");
  }
}

function validateRawBall(value: unknown, path: string): RawBallRecord {
  assertObject(value, path);
  assertFiniteNumber(value.vol, `${path}.vol`);
  if (value.vol <= 0) {
    throw new DatasetSchemaError(`${path}.vol`, "expected a positive volume");
  }
  assertString(value.sym, `${path}.sym`);
  assertString(value.Psign, `${path}.Psign`);
  assertInteger(value.status, `${path}.status`);
  assertInteger(value.valve, `${path}.valve`);
  if (!Array.isArray(value.vertices)) {
    throw new DatasetSchemaError(`${path}.vertices`, "expected an array");
  }
  const vertices = value.vertices.map((vertex, vertexIndex) => {
    if (!Array.isArray(vertex) || vertex.length !== 3) {
      throw new DatasetSchemaError(
        `${path}.vertices[${vertexIndex}]`,
        "expected exactly three coordinates",
      );
    }
    vertex.forEach((coordinate, coordinateIndex) =>
      assertFiniteNumber(
        coordinate,
        `${path}.vertices[${vertexIndex}][${coordinateIndex}]`,
      ),
    );
    return vertex as number[];
  });
  if (!Array.isArray(value.faces)) {
    throw new DatasetSchemaError(`${path}.faces`, "expected an array");
  }
  const faces = value.faces.map((face, faceIndex) => {
    if (!Array.isArray(face)) {
      throw new DatasetSchemaError(
        `${path}.faces[${faceIndex}]`,
        "expected an array",
      );
    }
    face.forEach((vertexIndex, index) =>
      assertInteger(vertexIndex, `${path}.faces[${faceIndex}][${index}]`),
    );
    return face as number[];
  });
  return {
    vol: value.vol,
    sym: value.sym,
    Psign: value.Psign,
    status: value.status,
    valve: value.valve,
    vertices,
    faces,
  };
}

export function parseRawBallDataset(
  value: unknown,
  expectedBallCount?: number,
): RawBallDataset {
  assertObject(value, "dataset");
  const schemaVersion = value.schemaVersion ?? 0;
  assertInteger(schemaVersion, "dataset.schemaVersion");
  if (schemaVersion !== 0 && schemaVersion !== 1) {
    throw new DatasetSchemaError(
      "dataset.schemaVersion",
      `unsupported schema version ${schemaVersion}`,
    );
  }
  if (!Array.isArray(value.balls)) {
    throw new DatasetSchemaError("dataset.balls", "expected an array");
  }
  if (
    expectedBallCount !== undefined &&
    value.balls.length !== expectedBallCount
  ) {
    throw new DatasetSchemaError(
      "dataset.balls",
      `expected ${expectedBallCount} records, received ${value.balls.length}`,
    );
  }
  return {
    schemaVersion,
    balls: value.balls.map((ball, index) =>
      validateRawBall(ball, `dataset.balls[${index}]`),
    ),
  };
}

function parseStatus(rawStatus: number, path: string): {
  readonly status: StitchingStatus;
  readonly mirroredStatus?: StitchingStatus;
} {
  if (rawStatus < 0 || rawStatus > 33) {
    throw new DatasetSchemaError(path, "expected a status from 0 to 3 or 10 to 33");
  }
  const status = rawStatus % 10;
  const mirroredStatus = Math.floor(rawStatus / 10);
  if (status > 3 || mirroredStatus > 3) {
    throw new DatasetSchemaError(path, "each status digit must be between 0 and 3");
  }
  return {
    status: status as StitchingStatus,
    ...(rawStatus >= 10
      ? { mirroredStatus: mirroredStatus as StitchingStatus }
      : {}),
  };
}

export function normalizeBallRecord(
  raw: RawBallRecord,
  zeroBasedIndex: number,
): BallRecord {
  const status = parseStatus(raw.status, `dataset.balls[${zeroBasedIndex}].status`);
  return {
    id: ballIdFromIndex(zeroBasedIndex, Number.MAX_SAFE_INTEGER),
    volume: raw.vol,
    pointGroup: raw.sym,
    pentagonSignature: raw.Psign,
    ...status,
    valveFaceIndex: raw.valve,
    vertices: raw.vertices.map(
      (vertex) => [vertex[0], vertex[1], vertex[2]] as Vec3,
    ),
    faces: raw.faces.map((face) => [...face]),
  };
}

export function normalizeBallDataset(
  raw: RawBallDataset,
): readonly BallRecord[] {
  return raw.balls.map(normalizeBallRecord);
}
