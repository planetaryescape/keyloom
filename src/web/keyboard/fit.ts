// Legends are never truncated and never drawn below the floor (18#legends): a long legend is
// shortened where it is made (layout/legend.ts), and one that still doesn't fit wraps at the
// floor instead of shrinking past it. Browsers can't
// measure text before layout in a way tests can see, so this estimates width from per-glyph
// advances. Real widths are checked in the browser (see docs of the viewer's tests).
//
// All sizes are in key units (1u = one 1x1 keycap edge), so they hold at any zoom.

// Space a cap takes away from its box: the gap to its neighbours plus padding on both sides.
export const CAP_INSET = 0.22;

export const TAP_SIZE = { max: 0.28, min: 0.15 };
export const HOLD_SIZE = { max: 0.17, min: 0.15 };

/**
 * A tap legend's size steps down with its length, so a board of single letters stays calm and a word doesn't shout (D-270): one glyph
 * 0.28u, two 0.23u, three 0.2u, a word 0.18u. The 11 px floor still wins on a small cap.
 */
export function tapRange(text: string): { max: number; min: number } {
  const n = [...text].length;
  return { max: n <= 1 ? 0.28 : n === 2 ? 0.23 : n === 3 ? 0.2 : 0.18, min: TAP_SIZE.min };
}

/** Legends of four or more characters, and every front print, are set in the font's condensed width (font-stretch 75%). */
export const isCondensed = (text: string): boolean => [...text].length >= 4;

// Measured in Instrument Sans at 75% width, 2026-10-16: words run 0.65 to 0.72 of this file's regular-width estimate ("command" 0.72,
// "Navigate" 0.67). 0.74 keeps a margin.
export const CONDENSED_EM = 0.74;

/** The smallest legend, in px, on a laptop. Phones may go to 10. */
export const LEGEND_FLOOR_PX = 11;

// Advance widths in em for a bold system sans, rounded up so the estimate errs wide.
const NARROW = new Set("iljI.,;:!'|`");
const WIDE = new Set("MWmw");
const SYMBOL = /[←-⇿⌀-⏿⌘⌥⌃⇧⌦⌫]/u;

function glyphEm(char: string): number {
  if (NARROW.has(char)) return 0.34;
  if (WIDE.has(char)) return 0.95;
  if (SYMBOL.test(char)) return 1;
  if (char >= "A" && char <= "Z") return 0.74;
  if (char >= "0" && char <= "9") return 0.64;
  return 0.6;
}

/** Estimated width of a legend in em. */
export function textEm(text: string): number {
  let total = 0;
  for (const char of text) total += glyphEm(char);
  return total;
}

