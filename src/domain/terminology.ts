export interface TermDefinition {
  readonly term: string;
  readonly short: string;
  readonly detail: string;
}

export const TERMINOLOGY = {
  fullerene: {
    term: "Fullerene graph",
    short:
      "A 3-connected cubic planar graph whose faces are pentagons and hexagons.",
    detail:
      "Every vertex has degree three. Euler's formula then forces exactly twelve pentagons; a C₆₀ fullerene also has twenty hexagons.",
  },
  isomorphism: {
    term: "Graph isomorphism",
    short: "Two drawings count as the same ball when their connectivity is the same.",
    detail:
      "The atlas contains the 1,812 non-isomorphic C₆₀ fullerene graphs. This is a combinatorial classification, not a classification by a particular geometric embedding.",
  },
  ipr: {
    term: "Isolated-pentagon rule (IPR)",
    short: "No two pentagonal faces share an edge.",
    detail:
      "Exactly one of the 1,812 C₆₀ fullerene graphs satisfies the IPR; its panel pattern is the standard Telstar.",
  },
  dual: {
    term: "Dual graph",
    short: "One node per panel and one edge per shared panel edge.",
    detail:
      "The dual has 32 nodes: twelve degree-five pentagon nodes and twenty degree-six hexagon nodes. Its faces are triangles.",
  },
  pointGroup: {
    term: "Point group",
    short: "The source Schoenflies point-group label for the fullerene class.",
    detail:
      "This label comes from the source dataset; the atlas does not recompute it from the rounded display coordinates. It should not be confused with a separately computed automorphism group.",
  },
  pentagonSignature: {
    term: "Pentagon-cluster signature",
    short: "A compact inventory of connected clusters of edge-adjacent pentagons.",
    detail:
      "P denotes an isolated pentagon, Pₙ a path-shaped cluster of n pentagons, and Bₙ a branched or otherwise non-path cluster of n pentagons.",
  },
  roundness: {
    term: "Relative squared-volume score",
    short: "100 × (V / Vref)², relative to ball 1.",
    detail:
      "Under the equal-panel-area premise this is the relative isoperimetric quotient q/qref. V is the source's modeled-volume estimate, not a volume recomputed from the selected display mesh.",
  },
  chirality: {
    term: "Chirality",
    short: "Whether a realization lacks mirror, inversion, and improper-rotation symmetry.",
    detail:
      "Chirality here is inferred from the Schoenflies point-group symbol, not independently computed from coordinates.",
  },
} as const satisfies Record<string, TermDefinition>;
