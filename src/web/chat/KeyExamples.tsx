import { ArrowLeftRight, ArrowRight, ArrowUpLeft, Plus } from "lucide-react";
import { useLayoutEffect, useMemo, useState } from "react";
import type { Layout } from "../../layout/schema.ts";
import { keyExamples, type KeyExample } from "./key-examples.ts";
import type { MovePath } from "./key-move.ts";
import type { keySearch } from "./key-search.ts";
import { moveCap } from "./MoveKeys.tsx";

interface Props {
  layout: Layout;
  layerId: string;
  search: ReturnType<typeof keySearch>;
  canLocate: boolean;
  compact: boolean;
  showMove: ((move: MovePath | null) => void) | undefined;
  onPick: (text: string) => void;
}

function ExampleKeys({ layout, index, action, unit }: { layout: Layout; index: number; action: KeyExample["action"]; unit: number }) {
  const cap = (position: number) => moveCap(layout, index, position, unit);
  if (action.kind === "find") {
    const [first, second] = action.positions;
    const Join = action.together ? Plus : ArrowRight;
    return <>{first !== undefined && cap(first)}{second !== undefined && <><Join size={14} />{cap(second)}</>}</>;
  }
  if (action.kind === "key-move") return <>{cap(action.from)}<ArrowLeftRight size={14} />{cap(action.to)}</>;
  return <>{cap(action.from)}<ArrowRight size={14} />{moveCap(layout, index, action.from, unit, action.binding)}</>;
}

export function KeyExamples({ layout, layerId, search, canLocate, compact, showMove, onPick }: Props) {
  const samples = useMemo(() => keyExamples(layout, layerId, search, canLocate), [layout, layerId, search, canLocate]);
  const [point, setPoint] = useState<KeyExample | null>(null);
  useLayoutEffect(() => {
    if (!point || !showMove || !samples.includes(point)) return;
    const { action } = point;
    showMove(action.kind === "find" ? { kind: "choose-key", layerId, positions: action.positions } : action);
    return () => showMove(null);
  }, [point, samples, showMove, layerId]);
  const index = layout.layers.findIndex((layer) => layer.id === layerId);
  return (
    <div className="chat-empty key-examples">
      <h3>What would you like to change?</h3>
      <p>Pick a key on the board to edit it. Pick two to swap or copy.</p>
      {!!samples.length && <div role="group" aria-label="Try a command">
        {samples.map((example) => (
          <button key={example.text} type="button" className="key-example" onClick={() => onPick(example.text)}
            onFocus={() => setPoint(example)} onBlur={() => setPoint(null)}
            onPointerEnter={(event) => { if (event.pointerType === "mouse") setPoint(example); }}
            onPointerLeave={() => setPoint(null)}>
            <span className="example-keys" aria-hidden="true">
              <ExampleKeys layout={layout} index={index} action={example.action} unit={compact ? 34 : 38} />
            </span>
            <span>{example.text}</span>
            <ArrowUpLeft size={15} aria-hidden="true" />
          </button>
        ))}
      </div>}
    </div>
  );
}
