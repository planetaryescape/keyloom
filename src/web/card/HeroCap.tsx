import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { BoardDefinition, KeycapColour } from "../../boards/schema.ts";
import type { Legend } from "../../layout/legend.ts";
import { frontWords } from "../keyboard/front-words.ts";
import { CAP_INSET, LEGEND_FLOOR_PX, fitLegend, isCondensed } from "../keyboard/fit.ts";
import { KeySignal, type KeyStep } from "../keyboard/KeySignal.tsx";
import { shapePath } from "../keyboard/Cap.tsx";
import { useKeyFinish } from "../keyboard/KeySample.tsx";
import { useRoom } from "../shell/theme.ts";
import { materialStyle } from "../keyboard/materials.ts";

export type HeroSlot = "tap" | "hold" | "doubleTap" | "tapThenHold";

interface Region {
  /** What the slot prints now, or null when it is empty. */
  text: string | null;
  /** What an empty slot says, faintly ("hold…"); absent when the key can't take that slot. */
  ghost?: string;
  /** The slot's name for a screen reader ("When held"). */
  name: string;
}

interface Props {
  position?: number;
  capTone?: "light" | "dark" | null | undefined;
  deck?: boolean;
  legend: Pick<Legend, "tap" | "hold" | "double" | "tapHold">;
  /** The plain legend when the firmware spelling needs more room than the cap has. */
  compactTap?: string;
  tone: Legend["kind"];
  /** The physical cap's colour, so the Moonlander's red thumb keys look red here too. */
  keycap?: KeycapColour | undefined;
  signal?: KeyStep | undefined;
  /** The key's LED colour on this layer. */
  led?: string | undefined;
  /** For a key that reaches a layer: that layer's light, as the dot on the front print. */
  reach?: string | null | undefined;
  hold: Region | null;
  /** A front print that isn't a slot the card edits (a layer key's action, a firmware key's hold), shown as printed. */
  staticFront?: string | null;
  doubleTap: Region | null;
  tapThenHold: Region | null;
  /** The slot whose picker is open, drawn with a ring. */
  open: HeroSlot | null;
  /** A change is waiting. */
  draft: boolean;
  /** The slots the change touches: only those are lit amber (P2 review), not the whole cap. */
  changed?: ReadonlySet<HeroSlot>;
  onOpen: (slot: HeroSlot) => void;
  /** Words under the cap for a screen reader: what the key does now. */
  label: string;
  tapLabel?: string;
  size?: number;
  shape?: NonNullable<NonNullable<BoardDefinition["display"]>["keyShapes"]>[string] | undefined;
  materials?: NonNullable<BoardDefinition["display"]>["materials"] | undefined;
}

const withSpaceMark = (text: string): ReactNode[] =>
  text.split("␣").flatMap((part, i) => (i === 0 ? [part] : [<span key={i} className="spc" aria-hidden="true" />, part]));

