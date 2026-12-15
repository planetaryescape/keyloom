import { createContext, useContext, useMemo, type ComponentProps, type ReactNode } from "react";
import type { BoardDefinition, GeometryKey } from "../../boards/schema.ts";
import { useRoom } from "../shell/theme.ts";
import { Cap } from "./Cap.tsx";
import type { Tones } from "./colourway.ts";
import { materialStyle } from "./materials.ts";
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

export function KeySample({ position, unit, tone, legend }: Pick<ComponentProps<typeof Cap>, "unit" | "tone" | "legend"> & { position: number | undefined }) {
  const set = useContext(Samples);
  const display = set?.board.display;
  const surface = display?.surface ?? "slab";
  const profile = display?.keyShapes?.[String(position)];
  const style = {
    ...materialStyle(display?.materials),
    width: unit, height: unit,
    "--slope": position === undefined ? 0 : set?.slopes?.[position],
    "--column": position === undefined ? 0 : set?.keys[position]?.x,
  };
  return <Cap
    as="span" width={1} unit={unit} legend={legend} tone={tone} style={style}
    sample={{
      "data-caps-room": set?.tone ?? undefined,
      "data-surface": surface,
      "data-profile": profile?.profile,
      "data-rotary": profile?.kind === "rotary-encoder" || undefined,
      "data-hand": !set || position === undefined ? undefined : set.board.hands.left.includes(position) ? "left" : "right",
    }}
    surface={surface === "deck" ? "deck" : "sculpted"}
    shape={profile?.outline && { outline: profile.outline, w: unit, h: unit }}
    printArea={profile?.printArea}
    led={position === undefined ? undefined : set?.lights?.get(position)}
    keycap={display?.keycaps?.[String(position)]}
  />;
}
