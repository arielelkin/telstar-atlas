export interface PentagonSignatureTerm {
  readonly multiplicity: number;
  readonly family: "P" | "B";
  readonly clusterSize: number;
  readonly label: string;
}

export interface ParsedPentagonSignature {
  readonly source: string;
  readonly terms: readonly PentagonSignatureTerm[];
  readonly pentagonCount: number;
}

const TERM_PATTERN = /^(?:(\d+)\*)?([PB])(\d+)?$/;

export function parsePentagonSignature(
  signature: string,
): ParsedPentagonSignature | null {
  const source = signature.trim();
  if (source.length === 0) return null;
  const terms: PentagonSignatureTerm[] = [];

  for (const sourceTerm of source.split("+")) {
    const match = TERM_PATTERN.exec(sourceTerm.trim());
    if (!match) return null;
    const multiplicity = match[1] === undefined ? 1 : Number(match[1]);
    const family = match[2];
    if (family !== "P" && family !== "B") return null;
    const clusterSize =
      match[3] === undefined ? (family === "P" ? 1 : NaN) : Number(match[3]);
    if (
      !Number.isSafeInteger(multiplicity) ||
      multiplicity < 1 ||
      !Number.isSafeInteger(clusterSize) ||
      clusterSize < 1 ||
      (family === "P" && match[3] === "1") ||
      (family === "B" && clusterSize < 3)
    ) {
      return null;
    }
    const label = `${family}${clusterSize === 1 && family === "P" ? "" : clusterSize}`;
    terms.push({ multiplicity, family, clusterSize, label });
  }

  return {
    source,
    terms,
    pentagonCount: terms.reduce(
      (total, term) => total + term.multiplicity * term.clusterSize,
      0,
    ),
  };
}

export function signatureInventory(
  signature: string,
): Readonly<Record<string, number>> | null {
  const parsed = parsePentagonSignature(signature);
  if (!parsed) return null;
  const inventory: Record<string, number> = {};
  for (const term of parsed.terms) {
    inventory[term.label] = (inventory[term.label] ?? 0) + term.multiplicity;
  }
  return inventory;
}

export function signaturesDescribeSameClusters(
  left: string,
  right: string,
): boolean {
  const leftInventory = signatureInventory(left);
  const rightInventory = signatureInventory(right);
  if (!leftInventory || !rightInventory) return false;
  const labels = new Set([
    ...Object.keys(leftInventory),
    ...Object.keys(rightInventory),
  ]);
  return [...labels].every(
    (label) => (leftInventory[label] ?? 0) === (rightInventory[label] ?? 0),
  );
}
