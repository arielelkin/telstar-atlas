import type { RenderPalette } from "./types";

export const DEFAULT_PALETTE: RenderPalette = Object.freeze({
  background: "#f5f1e8",
  pentagon: "#171717",
  hexagon: "#fffdf8",
  seam: "#5f5b54",
  pentagonEdge: "#e24a33",
  valve: "#e24a33",
  vertex: "#202020",
  dualPentagon: "#d9472d",
  dualHexagon: "#356d8c",
});

export function resolvePalette(
  palette: Partial<RenderPalette> | undefined,
): RenderPalette {
  return { ...DEFAULT_PALETTE, ...palette };
}
