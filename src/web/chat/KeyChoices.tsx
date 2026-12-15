import { ArrowLeft, ArrowLeftRight, ArrowRight, Layers, MessageSquare } from "lucide-react";
import { useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import type { BoardDefinition, Geometry } from "../../boards/schema.ts";
import type { Layout } from "../../layout/schema.ts";
import { physicalKeyName } from "../card/card-words.ts";
import { Silhouette } from "../keyboard/Silhouette.tsx";
import { moveAction, type KeyChoice, type KeyEdit, type KeyQuestion, type MovePath, type OutputChoice, type PickKey } from "./key-move.ts";
import type { LayerChoice } from "./key-search.ts";
import { moveCap, movePlace } from "./MoveKeys.tsx";
import { keyLabel, layerName } from "./proposal-facts.ts";

function options(list: HTMLElement) {
  return Array.from(list.querySelectorAll<HTMLButtonElement>("button.local-pair")).filter((button) => !button.disabled);
}

export function focusChoice(list: HTMLElement | null, last = false) {
  if (!list) return;
  const button = options(list).at(last ? -1 : 0);
  (button ?? list).focus();
}

type Props = {
  choice: KeyQuestion | LayerChoice;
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
    const Arrow = edit?.kind === "key-move" && !edit.copy ? ArrowLeftRight : ArrowRight;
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

function PositionRows({ choice, pickKey, layout, board, geometry, onPreview, onChoose, onAdvance }: Pick<Props, "pickKey" | "layout" | "board" | "geometry" | "onPreview" | "onChoose"> & {
  choice: KeyChoice;
  onAdvance: (position: number, boardPress: boolean) => void;
}) {
  const [active, setActive] = useState<number | null>(null);
  const { layerId, positions, choose } = choice;
  const possible = useMemo(() => positions.filter((position) => choose(position) !== null), [positions, choose]);
  const index = layout.layers.findIndex((candidate) => candidate.id === layerId);
  const layer = layout.layers[index];
  const places = positions.map((position) => movePlace(board, geometry, position));

  function pick(position: number, boardPress = false) {
    const edit = choose(position);
    if (!edit) return false;
    if (edit.kind === "choose-key" || edit.kind === "choose-output") onAdvance(position, boardPress);
    else onChoose(edit);
    return true;
  }

  useImperativeHandle(pickKey, () => (position) => pick(position, true));
  useLayoutEffect(() => {
    if (!onPreview) return;
    onPreview(active !== null && possible.includes(active)
      ? { kind: "remap", layerId, from: active }
      : { kind: "choose-key", layerId, positions: possible });
    return () => onPreview(null);
  }, [active, layerId, onPreview, possible]);

  return positions.map((position, i) => {
    const binding = layer?.bindings[position];
    if (!binding) return null;
    const enabled = possible.includes(position);
    const location = places[i];
    const repeated = location && places.indexOf(location) !== places.lastIndexOf(location);
    return (
      <button type="button" key={position} className="local-pair" data-position={position} disabled={!enabled}
        onFocus={() => setActive(position)} onBlur={() => setActive(null)}
        onPointerEnter={() => setActive(position)} onPointerLeave={(event) => { if (event.currentTarget !== document.activeElement) setActive(null); }}
        onClick={() => pick(position)}>
        <span aria-hidden="true">{moveCap(layout, index, position, 40)}</span>
        <span className="choice-name">{moveAction(binding, layout)}<small>{location}{repeated && ` · Key ${position + 1}`}</small></span>
        {geometry && <Silhouette keys={geometry.keys} display={board.display} pointAt={position} width={100} height={46} />}
        {enabled ? <ArrowRight size={16} aria-hidden="true" /> : <small>Unavailable</small>}
      </button>
    );
  });
}

export function KeyChoices({ choice, list, pickKey, layout, board, geometry, onPreview, onChoose, onShowLayer, onEditText, onAsk }: Props) {
  const [first, setFirst] = useState<{ position: number; boardPress: boolean } | null>(null);
  const previous = useRef<number | null>(null);
  const next = useMemo(() => first && choice.kind === "choose-key" ? choice.choose(first.position) : null, [choice, first]);
  const step = next?.kind === "choose-key" || next?.kind === "choose-output" ? next : choice;
  useLayoutEffect(() => {
    if (first?.boardPress) list.current?.focus({ preventScroll: true });
    else if (first) focusChoice(list.current);
    else if (previous.current !== null) list.current?.querySelector<HTMLButtonElement>(`[data-position="${previous.current}"]`)?.focus();
    previous.current = first?.position ?? null;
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
        {first && <button type="button" className="choice-text" aria-label={`Back to ${movePlace(board, geometry, first.position)}`} onClick={back}>
          <ArrowLeft size={14} aria-hidden="true" /> {keyLabel(layout, { layerId: step.layerId, position: first.position })}
        </button>}
        <h3 aria-live="polite">{step.question}</h3>
      </div>
      {step.kind === "choose-layer"
        ? <LayerRows choice={step} layout={layout} onShowLayer={onShowLayer} />
        : step.kind === "choose-output"
        ? <OutputRows choice={step} layout={layout} onPreview={onPreview} onChoose={onChoose} />
        : <PositionRows key={first ? "second" : "first"} choice={step} pickKey={pickKey} layout={layout} board={board} geometry={geometry}
            onPreview={onPreview} onChoose={onChoose} onAdvance={(position, boardPress) => setFirst({ position, boardPress })} />}
      {onAsk && <button className="choice-text" type="button" onClick={onAsk}>
        <MessageSquare size={14} aria-hidden="true" /> Ask keyloom
      </button>}
    </div>
  );
}
