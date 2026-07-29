import type {
  BallAtlasEntry,
  BallMetadata,
  BallRecord,
} from "../domain/types";
import { createRoundnessMetadata } from "./roundness";
import { isChiralPointGroup, pointGroupOrder } from "./symmetry";
import { deriveTopology } from "./topology";

export function deriveBallMetadata(
  ball: BallRecord,
  referenceBall: BallRecord,
): BallMetadata {
  return {
    topology: deriveTopology(ball),
    roundness: createRoundnessMetadata(ball, referenceBall),
    symmetryOrder: pointGroupOrder(ball.pointGroup),
    chiral: isChiralPointGroup(ball.pointGroup),
  };
}

export function createAtlasEntries(
  balls: readonly BallRecord[],
  referenceBall: BallRecord = balls[0] as BallRecord,
): readonly BallAtlasEntry[] {
  if (!referenceBall) {
    throw new RangeError("Cannot derive atlas entries from an empty dataset.");
  }
  return balls.map((ball) => ({
    ball,
    metadata: deriveBallMetadata(ball, referenceBall),
  }));
}
