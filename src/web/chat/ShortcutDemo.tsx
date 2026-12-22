import { ArrowRight, Plus, RotateCcw } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { bindingLegend } from "../../layout/legend.ts";
import type { Layout } from "../../layout/schema.ts";
import { demonstrate, type Demonstration } from "../keyboard/demonstration.ts";
import { KeySample } from "../keyboard/KeySample.tsx";
import type { Location } from "./locate.ts";
import { moveCap } from "./MoveKeys.tsx";

export function demonstration(layout: Layout, layerId: string, hit: Location | undefined): Demonstration | null {
  if (!hit) return null;
  const [key, partner] = hit.positions;
  if (key === undefined) return null;
  const { via } = hit;
  if (via && (via.gesture === "press" || via.gesture === "tap")) {
    return { first: via.position, second: key, action: via.action === "Hold" ? "hold" : via.action === "Toggle" ? "toggle" : "tap" };
  }
  if (!hit.comboId || hit.layerId !== layerId || partner === undefined || hit.positions.length !== 2) return null;
  const output = layout.combos.find((combo) => combo.id === hit.comboId)?.output;
  return output?.kind === "key" ? { first: key, second: partner, action: "together" } : null;
}

export function ShortcutDemo({ layout, layerId, demo, hit, label, replay }: {
  layout: Layout; layerId: string; demo: Demonstration; hit: Location; label: string; replay: () => void;
}) {
  const group = useRef<HTMLDivElement>(null);
  const base = layout.layers.findIndex((layer) => layer.id === layerId);
  const result = layout.layers.findIndex((layer) => layer.id === hit.layerId);
  const combo = hit.comboId ? layout.combos.find((c) => c.id === hit.comboId) : undefined;
  const legend = combo && bindingLegend(combo.output, layout);
  const Join = demo.action === "hold" || demo.action === "together" ? Plus : ArrowRight;
  useLayoutEffect(() => {
    const keys = group.current?.querySelectorAll(".cap");
    if (keys) return demonstrate(demo.action, keys[0], keys[1], keys[2]);
  }, [demo]);
  return (
    <div className="shortcut-demo" ref={group}>
      <div className="shortcut-keys" aria-hidden="true">
        {moveCap(layout, base, demo.first, 62)}
        <Join size={15} />
        {moveCap(layout, base, demo.second, 62)}
        <ArrowRight size={16} />
        {legend ? <KeySample position={undefined} unit={62} tone={legend.kind} legend={legend} led={null} />
          : moveCap(layout, result, demo.second, 62)}
        {hit.via ? <>
          <small>{hit.via.action}</small>
          <small className="shortcut-second">{hit.via.gesture === "tap" ? "Tap" : "Press"}</small>
        </> : <small className="shortcut-together">Press together</small>}
        <small className="shortcut-output">{label}</small>
      </div>
      <button type="button" className="icon-button" title="Replay shortcut" aria-label="Replay shortcut" onClick={replay}>
        <RotateCcw size={15} aria-hidden="true" />
      </button>
    </div>
  );
}
