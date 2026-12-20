import { createContext, useContext, useMemo, type ComponentProps, type ReactNode } from "react";
import type { BoardDefinition, GeometryKey } from "../../boards/schema.ts";
import type { Layer } from "../../layout/schema.ts";
import { colourAt, hsvToHex, isDark } from "../../layout/colour.ts";
import { useRoom } from "../shell/theme.ts";
import { Cap } from "./Cap.tsx";
import type { Tones } from "./colourway.ts";
import { fittedFrontMode } from "./front-words.ts";
import { keyProfiles, materialStyle } from "./materials.ts";
import { Silhouette } from "./Silhouette.tsx";

type BoardFinish = {
  board: BoardDefinition;
  keys: readonly GeometryKey[];
  layerId?: string | undefined;
  lights: ReadonlyMap<number, string> | undefined;
  tone: Tones["caps"];
};

const Samples = createContext<(BoardFinish & { profiles: ReturnType<typeof keyProfiles> }) | null>(null);

export function KeySamples({ board, keys, layerId, lights, tone, children }: BoardFinish & { children: ReactNode }) {
  const room = useRoom();
  const profiles = useMemo(() => keyProfiles(keys, board.display), [board.display, keys]);
  const value = useMemo(() => ({ board, keys, layerId, lights, profiles, tone: tone === room ? null : tone }), [board, keys, layerId, lights, profiles, tone, room]);
  return <Samples.Provider value={value}>{children}</Samples.Provider>;
}

export function KeyLocation({ position }: { position: number }) {
  const samples = useContext(Samples);
  return samples && <Silhouette keys={samples.keys} width={116} height={52} pointAt={position} />;
}

export function MarkedKeys({ positions }: { positions: readonly number[] }) {
  const samples = useContext(Samples);
  return samples && <Silhouette keys={samples.keys} width={88} height={40} marked={positions} />;
}

export function useKeyFinish(position: number | undefined, layer?: Layer) {
  const samples = useContext(Samples);
  const display = samples?.board.display;
  const profile = position === undefined ? undefined : samples?.profiles?.[position];
  const hand: "left" | "right" | undefined = samples && position !== undefined ? (samples.board.hands.left.includes(position) ? "left" : "right") : undefined;
  let light = position === undefined ? undefined : samples?.lights?.get(position);
  if (layer && position !== undefined && samples?.layerId && layer.id !== samples.layerId) {
    const colour = colourAt(layer, position);
    light = samples.board.lighting && !isDark(colour) ? hsvToHex(colour) : undefined;
  }
  return {
    display,
    relief: profile ? true as const : undefined,
    room: samples?.tone ?? undefined,
    hand,
    light,
    style: {
      ...profile,
      "--column": position === undefined ? 0 : samples?.keys[position]?.x,
    },
  };
}

export function KeySample({ position, unit, tone, legend, led, layer }: Pick<ComponentProps<typeof Cap>, "unit" | "tone" | "legend"> & { position: number | undefined; layer?: Layer | undefined; led?: string | null }) {
  const { display, room, hand, style, light, relief } = useKeyFinish(position, layer);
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
      "data-relief": relief,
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
