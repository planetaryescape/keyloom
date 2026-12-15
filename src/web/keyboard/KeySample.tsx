import { createContext, useContext, useMemo, type ComponentProps, type ReactNode } from "react";
import type { BoardDefinition, GeometryKey } from "../../boards/schema.ts";
import { useRoom } from "../shell/theme.ts";
import { Cap } from "./Cap.tsx";
import type { Tones } from "./colourway.ts";
import { fittedFrontMode } from "./front-words.ts";
import { materialStyle } from "./materials.ts";
import { Silhouette } from "./Silhouette.tsx";
import { wellSlopes } from "./well-slope.ts";

type BoardFinish = {
  board: BoardDefinition;
  keys: readonly GeometryKey[];
  lights: ReadonlyMap<number, string> | undefined;
  tone: Tones["caps"];
};

const Samples = createContext<(BoardFinish & { slopes: number[] | null }) | null>(null);

export function KeySamples({ board, keys, lights, tone, children }: BoardFinish & { children: ReactNode }) {
  const room = useRoom();
  const slopes = useMemo(() => board.display?.surface === "wells" ? wellSlopes(keys) : null, [board.display?.surface, keys]);
  const value = useMemo(() => ({ board, keys, lights, slopes, tone: tone === room ? null : tone }), [board, keys, lights, slopes, tone, room]);
  return <Samples.Provider value={value}>{children}</Samples.Provider>;
}

export function KeyLocation({ position }: { position: number }) {
  const samples = useContext(Samples);
  return samples && <Silhouette keys={samples.keys} width={116} height={52} pointAt={position} />;
}

export function useKeyFinish(position: number | undefined) {
  const samples = useContext(Samples);
  const display = samples?.board.display;
  const hand: "left" | "right" | undefined = samples && position !== undefined ? (samples.board.hands.left.includes(position) ? "left" : "right") : undefined;
  return {
    display,
    room: samples?.tone ?? undefined,
    hand,
    light: position === undefined ? undefined : samples?.lights?.get(position),
    style: {
      "--slope": position === undefined ? 0 : samples?.slopes?.[position],
      "--column": position === undefined ? 0 : samples?.keys[position]?.x,
    },
  };
}

export function KeySample({ position, unit, tone, legend, led }: Pick<ComponentProps<typeof Cap>, "unit" | "tone" | "legend"> & { position: number | undefined; led?: string | null }) {
  const { display, room, hand, style, light } = useKeyFinish(position);
  const surface = display?.surface ?? "slab";
  const profile = display?.keyShapes?.[String(position)];
  return <Cap
    as="span" width={1} unit={unit} legend={legend} tone={tone}
    frontMode={legend.hold ? fittedFrontMode(unit, 0) : "both"}
    style={{ ...materialStyle(display?.materials), ...style, width: unit, height: unit }}
    sample={{
      "data-caps-room": room,
      "data-surface": surface,
      "data-profile": profile?.profile,
      "data-rotary": profile?.kind === "rotary-encoder" || undefined,
      "data-hand": hand,
    }}
    surface={surface === "deck" ? "deck" : "sculpted"}
    shape={profile?.outline && { outline: profile.outline, w: unit, h: unit }}
    printArea={profile?.printArea}
    led={led === undefined ? light : led ?? undefined}
    keycap={display?.keycaps?.[String(position)]}
  />;
}
