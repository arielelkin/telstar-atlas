import type { BallId, BallRecord } from "../domain/types";

export function ballIdFromIndex(index: number, count = 1_812): BallId {
  if (!Number.isSafeInteger(index) || index < 0 || index >= count) {
    throw new RangeError(`Ball index must be an integer from 0 to ${count - 1}.`);
  }
  return index + 1;
}

export function ballIndexFromId(id: BallId, count = 1_812): number {
  if (!Number.isSafeInteger(id) || id < 1 || id > count) {
    throw new RangeError(`Ball ID must be an integer from 1 to ${count}.`);
  }
  return id - 1;
}

export function findBallById(
  balls: readonly BallRecord[],
  id: BallId,
): BallRecord | undefined {
  const index = ballIndexFromId(id, balls.length);
  const directMatch = balls[index];
  if (directMatch?.id === id) return directMatch;
  return balls.find((ball) => ball.id === id);
}
