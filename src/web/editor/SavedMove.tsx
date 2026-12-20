import { ArrowLeftRight, ArrowRight } from "lucide-react";
import { useLayoutEffect } from "react";
import { layerDisplayName } from "../../layout/cap-words.ts";
import type { Slot } from "../../layout/change.ts";
import { colourAt, hsvToHex, isDark } from "../../layout/colour.ts";
import { describeKey } from "../../layout/describe.ts";
import { bindingLegend } from "../../layout/legend.ts";
import type { Layout } from "../../layout/schema.ts";
import { keyPressTitle, modifierName } from "../card/card-words.ts";
import { comboAction } from "../combos/combo-ops.ts";
import { KeySample } from "../keyboard/KeySample.tsx";
import { sameBinding } from "./draft.ts";
import { bindingAt } from "./move-ops.ts";
import type { SavedKeys } from "./saved-slots.ts";

interface Props {
  layout: Layout;
  open: (slot: Slot) => void;
  point: (slot: Slot | null) => void;
}

export function SavedKey({ layout, slot, open, point, showLayer }: Props & { slot: Slot; showLayer?: boolean }) {
  const index = layout.layers.findIndex((l) => l.id === slot.layerId);
  const layer = layout.layers[index];
  const face = layer && describeKey(layout, index, slot.position, modifierName);
  const binding = layer?.bindings[slot.position];
  useLayoutEffect(() => () => point(null), [point]);
  if (!layer || !binding || !face) return null;
  const name = layerDisplayName(layer.name);
  const label = `Open ${keyPressTitle(binding, layout)} on ${name}`;
  const colour = colourAt(layer, slot.position);
  return (
    <button
      type="button"
      className="saved-key"
      aria-label={label}
      title={label}
      onClick={() => open(slot)}
      onFocus={() => point(slot)}
      onBlur={() => point(null)}
      onPointerEnter={(e) => { if (e.pointerType === "mouse") point(slot); }}
      onPointerLeave={() => point(null)}
    >
      <KeySample position={slot.position} unit={36} tone={face.kind} legend={face.legend} led={isDark(colour) ? null : hsvToHex(colour)} />
      {showLayer ? <span className="saved-key-layer">{name}</span> : null}
    </button>
  );
}

export function SavedMove({ keys, openCombo, ...props }: Props & { keys: SavedKeys; openCombo?: (id: string) => void }) {
  if (keys.op === "combo") {
    const combo = props.layout.combos.find((item) => item.id === keys.combo.id);
    const action = comboAction(props.layout, combo ?? keys.combo);
    if (!combo) return <span className="saved-move saved-combo" title={action}>Combo removed</span>;
    return openCombo ? (
      <button type="button" className="saved-move saved-combo" aria-label={`Open combo ${action}`} title={action}
        onClick={() => openCombo(combo.id)}><span>{action}</span></button>
    ) : <span className="saved-move saved-combo">{action}</span>;
  }
  if (keys.op === "swapBindings" || keys.op === "swapTaps") {
    const across = keys.a.layerId !== keys.b.layerId;
    return (
      <span className="saved-move" role="group" aria-label={keys.op === "swapTaps" ? "Swapped taps" : "Swapped keys"}>
        <SavedKey {...props} slot={keys.b} showLayer={across} />
        <ArrowLeftRight size={16} aria-hidden="true" />
        <SavedKey {...props} slot={keys.a} showLayer={across} />
      </span>
    );
  }
  const after = bindingAt(props.layout, keys.at);
  if (!after || sameBinding(keys.before, after)) return null;
  return (
    <span className="saved-move" role="group" aria-label={`Changed from ${keyPressTitle(keys.before, props.layout)}`}>
      <span className="saved-was">
        <KeySample position={keys.at.position} unit={36} tone={keys.before.kind} legend={bindingLegend(keys.before, props.layout)} led={null} />
      </span>
      <ArrowRight size={16} aria-hidden="true" />
      <SavedKey {...props} slot={keys.at} />
    </span>
  );
}