// The card's hero (23#the-key-card): the key drawn large, in the same five layers as on the board. Its parts are its slots: the top face
// is what a tap sends, the front skirt what a hold does, the top corners a double tap and a tap-then-hold. An empty slot is a faint word
// on the cap, never a row of dashed boxes. Each part is a button that opens that slot's picker under the cap.
export function HeroCap({ position, capTone, deck, legend, compactTap, tone, keycap, led, reach, hold, staticFront = null, doubleTap, tapThenHold, open, draft, changed, signal, onOpen, label, tapLabel, size = 112, shape, materials }: Props) {
  const room = useRoom();
  const finish = useKeyFinish(position);
  const face = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const cap = face.current;
    if (!cap?.animate || !draft || typeof matchMedia !== "function" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const targets = cap.querySelectorAll<HTMLElement>(".cap-top, .hero-tap > .cap-tap:not(.hero-fit-probe)");
    const press = Array.from(targets, (surface) => surface.animate([
      { translate: "0 0" },
      { translate: "0 3px", offset: 0.28 },
      { translate: "0 -0.6px", offset: 0.73 },
      { translate: "0 0" },
    ], { duration: 164, easing: "ease-out" }));
    return () => press.forEach((movement) => movement.finish());
  }, [draft, legend.tap, legend.hold, legend.double, legend.tapHold]);
  const probe = useRef<HTMLSpanElement>(null);
  const compactProbe = useRef<HTMLSpanElement>(null);
  const [needsCaption, setNeedsCaption] = useState(false);
  const [compactFits, setCompactFits] = useState(true);
  const hasCorners = doubleTap?.text != null || tapThenHold?.text != null;
  const shaped = shape?.outline !== undefined && shape.profile !== "flat";
  const physical = shape?.profile === "flat" || shaped;
  const physicalUnit = size / Math.max(shape?.w ?? 1, shape?.h ?? 1);
  const width = physical ? (shape.w ?? 1) * physicalUnit : size;
  const height = physical ? (shape.h ?? 1) * physicalUnit : size;
  const area = physical ? shape.printArea ?? (shaped ? { x: 0.075, y: 0.38, w: 0.85, h: 0.6 } : undefined) : undefined;
  const safeWidth = width * (area?.w ?? 0.85);
  const safeHeight = height * (area?.h ?? 0.76);
  const hasFront = hold !== null || staticFront !== null;
  const minimumLine = LEGEND_FLOOR_PX * 1.1;
  const externalSlots = physical && ((shaped && hasCorners) || safeHeight < minimumLine * (hasFront ? 2 : 1) + (hasCorners ? 20 : 0));
  const externalTap = physical && safeHeight < minimumLine;
  const cornerHeight = hasCorners && !externalSlots ? 20 : 0;
  const frontHeight = hasFront && !externalSlots ? physical ? Math.min(24, (safeHeight - cornerHeight) / 2) : 24 : 0;
  const letters = [...legend.tap].length;
  const preferredSize = letters <= 1 ? 0.42 : letters <= 3 ? 0.32 : 0.22;
  // Flat controls share one print-area budget between the tap, front and filled corners.
  const faceHeight = physical ? safeHeight - frontHeight - cornerHeight : size - (hasCorners ? Math.max(size * 0.34, 32) : size * 0.04) - Math.max(size * 0.2, 26);
  const tapSize = Math.min(preferredSize, faceHeight / size / (letters > 3 ? 2.6 : 1.3));
  // The face is 0.85u wide. Match its real inset instead of fitting against the whole cap.
  const fitWidth = (physical ? safeWidth / size : 0.85) + CAP_INSET;
  const tapPixels = (text: string, max: number) => {
    const fit = fitLegend(text, fitWidth, { max, min: 0.1 }, { unit: size }, isCondensed(text));
    return Math.max(LEGEND_FLOOR_PX, Math.min(fit.size * size, faceHeight / 1.3));
  };
  const tapFit = tapPixels(legend.tap, tapSize);
  const shortTap = compactTap ?? "Tap";
  const shortFit = tapPixels(shortTap, 0.32);
  const tapFallbackFit = tapPixels("Tap", 0.32);
  // Measure the full label even when the cap shows its short form. Font loading and preview resizing can change the line count.
  useLayoutEffect(() => {
    const text = probe.current;
    const compact = compactProbe.current;
    const region = text?.parentElement;
    if (text == null || compact == null || region == null) return;
    const fits = (element: HTMLElement) => element.getBoundingClientRect().height + 1 <= region.clientHeight && element.scrollWidth <= region.clientWidth + 1;
    const check = () => { setNeedsCaption(!fits(text)); setCompactFits(fits(compact)); };
    check();
    const observer = new ResizeObserver(check);
    observer.observe(text);
    observer.observe(compact);
    observer.observe(region);
    return () => observer.disconnect();
  }, [legend.tap, compactTap, size, hasCorners, externalTap, tapFit, shortFit]);
  const visibleTap = needsCaption ? compactFits ? shortTap : "Tap" : legend.tap;
  const visibleFit = needsCaption ? compactFits ? shortFit : tapFallbackFit : tapFit;
  const print = (text: string) => withSpaceMark(text.replace(/[_+(]/g, (seam) => `${seam}\u200b`));
  const capStyle = { ...materialStyle(materials), "--u": `${physical ? physicalUnit : size}px`, width, height, ...(physical ? { "--hero-x": `${(area?.x ?? 0.075) * width}px`, "--hero-y": `${(area?.y ?? 0.12) * height}px`, "--hero-w": `${safeWidth}px`, "--hero-h": `${safeHeight}px`, "--hero-front": `${frontHeight}px`, "--hero-corners": `${cornerHeight}px` } : {}) } as CSSProperties & { "--led"?: string };
  if (led !== undefined) capStyle["--led"] = led;
  const outline = physical && shape.outline !== undefined ? shapePath(shape.outline, 0, 0, width, height, physicalUnit * 0.13) : null;
  const dish = shaped && shape.outline ? shapePath(shape.outline, 0, 0, width - physicalUnit * 0.15, height - physicalUnit * 0.24, physicalUnit * 0.1) : null;
  const region = (slot: HeroSlot, value: Region | null, className: string, children: ReactNode) =>
    value === null ? null : (
      <button
        type="button"
        className={`hero-region ${className}`}
        data-open={open === slot}
        data-changed={changed?.has(slot) === true}
        data-empty={value.text === null}
        title={slot === "tap" && tapLabel ? tapLabel : `${value.name}: ${value.text ?? "nothing yet"}`}
        aria-label={slot === "tap" && tapLabel ? tapLabel : `${value.name}: ${value.text ?? "nothing yet"}. ${value.text === null ? "Add" : "Change"}`}
        aria-expanded={open === slot}
        onClick={() => onOpen(slot)}
      >
        {children}
      </button>
    );
  return (
    <>
    <div className="hero-cap cap" data-caps-room={capTone === room ? undefined : capTone} data-surface={deck ? "deck" : position === undefined ? undefined : finish.display?.surface} data-hand={finish.hand} data-relief={finish.relief} data-tone={tone} data-keycap={keycap} data-profile={shape?.profile} data-rotary={shape?.kind === "rotary-encoder" || undefined} data-shaped={outline !== null} data-led={led !== undefined} data-draft={draft} style={{ ...capStyle, ...finish.style }}>
      <span className="sr-only">{label}</span>
      <span className="cap-bleed" aria-hidden="true" />
      <span ref={face} className="cap-body" data-corners={hasCorners} style={outline === null ? undefined : { clipPath: `path("${outline}")` }}>
        <span className="cap-top" aria-hidden="true" style={dish === null ? undefined : { clipPath: `path("${dish}")` }} />
        {signal && <KeySignal step={signal} outline={outline} />}
        {externalTap ? null : region("tap", { text: legend.tap, name: "When tapped" }, "hero-tap", <>
          <span ref={probe} className="cap-tap hero-fit-probe" aria-hidden="true" data-stretch={isCondensed(legend.tap) ? "condensed" : undefined} style={{ fontSize: tapFit }}>{print(legend.tap === "" ? "·" : legend.tap)}</span>
          <span ref={compactProbe} className="cap-tap hero-fit-probe" aria-hidden="true" data-stretch={isCondensed(shortTap) ? "condensed" : undefined} style={{ fontSize: shortFit }}>{print(shortTap)}</span>
          <span className="cap-tap" data-stretch={isCondensed(visibleTap) ? "condensed" : undefined} style={{ fontSize: visibleFit }}>{print(visibleTap === "" ? "·" : visibleTap)}</span>
        </>)}
        {externalSlots ? null : region(
          "hold",
          hold,
          "hero-front",
          <span className="cap-front">
            {hold?.text !== null && reach !== undefined ? <i className="cap-dot" data-unlit={reach === null} style={reach === null ? undefined : ({ "--dot": reach } as CSSProperties)} /> : null}
            {hold === null ? null : hold.text === null ? <span className="hero-ghost">{hold.ghost}</span> : withSpaceMark(frontWords(hold.text, "both"))}
          </span>,
        )}
        {!externalSlots && hold === null && staticFront !== null ? (
          <span className="hero-front hero-front-static">
            <span className="cap-front">
              {reach === undefined ? null : <i className="cap-dot" data-unlit={reach === null} style={reach === null ? undefined : ({ "--dot": reach } as CSSProperties)} />}
              {withSpaceMark(staticFront)}
            </span>
          </span>
        ) : null}
        {externalSlots ? null : region("tapThenHold", tapThenHold, "hero-corner hero-corner-start", <span aria-hidden="true">1×⇣</span>)}
        {externalSlots ? null : region("doubleTap", doubleTap, "hero-corner hero-corner-end", <span aria-hidden="true">2×</span>)}
      </span>
      {outline === null ? null : <svg className="cap-outline" aria-hidden="true" viewBox={`0 0 ${width} ${height}`} width={width} height={height}><path d={outline} /></svg>}
      {draft ? <span className="cap-mark cap-mark-draft" aria-hidden="true" /> : null}
    </div>
    {externalSlots ? <div className="hero-extra-slots" role="group" aria-label="Key actions">
      {externalTap ? region("tap", { text: legend.tap, name: "When tapped" }, "hero-extra-slot", `When tapped: ${legend.tap}`) : null}
      {hold === null ? null : region("hold", hold, "hero-extra-slot", `${hold.name}: ${hold.text ?? hold.ghost ?? "Nothing"}`)}
      {hold === null && staticFront !== null ? <span>{staticFront}</span> : null}
      {tapThenHold === null ? null : region("tapThenHold", tapThenHold, "hero-extra-slot", `${tapThenHold.name}: ${tapThenHold.text ?? tapThenHold.ghost ?? "Nothing"}`)}
      {doubleTap === null ? null : region("doubleTap", doubleTap, "hero-extra-slot", `${doubleTap.name}: ${doubleTap.text ?? doubleTap.ghost ?? "Nothing"}`)}
    </div> : null}
    {needsCaption && !externalTap ? open === null
      ? <p className="hero-source">When tapped: <span>{legend.tap}</span></p>
      : <details className="hero-source"><summary>Full firmware name</summary><span>{legend.tap}</span></details>
      : null}
    </>
  );
}