// A name such as layer_td or C_PLAY_PAUSE can break after its underscores, plusses and brackets, so what has
// to fit on one line is its longest piece. The cap breaks it there (keyboard/Cap.tsx), never mid-word.
const SEAM = /(?<=[_+(])/;

/** Estimated width in em of the longest piece of a legend that can wrap at its own seams. */
export function widestPieceEm(text: string): number {
  return Math.max(0, ...text.split(SEAM).map(textEm));
}

export type LegendFit = {
  /** Font size in key units. */
  size: number;
  /** False when even the smallest size would overflow, so the text wraps instead of clipping. */
  fits: boolean;
};

// Symbols such as ⌫ and ⌥ are drawn small in most fonts, so a legend made only of them is
// drawn larger than text of the same nominal size.
const SYMBOL_BOOST = 1.25;
const symbolsOnly = (text: string): boolean => text !== "" && [...text].every((char) => SYMBOL.test(char));

/**
 * `px` turns the floor into key units for the unit size the board is drawn at, so no legend
 * lands below LEGEND_FLOOR_PX. Without it only the range's own minimum applies.
 */
export function fitLegend(text: string, keyWidth: number, range: { max: number; min: number }, px?: { unit: number; floor?: number }, condensed = false): LegendFit {
  const floor = px === undefined ? 0 : (px.floor ?? LEGEND_FLOOR_PX) / px.unit;
  const min = Math.max(range.min, floor);
  const available = keyWidth - CAP_INSET;
  const em = widestPieceEm(text) * (condensed ? CONDENSED_EM : 1);
  const max = Math.max(min, symbolsOnly(text) ? range.max * SYMBOL_BOOST : range.max);
  if (em === 0) return { size: max, fits: true };
  const wanted = available / em;
  if (wanted >= max) return { size: max, fits: true };
  if (wanted >= min) return { size: wanted, fits: true };
  return { size: min, fits: false };
}

/**
 * Whether every tap fits its cap on one line at the drawn size, never under the floor. A board whose overrides carry a short form uses it
 * on every key when one tap doesn't fit (Keyboard.tsx): a mix of words and letters reads as two kinds of key (PR #307 review).
 */
export function tapsFit(taps: readonly { text: string; width: number }[], px: { unit: number; floor: number }): boolean {
  return taps.every(({ text, width }) => fitLegend(text, width, tapRange(text), px, isCondensed(text)).fits);
}

/**
 * Where a cap's print sits, in key units, measured on the cap's body (keyboard.css): the top face's insets and the front line's
 * distance from the bottom and its height. A sculpted cap prints its hold on the skirt; a laptop deck prints it on the face.
 */
export const PRINT_FACE = {
  sculpted: { top: 0.04, bottom: 0.2, frontBottom: 0.012, frontHeight: 0.185 },
  deck: { top: 0.02, bottom: 0.045, frontBottom: 0.06, frontHeight: 0.185 },
} as const;
export type PrintSurface = keyof typeof PRINT_FACE;

/** A legend's line box, in key units from the top of the print box. */
export type LineBox = { top: number; bottom: number };

export type PrintPlan = {
  tapLift?: number;
  /** What the top face prints: the tap, its short form, or the tap alone when the front had to go. */
  tap: string;
  fit: LegendFit;
  /** Whether the front line (the hold, or a tap dance's double tap) is printed. */
  front: boolean;
  tapBox: LineBox;
  frontBox: LineBox | null;
};

/**
 * The tap's line box, centred on the top face, and the front's, centred on its band (keyboard.css: `.cap-face` is a centred grid). The
 * band is never shorter than the front's own line, as in keyboard.css, so a front that would be clipped sits higher and the plan sees it.
 */
export function printBoxes(tapSize: number, frontSize: number | null, height: number, surface: PrintSurface = "sculpted"): { tapBox: LineBox; frontBox: LineBox | null } {
  const face = PRINT_FACE[surface];
  const middle = (face.top + height - face.bottom) / 2;
  const tapBox = { top: middle - tapSize / 2, bottom: middle + tapSize / 2 };
  if (frontSize === null) return { tapBox, frontBox: null };
  const band = height - face.frontBottom - Math.max(face.frontHeight, frontSize) / 2;
  return { tapBox, frontBox: { top: band - frontSize / 2, bottom: band + frontSize / 2 } };
}

/** A legend's width in px at a size, measured in the loaded font; null where there is no canvas, so the estimate is used. */
export type MeasureLegend = (text: string, sizePx: number, condensed: boolean) => number | null;

/**
 * What a cap prints so its tap and front never overprint (R1-01, D-676): the tap on one line above the front, stepping its size down to
 * the floor if that clears the front, else the tap's short form above the front, else the tap alone. The full name stays in the cap's
 * tooltip and accessible name (D-603). `box` is the print box in key units: the cap's own, or a steeply turned cap's upright box.
 * `frontSize` is the front line's size, or null for a cap with none. `measure` gives real widths in the browser, since the estimate errs
 * wide and would shorten words that fit.
 */
export function planPrint(
  legend: { tap: string; short?: string | undefined },
  frontSize: number | null,
  box: { w: number; h: number },
  px: { unit: number; floor?: number },
  surface: PrintSurface = "sculpted",
  measure?: MeasureLegend,
): PrintPlan {
  const floor = (px.floor ?? LEGEND_FLOOR_PX) / px.unit;
  const free = box.w - CAP_INSET;
  const width = (text: string, size: number): number => {
    const condensed = isCondensed(text);
    const measured = measure?.(text, size * px.unit, condensed);
    return measured === null || measured === undefined ? textEm(text) * (condensed ? CONDENSED_EM : 1) * size : measured / px.unit;
  };
  // The largest size up to the legend's own, never under the floor, at which the whole legend sits on one line: a plain legend can wrap
  // at its spaces, so all of it must fit, not only its widest piece.
  const oneLine = (text: string): LegendFit => {
    const range = tapRange(text);
    const min = Math.max(range.min, floor);
    const max = Math.max(min, fitLegend(text, Number.POSITIVE_INFINITY, range).size);
    const atMax = width(text, max);
    if (atMax <= free + 1e-9) return { size: max, fits: true };
    const size = (max * free) / atMax;
    return size >= min - 1e-9 ? { size: Math.max(size, min), fits: width(text, Math.max(size, min)) <= free + 1e-6 } : { size: min, fits: false };
  };
  const plan = (tap: string, fit: LegendFit, front: boolean): PrintPlan => ({ tap, fit, front, ...printBoxes(fit.size, front ? frontSize : null, box.h, surface) });
  // A tap that fits but reaches into the front steps down, as far as the floor, until it clears.
  const stacked = (tap: string): PrintPlan | null => {
    const fit = oneLine(tap);
    if (!fit.fits) return null;
    const first = plan(tap, fit, true);
    if (first.frontBox === null) return first;
    const min = Math.max(tapRange(tap).min, floor);
    if (surface === "deck") {
      const gap = 1 / px.unit;
      const room = first.frontBox.top - PRINT_FACE.deck.top - 2 * gap;
      if (room < min - 1e-9) return null;
      const size = Math.min(fit.size, room);
      const result = size === fit.size ? first : plan(tap, { size, fits: true }, true);
      const lift = result.tapBox.bottom + gap - first.frontBox.top;
      if (lift <= 0) return result;
      result.tapLift = lift;
      result.tapBox = { top: result.tapBox.top - lift, bottom: result.tapBox.bottom - lift };
      return result;
    }
    if (first.tapBox.bottom <= first.frontBox.top + 1e-9) return first;
    const clear = 2 * (first.frontBox.top - (first.tapBox.top + first.tapBox.bottom) / 2);
    return clear >= min - 1e-9 ? plan(tap, { size: Math.max(min, Math.min(fit.size, clear)), fits: true }, true) : null;
  };
  const full = oneLine(legend.tap);
  const short = legend.short === undefined || legend.short === legend.tap ? null : legend.short;
  if (frontSize !== null && legend.tap !== "") {
    const kept = stacked(legend.tap) ?? (short === null ? null : stacked(short));
    if (kept !== null) return kept;
  }
  if (full.fits || short === null) return plan(legend.tap, full, false);
  const alone = oneLine(short);
  return alone.fits ? plan(short, alone, false) : plan(legend.tap, full, false);
}
