import { ArrowRight, Keyboard } from "lucide-react";
import { useImperativeHandle, useLayoutEffect, useMemo, useState, type RefObject } from "react";
import type { BoardDefinition, Geometry } from "../../boards/schema.ts";
import type { Layout } from "../../layout/schema.ts";
import { Silhouette } from "../keyboard/Silhouette.tsx";
import type { MovePath, PickKey } from "./key-move.ts";
import type { Location, Locations } from "./locate.ts";
import { moveCap, movePlace } from "./MoveKeys.tsx";
import { layerName } from "./proposal-facts.ts";
import { demonstration, ShortcutDemo } from "./ShortcutDemo.tsx";
import { useChoicePage } from "./useChoicePage.tsx";

type Props = {
  choice: Locations;
  board: BoardDefinition;
  geometry: Geometry | undefined;
  layout: Layout;
  pickKey: RefObject<PickKey | null> | undefined;
  onPreview: ((path: MovePath | null) => void) | undefined;
  openKey: ((position: number, layerId: string) => void) | undefined;
  openCombo: ((id: string, layerId: string) => void) | undefined;
  onEditText: () => void;
  onPlace: () => void;
};

export function LocationRows({ choice, board, geometry, layout, pickKey, onPreview, openKey, openCombo, onEditText, onPlace }: Props) {
  const [active, setActive] = useState<Location | null>(null);
  const [play, setPlay] = useState(0);
  const { layerId, results } = choice;
  const { visible, rowRef, more } = useChoicePage(results);
  function open(hit: Location) {
    if (hit.comboId) openCombo?.(hit.comboId, hit.layerId);
    else if (hit.positions[0] !== undefined) openKey?.(hit.positions[0], hit.layerId);
  }

  const initial = results.length === 1 || results[0]?.via ? results[0] : undefined;
  const current = active && results.includes(active) ? active : initial;
  const demo = useMemo(() => {
    if (!current || results.length > 3 || !results.every((hit) => demonstration(layout, layerId, hit))) return null;
    return demonstration(layout, layerId, current);
  }, [current, results, layout, layerId, play]);
  useImperativeHandle(pickKey, () => (position) => {
    if (current && (current.via || current.layerId === layerId) && current.positions.includes(position)) {
      if (current.comboId ? !openCombo : !openKey) return false;
      open(current);
      return true;
    }
    if (!openKey || !results.some((hit) => hit.layerId === layerId && !hit.comboId && hit.positions[0] === position)) return false;
    openKey(position, layerId);
    return true;
  });
  useLayoutEffect(() => {
    if (!onPreview) return;
    const positions = current?.via ? [current.via.position, ...current.positions]
      : [...new Set((current ? [current] : results).filter((hit) => hit.layerId === layerId).flatMap((hit) => hit.positions))];
    const [from] = positions;
    if (from === undefined) return;
    const target = current?.positions[0];
    const via = current?.via;
    const instruction = via ? `${via.action} ${via.key} ${via.next} ${via.target}` : current?.comboId ? current.label : undefined;
    onPreview(positions.length === 1 ? { kind: "remap", layerId, from }
      : {
        kind: "choose-key", layerId, positions,
        ...(target !== undefined ? { reveal: target } : {}),
        ...(demo ? { demo } : {}),
        ...(instruction ? { instruction: `${instruction} for ${choice.label}` } : {}),
      });
    return () => onPreview(null);
  }, [current, demo, layerId, onPreview, results, choice.label]);

  if (!results.length) return <>
    <p className="chat-draft-hint">A macro or imported binding may still send it.</p>
    {choice.placement && <button type="button" className="local-pair" onClick={onPlace}>
      <span aria-hidden="true"><Keyboard size={20} /></span>
      <span className="choice-name">Try {choice.label} on a key<small>Review before saving</small></span>
      <ArrowRight size={16} aria-hidden="true" />
    </button>}
    <button type="button" className="choice-text" data-edit-search="" onClick={onEditText}>Edit search</button>
  </>;
  return <>
    {demo && current && <ShortcutDemo layout={layout} layerId={layerId} demo={demo} hit={current}
      label={choice.label} replay={() => setPlay((count) => count + 1)} />}
    {visible.map((hit, i) => {
      const index = layout.layers.findIndex((candidate) => candidate.id === hit.layerId);
      const layer = layerName(layout, hit.layerId);
      const place = hit.positions.map((position) => movePlace(board, geometry, position)).join(" + ");
      const [first] = hit.positions;
      const { via } = hit;
      const enabled = hit.comboId ? !!openCombo : first !== undefined && !!openKey;
      return (
        <button type="button" ref={rowRef(i)} className="local-pair" data-layer={hit.layerId} data-position={first} key={i} disabled={!enabled}
          data-highlighted={current === hit} onClick={() => open(hit)} onFocus={() => setActive(hit)}
          onPointerEnter={(event) => { if (event.pointerType !== "touch") setActive(hit); }}>
          {hit.comboId ? hit.positions.length === 2 && <span className="choice-combo" aria-hidden="true">
            {hit.positions.map((position) => <span key={position}>{moveCap(layout, index, position, 30)}</span>)}
          </span> : first !== undefined && <span aria-hidden="true">{moveCap(layout, index, first, 40)}</span>}
          <span className="choice-name">
            {via ? <span className="choice-via">{via.action} <kbd>{via.key}</kbd> {via.next} <kbd>{via.target}</kbd></span> : hit.label}
            <small>{choice.multipleLayers && `${hit.scope ?? layer} · `}{place || "Position unknown"}</small>
          </span>
          {geometry && first !== undefined && <Silhouette keys={geometry.keys} display={board.display} width={100} height={46}
            pointAt={hit.comboId ? undefined : first} marked={hit.comboId ? hit.positions : via ? [via.position] : undefined} />}
          {enabled && <ArrowRight size={16} aria-hidden="true" />}
        </button>
      );
    })}
    {more}
  </>;
}
