import type {
  BallRecord,
  TopologyMetadata,
  ValidationIssue,
  ValidationResult,
} from "../domain/types";
import { parsePentagonSignature, signaturesDescribeSameClusters } from "./signature";
import { pointGroupOrder } from "./symmetry";
import { buildEdges, deriveTopology } from "./topology";

export interface BallValidationOptions {
  readonly requireC60Fullerene?: boolean;
  readonly compareDerivedSignature?: boolean;
  readonly topology?: TopologyMetadata;
}

function issue(
  ball: BallRecord,
  code: string,
  message: string,
  context: Partial<
    Pick<ValidationIssue, "faceIndex" | "vertexIndex" | "severity">
  > = {},
): ValidationIssue {
  return {
    code,
    severity: context.severity ?? "error",
    message,
    ballId: ball.id,
    ...(context.faceIndex === undefined
      ? {}
      : { faceIndex: context.faceIndex }),
    ...(context.vertexIndex === undefined
      ? {}
      : { vertexIndex: context.vertexIndex }),
  };
}

function validateCoordinates(
  ball: BallRecord,
  issues: ValidationIssue[],
): void {
  ball.vertices.forEach((vertex, vertexIndex) => {
    if (
      vertex.length !== 3 ||
      !vertex.every((coordinate) => Number.isFinite(coordinate))
    ) {
      issues.push(
        issue(
          ball,
          "INVALID_VERTEX",
          `Vertex ${vertexIndex} must contain three finite coordinates.`,
          { vertexIndex },
        ),
      );
    }
  });
}

function validateFaces(ball: BallRecord, issues: ValidationIssue[]): boolean {
  let indicesAreValid = true;
  ball.faces.forEach((face, faceIndex) => {
    if (face.length !== 5 && face.length !== 6) {
      issues.push(
        issue(
          ball,
          "INVALID_FACE_SIZE",
          `Face ${faceIndex} has ${face.length} sides; expected 5 or 6.`,
          { faceIndex },
        ),
      );
    }
    const seen = new Set<number>();
    face.forEach((vertexIndex) => {
      if (
        !Number.isSafeInteger(vertexIndex) ||
        vertexIndex < 0 ||
        vertexIndex >= ball.vertices.length
      ) {
        indicesAreValid = false;
        issues.push(
          issue(
            ball,
            "FACE_INDEX_OUT_OF_RANGE",
            `Face ${faceIndex} refers to invalid vertex ${vertexIndex}.`,
            { faceIndex },
          ),
        );
      }
      if (seen.has(vertexIndex)) {
        issues.push(
          issue(
            ball,
            "REPEATED_FACE_VERTEX",
            `Face ${faceIndex} repeats vertex ${vertexIndex}.`,
            { faceIndex, vertexIndex },
          ),
        );
      }
      seen.add(vertexIndex);
    });
  });
  return indicesAreValid;
}

function validateWinding(
  ball: BallRecord,
  issues: ValidationIssue[],
): void {
  const directions = new Map<string, { sign: number; faceIndex: number }[]>();
  ball.faces.forEach((face, faceIndex) => {
    for (let index = 0; index < face.length; index += 1) {
      const a = face[index];
      const b = face[(index + 1) % face.length];
      if (a === undefined || b === undefined) continue;
      const key = a < b ? `${a}:${b}` : `${b}:${a}`;
      const entries = directions.get(key) ?? [];
      entries.push({ sign: a < b ? 1 : -1, faceIndex });
      directions.set(key, entries);
    }
  });
  for (const [key, entries] of directions) {
    if (
      entries.length === 2 &&
      entries[0]?.sign === entries[1]?.sign
    ) {
      issues.push(
        issue(
          ball,
          "INCONSISTENT_FACE_WINDING",
          `Faces ${entries[0]?.faceIndex} and ${entries[1]?.faceIndex} traverse shared edge ${key} in the same direction.`,
        ),
      );
    }
  }
}

function validateConnectedness(
  ball: BallRecord,
  adjacency: readonly (readonly number[])[],
  issues: ValidationIssue[],
): void {
  if (ball.vertices.length === 0) return;
  const visited = new Set<number>([0]);
  const queue = [0];
  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const vertex = queue[cursor];
    if (vertex === undefined) continue;
    for (const neighbor of adjacency[vertex] ?? []) {
      if (visited.has(neighbor)) continue;
      visited.add(neighbor);
      queue.push(neighbor);
    }
  }
  if (visited.size !== ball.vertices.length) {
    issues.push(
      issue(
        ball,
        "DISCONNECTED_GRAPH",
        `Only ${visited.size} of ${ball.vertices.length} vertices belong to the connected component containing vertex 0.`,
      ),
    );
  }
}

