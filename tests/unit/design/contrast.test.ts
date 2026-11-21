import { describe, expect, test } from "vitest";
import { TOKENS } from "@/design/tokens";

function luminance(hex: string): number {
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = rgb.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(fg: string, bg: string): number {
  const [a, b] = [luminance(fg), luminance(bg)].sort((x, y) => y - x);
  return (a! + 0.05) / (b! + 0.05);
}

describe("design token contrast (WCAG AA, 4.5:1)", () => {
  test.each([
    ["charcoal on surface", TOKENS.charcoal, TOKENS.surface],
    ["charcoal on surfaceMuted", TOKENS.charcoal, TOKENS.surfaceMuted],
    ["surface on navy900", TOKENS.surface, TOKENS.navy900],
    ["surface on navy700", TOKENS.surface, TOKENS.navy700],
    ["gold700 on surface", TOKENS.gold700, TOKENS.surface],
    ["navy900 on gold500", TOKENS.navy900, TOKENS.gold500],
  ])("%s", (_name, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });
});
