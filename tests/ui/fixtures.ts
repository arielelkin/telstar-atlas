import type { BallSummary } from "../../src/ui/contracts";

export const BALLS: readonly BallSummary[] = [
  {
    id: "C60-0001",
    ordinal: 1,
    adjacentPentagonPairs: 0,
    signature: "12·P₁",
    pointGroup: "Ih",
    chirality: "achiral",
    isIpr: true,
    roundnessPercent: 100,
    stitchingStatus: "stitched",
    pentagonGraph: { edges: [] },
  },
  {
    id: "C60-0042",
    ordinal: 42,
    adjacentPentagonPairs: 3,
    signature: "3·P₂ + 6·P₁",
    pointGroup: "C2",
    chirality: "chiral",
    isIpr: false,
    roundnessPercent: 94.2,
    stitchingStatus: "in progress",
    pentagonGraph: {
      edges: [
        [0, 1],
        [2, 3],
        [4, 5],
      ],
    },
  },
  {
    id: "C60-0116",
    ordinal: 116,
    adjacentPentagonPairs: 6,
    signature: "2·P₃ + 3·P₂",
    pointGroup: "C1",
    chirality: "unknown",
    isIpr: false,
    roundnessPercent: 91,
    stitchingStatus: "to be stitched",
    pentagonGraph: {
      edges: [
        [0, 1],
        [1, 2],
        [3, 4],
        [4, 5],
        [6, 7],
        [8, 9],
      ],
    },
  },
];
