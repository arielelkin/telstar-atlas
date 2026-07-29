export function pointGroupOrder(pointGroup: string): number {
  const symbol = pointGroup.trim();
  const cyclic = /^C(\d+)$/.exec(symbol);
  if (cyclic) return Number(cyclic[1]);
  const cyclicWithPlane = /^C(\d+)[hv]$/.exec(symbol);
  if (cyclicWithPlane) return 2 * Number(cyclicWithPlane[1]);
  const dihedral = /^D(\d+)$/.exec(symbol);
  if (dihedral) return 2 * Number(dihedral[1]);
  const dihedralWithPlane = /^D(\d+)[hd]$/.exec(symbol);
  if (dihedralWithPlane) return 4 * Number(dihedralWithPlane[1]);
  const improper = /^S(\d+)$/.exec(symbol);
  if (improper) return Number(improper[1]);

  const exceptionalOrders: Readonly<Record<string, number>> = {
    C1: 1,
    Cs: 2,
    Ci: 2,
    T: 12,
    Td: 24,
    Th: 24,
    O: 24,
    Oh: 48,
    I: 60,
    Ih: 120,
  };
  return exceptionalOrders[symbol] ?? 0;
}

/** Infer chirality from a recognized Schoenflies point-group symbol. */
export function isChiralPointGroup(pointGroup: string): boolean | null {
  const symbol = pointGroup.trim();
  if (
    /^C\d+$/.test(symbol) ||
    /^D\d+$/.test(symbol) ||
    symbol === "T" ||
    symbol === "O" ||
    symbol === "I"
  ) {
    return true;
  }
  return pointGroupOrder(symbol) > 0 ? false : null;
}

export function describePointGroup(pointGroup: string): {
  readonly symbol: string;
  readonly order: number;
  readonly chiral: boolean | null;
} {
  return {
    symbol: pointGroup,
    order: pointGroupOrder(pointGroup),
    chiral: isChiralPointGroup(pointGroup),
  };
}
