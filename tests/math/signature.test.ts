import { describe, expect, it } from "vitest";
import {
  parsePentagonSignature,
  signaturesDescribeSameClusters,
} from "../../src/math/signature";

describe("pentagon signatures", () => {
  it("accounts for all pentagons across multiplied cluster terms", () => {
    expect(parsePentagonSignature("2*P+2*P2+P3+B3")).toEqual({
      source: "2*P+2*P2+P3+B3",
      terms: [
        { multiplicity: 2, family: "P", clusterSize: 1, label: "P" },
        { multiplicity: 2, family: "P", clusterSize: 2, label: "P2" },
        { multiplicity: 1, family: "P", clusterSize: 3, label: "P3" },
        { multiplicity: 1, family: "B", clusterSize: 3, label: "B3" },
      ],
      pentagonCount: 12,
    });
  });

  it("rejects malformed signatures", () => {
    expect(parsePentagonSignature("")).toBeNull();
    expect(parsePentagonSignature("2P+P2")).toBeNull();
    expect(parsePentagonSignature("B")).toBeNull();
    expect(parsePentagonSignature("0*P+P12")).toBeNull();
  });

  it("rejects impossible or non-canonical component labels", () => {
    expect(parsePentagonSignature("B2+10*P")).toBeNull();
    expect(parsePentagonSignature("P1+11*P")).toBeNull();
  });

  it("compares inventories independently of term order", () => {
    expect(signaturesDescribeSameClusters("P3+2*P+P4+P3", "2*P+2*P3+P4")).toBe(
      true,
    );
    expect(signaturesDescribeSameClusters("3*P4", "2*P4+B4")).toBe(false);
  });
});
