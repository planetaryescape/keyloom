import { Play, Scan } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { keyPlace } from "../../boards/key-names.ts";
import type { BoardDefinition, Geometry } from "../../boards/schema.ts";
import { describeKey } from "../../layout/describe.ts";
import type { Layout } from "../../layout/schema.ts";
import type { LayerReturn } from "../../validation/layer-return.ts";
import { moveCap } from "../chat/MoveKeys.tsx";
import { layerName } from "../chat/proposal-facts.ts";
import { demonstrate, type Demonstration } from "../keyboard/demonstration.ts";
import { useMediaQuery } from "../shell/useMediaQuery.ts";

export function LayerReturnGuide({ board, layout, geometry, layerId, route, onShow }: {
  board: BoardDefinition;
  layout: Layout;
  geometry: Geometry;
  layerId: string;
  route: LayerReturn;
  onShow: (demo: Demonstration) => void;
}) {
  const group = useRef<HTMLOListElement>(null);
  const [demo, setDemo] = useState<Demonstration | null>(null);
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  const compact = useMediaQuery("(max-width: 900px) and (max-height: 745px), (max-height: 520px)");
  const unit = compact ? 42 : 54;
  useLayoutEffect(() => {
    const caps = group.current?.querySelectorAll(".cap");
    if (demo && caps && !reduced) return demonstrate(demo.action, caps[0], caps[1], null, demo.waitMs);
  }, [demo, reduced]);
  const { hold, tap, waitMs } = route;
  const base = layerName(layout, route.baseId);
  const down = describeKey(layout, 0, hold)?.legend.tap;
  const back = describeKey(layout, 0, tap)?.legend.tap;
  const show = () => {
    const next: Demonstration = { first: hold, second: tap, action: "hold", waitMs };
    setDemo(next);
    onShow(next);
  };
  return (
    <div className="br-return">
      <p>Start with only {layerName(layout, layerId)} over {base} and all keys up.</p>
      <ol ref={group} aria-label={`Return to ${base}`}>
        <li>
          <span aria-hidden="true" data-step="1">{moveCap(layout, 0, hold, unit)}</span>
          <span><strong>Hold {down}{waitMs > 0 ? compact ? ` past ${waitMs} ms` : ` for over ${waitMs} ms` : ""}</strong>
            {keyPlace(board, hold, geometry)}<span className="br-via"> · opens {layerName(layout, route.viaId)}</span>
          </span>
        </li>
        <li>
          <span aria-hidden="true" data-step="2">{moveCap(layout, 0, tap, unit)}</span>
          <span><strong>Tap {back}, then release {down}</strong>
            {keyPlace(board, tap, geometry)}<span className="br-via"> · returns to {base}</span>
          </span>
        </li>
      </ol>
      <button type="button" className="bar-apply" onClick={show}>
        {reduced ? <Scan size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
        {reduced ? "Show both keys" : "Play on the layout"}
      </button>
    </div>
  );
}
