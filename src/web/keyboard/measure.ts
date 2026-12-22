// Text widths measured with the font the browser actually has, so a choice that depends on a few pixels is made on real widths
// rather than an estimate. Null where there is no canvas (server rendering, tests); callers fall back to fit.ts's estimate.
let context: CanvasRenderingContext2D | null | undefined;

const widths = new Map<string, number>();
const clearWidths = () => widths.clear();

export function measureText(text: string, font: string): number | null {
  if (context === undefined) {
    if (typeof document === "undefined") return null;
    context = document.createElement("canvas").getContext("2d");
    document.fonts?.addEventListener("loading", clearWidths);
    document.fonts?.addEventListener("loadingdone", clearWidths);
    document.fonts?.addEventListener("loadingerror", clearWidths);
  }
  if (context === null) return null;
  const key = `${font}\0${text}`;
  const ready = document.fonts?.status === "loaded";
  const cached = ready ? widths.get(key) : undefined;
  if (cached !== undefined) return cached;
  context.font = font;
  const width = context.measureText(text).width;
  if (ready) {
    if (widths.size >= 2048) widths.clear();
    widths.set(key, width);
  }
  return width;
}
