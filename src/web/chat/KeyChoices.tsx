import { ArrowLeft, ArrowLeftRight, ArrowRight, Layers, MessageSquare } from "lucide-react";
import { useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import type { BoardDefinition, Geometry } from "../../boards/schema.ts";
import type { Layout } from "../../layout/schema.ts";
import { physicalKeyName } from "../card/card-words.ts";
import { Silhouette } from "../keyboard/Silhouette.tsx";
import { moveAction, type KeyChoice, type KeyEdit, type KeyQuestion, type MovePath, type OutputChoice, type PickKey } from "./key-move.ts";
import { isCopy } from "../editor/move-ops.ts";
import { LocationRows } from "./LocationRows.tsx";
import type { Locations } from "./locate.ts";
import type { LayerChoice } from "./key-search.ts";
import { moveCap, movePlace } from "./MoveKeys.tsx";
import { keyLabel, layerName } from "./proposal-facts.ts";
import { useChoicePage } from "./useChoicePage.tsx";

function options(list: HTMLElement) {
  return Array.from(list.querySelectorAll<HTMLButtonElement>("button.local-pair")).filter((button) => !button.disabled);
}

export function focusChoice(list: HTMLElement | null, last = false) {
  if (!list) return;
  const button = options(list).at(last ? -1 : 0);
  if (!last) list.scrollTop = 0;
  (button ?? list.querySelector<HTMLButtonElement>("[data-edit-search]") ?? list).focus();
}

type Props = {
  choice: KeyQuestion | LayerChoice | Locations;
  openKey?: ((position: number, layerId: string) => void) | undefined;
  openCombo?: ((id: string, layerId: string) => void) | undefined;
  list: RefObject<HTMLDivElement | null>;
  pickKey: RefObject<PickKey | null> | undefined;
  layout: Layout;
  board: BoardDefinition;
  geometry: Geometry | undefined;
  onPreview: ((path: MovePath | null) => void) | undefined;
  onChoose: (edit: KeyEdit) => void;
  onShowLayer: (layerId: string) => void;
  onEditText: () => void;
  onAsk: (() => void) | undefined;
};

function LayerRows({ choice, layout, onShowLayer }: Pick<Props, "layout" | "onShowLayer"> & { choice: LayerChoice }) {
  const labels = choice.options.map(({ layerId }) => layerName(layout, layerId));
  return choice.options.map((option, i) => {
    const index = layout.layers.findIndex((layer) => layer.id === option.layerId);
    const label = labels[i];
    const repeated = label && labels.indexOf(label) !== labels.lastIndexOf(label);
    const edit = option.kind === "key-move" || option.kind === "remap" ? option : null;
    const Arrow = edit?.kind === "key-move" && !isCopy(edit.mode) ? ArrowLeftRight : ArrowRight;
    return (
      <button type="button" className="local-pair" key={option.layerId} data-layer={option.layerId} onClick={() => onShowLayer(option.layerId)}>
        <span className="transfer-pair" aria-hidden="true">
          {edit ? <>
            {moveCap(layout, index, edit.from, 40)}
            <Arrow size={14} />
            {edit.kind === "remap" ? moveCap(layout, index, edit.from, 40, edit.binding) : moveCap(layout, index, edit.to, 40)}
          </> : <Layers size={20} />}
        </span>
        <span className="choice-name">Show {label}{repeated && ` · Layer ${index + 1}`}
          <small>{"question" in option ? option.question : option.label}</small>
        </span>
        <ArrowRight size={15} aria-hidden="true" />
      </button>
    );
  });
}

function OutputRows({ choice, layout, onPreview, onChoose }: Pick<Props, "layout" | "onPreview" | "onChoose"> & { choice: OutputChoice }) {
  const { layerId, from } = choice;
  const index = layout.layers.findIndex((candidate) => candidate.id === layerId);
  useLayoutEffect(() => {
    if (!onPreview) return;
    onPreview({ kind: "remap", layerId, from });
    return () => onPreview(null);
  }, [from, layerId, onPreview]);
  return choice.options.map(({ code, edit }) => (
    <button type="button" key={code} className="local-pair" disabled={!edit} onClick={() => edit && onChoose(edit)}>
      <span className="transfer-pair" aria-hidden="true">
        {moveCap(layout, index, from, 40)}
        <ArrowRight size={15} />
        {moveCap(layout, index, from, 40, edit?.binding)}
      </span>
      <span>{physicalKeyName(code)}{!edit && <small>Already assigned</small>}</span>
    </button>
  ));
}

function PositionRows({ choice, placing, pickKey, layout, board, geometry, onPreview, onChoose, onAdvance }: Pick<Props, "pickKey" | "layout" | "board" | "geometry" | "onPreview" | "onChoose"> & {
  choice: KeyChoice;
  placing: boolean;
  onAdvance: (position: number, boardPress: boolean) => void;
}) {
  const [active, setActive] = useState<number | null>(null);
  const [blocked, setBlocked] = useState<number | null>(null);
  const warning = useRef<HTMLParagraphElement>(null);
  const { layerId, positions, choose } = choice;
  const possible = useMemo(() => placing ? [] : positions.filter((position) => choose(position) !== null), [placing, positions, choose]);
  const { visible, rowRef, more } = useChoicePage(positions, placing);
  const index = layout.layers.findIndex((candidate) => candidate.id === layerId);
  const layer = layout.layers[index];
  const places = useMemo(() => positions.map((position) => movePlace(board, geometry, position)), [board, geometry, positions]);

  function pick(position: number, boardPress = false) {
    const edit = choose(position);
    if (!edit) {
      if (!placing) return false;
      setBlocked(position);
      return true;
    }
    if (edit.kind === "choose-key" || edit.kind === "choose-output") onAdvance(position, boardPress);
    else onChoose(edit);
    return true;
  }

  useImperativeHandle(pickKey, () => (position) => pick(position, true));
  useLayoutEffect(() => {
    if (blocked !== null) warning.current?.focus();
  }, [blocked]);
  useLayoutEffect(() => {
    if (!onPreview) return;
    onPreview(active !== null && (placing || possible.includes(active))
      ? { kind: "remap", layerId, from: active }
      : { kind: "choose-key", layerId, positions: possible });
    return () => onPreview(null);
  }, [active, layerId, onPreview, placing, possible]);

  const rows = visible.map((position, i) => {
    const binding = layer?.bindings[position];
    if (!binding) return null;
    const enabled = placing || possible.includes(position);
    const location = places[i];
    const repeated = location && places.indexOf(location) !== places.lastIndexOf(location);
    return (
      <button type="button" key={position} ref={rowRef(i)} className="local-pair" data-position={position} disabled={!enabled}
        onFocus={() => setActive(position)} onBlur={() => setActive(null)}
        onPointerEnter={() => setActive(position)} onPointerLeave={(event) => { if (event.currentTarget !== document.activeElement) setActive(null); }}
        onClick={() => pick(position)}>
        <span aria-hidden="true">{moveCap(layout, index, position, 40)}</span>
        <span className="choice-name">{binding.kind === "none" ? "Unassigned" : moveAction(binding, layout)}<small>{location}{repeated && ` · Key ${position + 1}`}</small></span>
        {geometry && <Silhouette keys={geometry.keys} display={board.display} pointAt={position} width={100} height={46} />}
        {enabled ? <ArrowRight size={16} aria-hidden="true" /> : <small>Unavailable</small>}
      </button>
    );
  });
  return <>
    {blocked !== null && <p ref={warning} tabIndex={-1} role="status" className="chat-draft-hint">
      {keyLabel(layout, { layerId, position: blocked })} needs a manual edit. Pick a key from the list.
    </p>}
    {rows}
    {more}
  </>;
}

export function KeyChoices({ choice, openKey, openCombo, list, pickKey, layout, board, geometry, onPreview, onChoose, onShowLayer, onEditText, onAsk }: Props) {
  const [first, setFirst] = useState<{ position: number; boardPress: boolean } | "place" | null>(null);
  const previous = useRef<number | "place" | null>(null);
  const next = useMemo(() => {
    if (!first) return null;
    if (first === "place") return choice.kind === "locate" ? choice.placement : null;
    return choice.kind === "choose-key" ? choice.choose(first.position) : null;
  }, [choice, first]);
  const step = next?.kind === "choose-key" || next?.kind === "choose-output" ? next : choice;
  useLayoutEffect(() => {
    if (first && first !== "place" && first.boardPress) list.current?.focus({ preventScroll: true });
    else if (first || previous.current === "place") focusChoice(list.current);
    else if (previous.current !== null) list.current?.querySelector<HTMLButtonElement>(`[data-position="${previous.current}"]`)?.focus();
    previous.current = first === "place" ? first : first?.position ?? null;
  }, [first, list]);

  function back() {
    if (first === null) onEditText();
    else setFirst(null);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Enter" && event.repeat) {
      event.preventDefault();
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      back();
    } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      const keys = options(event.currentTarget);
      const current = keys.findIndex((button) => button === document.activeElement);
      const next = current + (event.key === "ArrowDown" ? 1 : -1);
      if (next < 0) onEditText();
      else keys[next]?.focus();
    }
  }

  return (
    <div className="key-choices" ref={list} role="group" tabIndex={-1} aria-label={step.question} onKeyDown={onKeyDown}>
      <div className="choice-heading">
        {first === "place" ? <button type="button" className="choice-text" onClick={back}>
          <ArrowLeft size={14} aria-hidden="true" /> Back
        </button> : first && <button type="button" className="choice-text" aria-label={`Back to ${movePlace(board, geometry, first.position)}`} onClick={back}>
          <ArrowLeft size={14} aria-hidden="true" /> {keyLabel(layout, { layerId: step.layerId, position: first.position })}
        </button>}
        <h3 aria-live="polite">{step.question}</h3>
      </div>
      {step.kind === "locate"
        ? <LocationRows choice={step} board={board} geometry={geometry} layout={layout} pickKey={pickKey} onPreview={onPreview} openKey={openKey} openCombo={openCombo} onEditText={onEditText} onPlace={() => setFirst("place")} />
        : step.kind === "choose-layer"
        ? <LayerRows choice={step} layout={layout} onShowLayer={onShowLayer} />
        : step.kind === "choose-output"
        ? <OutputRows choice={step} layout={layout} onPreview={onPreview} onChoose={onChoose} />
        : <PositionRows key={first ? "second" : "first"} choice={step} placing={first === "place"} pickKey={pickKey} layout={layout} board={board} geometry={geometry}
            onPreview={onPreview} onChoose={onChoose} onAdvance={(position, boardPress) => setFirst({ position, boardPress })} />}
      {onAsk && <button className="choice-text" type="button" onClick={onAsk}>
        <MessageSquare size={14} aria-hidden="true" /> Ask keyloom
      </button>}
    </div>
  );
}
