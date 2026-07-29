import type {
  BallId,
  BallRecord,
  RoundnessMetadata,
} from "../domain/types";

export const ROUNDNESS_FORMULA = "100 × (V / Vref)²" as const;

export function calculateRoundness(
  volume: number,
  referenceVolume: number,
): number {
  if (!Number.isFinite(volume) || volume < 0) {
    throw new RangeError("Volume must be a finite, non-negative number.");
  }
  if (!Number.isFinite(referenceVolume) || referenceVolume <= 0) {
    throw new RangeError("Reference volume must be a finite, positive number.");
  }
  return 100 * (volume / referenceVolume) ** 2;
}

export function createRoundnessMetadata(
  ball: Pick<BallRecord, "volume">,
  referenceBall: Pick<BallRecord, "id" | "volume">,
): RoundnessMetadata {
  return {
    value: calculateRoundness(ball.volume, referenceBall.volume),
    referenceBallId: referenceBall.id as BallId,
    referenceVolume: referenceBall.volume,
    formula: ROUNDNESS_FORMULA,
    description:
      "Relative squared-volume score normalized to ball 1; under the equal-panel-area premise it equals q/qref, but it is not an absolute isoperimetric quotient.",
  };
}
