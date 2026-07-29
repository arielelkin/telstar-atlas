import type { BallSummary } from "./contracts";
import type { AtlasFilters, SortKey } from "./state";

export interface FilterOptions {
  readonly adjacencies: readonly number[];
  readonly signatures: readonly string[];
  readonly pointGroups: readonly string[];
  readonly statuses: readonly string[];
  readonly roundnessMin: number;
  readonly roundnessMax: number;
}

function uniqueSorted<T>(
  values: readonly T[],
  comparator: (left: T, right: T) => number,
): readonly T[] {
  return [...new Set(values)].sort(comparator);
}

export function deriveFilterOptions(balls: readonly BallSummary[]): FilterOptions {
  const roundness = balls.map((ball) => ball.roundnessPercent);
  return {
    adjacencies: uniqueSorted(
      balls.map((ball) => ball.adjacentPentagonPairs),
      (left, right) => left - right,
    ),
    signatures: uniqueSorted(
      balls.map((ball) => ball.signature),
      (left, right) => left.localeCompare(right, undefined, { numeric: true }),
    ),
    pointGroups: uniqueSorted(
      balls.map((ball) => ball.pointGroup),
      (left, right) => left.localeCompare(right, undefined, { numeric: true }),
    ),
    statuses: uniqueSorted(
      balls.map((ball) => ball.stitchingStatus),
      (left, right) => left.localeCompare(right),
    ),
    roundnessMin: Math.floor(Math.min(...roundness, 0)),
    roundnessMax: Math.ceil(Math.max(...roundness, 100)),
  };
}

export function filterBalls(
  balls: readonly BallSummary[],
  filters: AtlasFilters,
): readonly BallSummary[] {
  const query = filters.query.trim().toLocaleLowerCase();
  return balls.filter((ball) => {
    const idMatches =
      query.length === 0 ||
      ball.id.toLocaleLowerCase().includes(query) ||
      String(ball.ordinal).includes(query);
    return (
      idMatches &&
      (filters.adjacency === null ||
        ball.adjacentPentagonPairs === filters.adjacency) &&
      (filters.signature === "" || ball.signature === filters.signature) &&
      (filters.pointGroup === "" || ball.pointGroup === filters.pointGroup) &&
      (filters.chirality === "all" || ball.chirality === filters.chirality) &&
      (filters.ipr === "all" ||
        (filters.ipr === "ipr" ? ball.isIpr : !ball.isIpr)) &&
      ball.roundnessPercent >= filters.roundnessMin &&
      ball.roundnessPercent <= filters.roundnessMax &&
      (filters.status === "" || ball.stitchingStatus === filters.status)
    );
  });
}

export function sortBalls(
  balls: readonly BallSummary[],
  sort: SortKey,
): readonly BallSummary[] {
  const copy = [...balls];
  const byOrdinal = (left: BallSummary, right: BallSummary): number =>
    left.ordinal - right.ordinal;
  const tie = (
    value: number,
    left: BallSummary,
    right: BallSummary,
  ): number => value || byOrdinal(left, right);

  copy.sort((left, right) => {
    switch (sort) {
      case "catalogue":
        return byOrdinal(left, right);
      case "adjacency-asc":
        return tie(
          left.adjacentPentagonPairs - right.adjacentPentagonPairs,
          left,
          right,
        );
      case "adjacency-desc":
        return tie(
          right.adjacentPentagonPairs - left.adjacentPentagonPairs,
          left,
          right,
        );
      case "roundness-desc":
        return tie(right.roundnessPercent - left.roundnessPercent, left, right);
      case "roundness-asc":
        return tie(left.roundnessPercent - right.roundnessPercent, left, right);
      case "symmetry":
        return tie(left.pointGroup.localeCompare(right.pointGroup), left, right);
      case "signature":
        return tie(left.signature.localeCompare(right.signature), left, right);
      case "status":
        return tie(
          left.stitchingStatus.localeCompare(right.stitchingStatus),
          left,
          right,
        );
    }
  });
  return copy;
}
