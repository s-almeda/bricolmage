/**
 * Warm orange/brown/tan palette — one color per source node.
 * Future palettes (don't implement yet):
 *   - user-edited text: light greens / turquoise
 *   - AI-generated text: blues / indigos
 */
export const SCRAP_PALETTE = [
  "#c47c35", // amber orange
  "#8b5c3a", // deep sienna
  "#d4915a", // light terracotta
  "#7a5230", // walnut brown
  "#c9a85c", // golden tan
  "#a85c2d", // burnt clay
  "#6b3f2a", // dark mahogany
  "#d4b483", // wheat / sand
];

export function pickNodeColor(): string {
  return SCRAP_PALETTE[Math.floor(Math.random() * SCRAP_PALETTE.length)];
}