export function validateBall(
  ball: BallRecord,
  options: BallValidationOptions = {},
): ValidationResult {
  const requireC60 = options.requireC60Fullerene ?? true;
  const issues: ValidationIssue[] = [];

  validateCoordinates(ball, issues);
  const indicesAreValid = validateFaces(ball, issues);
  if (!Number.isFinite(ball.volume) || ball.volume <= 0) {
    issues.push(
      issue(ball, "INVALID_VOLUME", "Volume must be a finite positive number."),
    );
  }
  if (pointGroupOrder(ball.pointGroup) === 0) {
    issues.push(
      issue(
        ball,
        "UNKNOWN_POINT_GROUP",
        `Point-group symbol “${ball.pointGroup}” is not recognized.`,
      ),
    );
  }
  if (
    !Number.isSafeInteger(ball.valveFaceIndex) ||
    ball.valveFaceIndex < 0 ||
    ball.valveFaceIndex >= ball.faces.length
  ) {
    issues.push(
      issue(
        ball,
        "INVALID_VALVE_FACE",
        `Valve face index ${ball.valveFaceIndex} is out of range.`,
      ),
    );
  }

  const parsedSignature = parsePentagonSignature(ball.pentagonSignature);
  if (!parsedSignature) {
    issues.push(
      issue(
        ball,
        "INVALID_PENTAGON_SIGNATURE",
        `Pentagon signature “${ball.pentagonSignature}” cannot be parsed.`,
      ),
    );
  } else if (parsedSignature.pentagonCount !== 12) {
    issues.push(
      issue(
        ball,
        "SIGNATURE_PENTAGON_COUNT",
        `Pentagon signature accounts for ${parsedSignature.pentagonCount} pentagons; expected 12.`,
      ),
    );
  }

  if (!indicesAreValid) {
    return { valid: false, issues };
  }

  const topology = options.topology ?? deriveTopology(ball);
  const expectedCounts = [
    ["VERTEX_COUNT", "vertices", topology.vertexCount, 60],
    ["EDGE_COUNT", "edges", topology.edgeCount, 90],
    ["FACE_COUNT", "faces", topology.faceCount, 32],
    ["PENTAGON_COUNT", "pentagons", topology.pentagonCount, 12],
    ["HEXAGON_COUNT", "hexagons", topology.hexagonCount, 20],
  ] as const;
  if (requireC60) {
    for (const [code, noun, actual, expected] of expectedCounts) {
      if (actual !== expected) {
        issues.push(
          issue(
            ball,
            code,
            `Ball has ${actual} ${noun}; a C₆₀ fullerene must have ${expected}.`,
          ),
        );
      }
    }
  }
  if (topology.eulerCharacteristic !== 2) {
    issues.push(
      issue(
        ball,
        "EULER_CHARACTERISTIC",
        `V − E + F is ${topology.eulerCharacteristic}; expected 2.`,
      ),
    );
  }
  topology.vertexAdjacency.forEach((neighbors, vertexIndex) => {
    if (neighbors.length !== 3) {
      issues.push(
        issue(
          ball,
          "NON_CUBIC_VERTEX",
          `Vertex ${vertexIndex} has degree ${neighbors.length}; expected 3.`,
          { vertexIndex },
        ),
      );
    }
  });
  for (const edge of buildEdges(ball.faces)) {
    if (edge.faceIndices.length !== 2) {
      issues.push(
        issue(
          ball,
          "NON_MANIFOLD_EDGE",
          `Edge ${edge.vertices[0]}–${edge.vertices[1]} belongs to ${edge.faceIndices.length} faces; expected exactly 2.`,
        ),
      );
    }
  }
  validateWinding(ball, issues);
  validateConnectedness(ball, topology.vertexAdjacency, issues);

  if (
    (options.compareDerivedSignature ?? true) &&
    parsedSignature &&
    !signaturesDescribeSameClusters(
      ball.pentagonSignature,
      topology.derivedPentagonSignature,
    )
  ) {
    issues.push(
      issue(
        ball,
        "SIGNATURE_TOPOLOGY_MISMATCH",
        `Stored signature “${ball.pentagonSignature}” does not match the derived cluster inventory “${topology.derivedPentagonSignature}”.`,
      ),
    );
  }

  return {
    valid: issues.every((entry) => entry.severity !== "error"),
    issues,
  };
}

export function validateBalls(
  balls: readonly BallRecord[],
  options: BallValidationOptions = {},
): ValidationResult {
  const issues = balls.flatMap((ball) => validateBall(ball, options).issues);
  return {
    valid: issues.every((entry) => entry.severity !== "error"),
    issues,
  };
}
