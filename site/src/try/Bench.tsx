import { Redo2, Undo2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { layerDisplayName } from "../../../src/layout/cap-words.ts";
import type { ChangeOp, Slot } from "../../../src/layout/change.ts";
import { colourAt, hsvToHex, isDark } from "../../../src/layout/colour.ts";
import { describeKey } from "../../../src/layout/describe.ts";
import { type BoardLayout, FloatingCard } from "../../../src/web/card/FloatingCard.tsx";
import { modifierName } from "../../../src/web/card/card-words.ts";
import type { LostFunction, Placement, PlaceRequest } from "../../../src/web/editor/lost-functions.ts";
import { copyOps, copySummary, sameSlot, swapOps, swapSummary } from "../../../src/web/editor/move-ops.ts";
import { applyOps } from "../../../src/web/editor/useChange.ts";
import { applyDisplayRotation } from "../../../src/web/keyboard/geometry.ts";
import { Keyboard, type KeyboardHandle } from "../../../src/web/keyboard/Keyboard.tsx";
import { LayerTabs } from "../../../src/web/keyboard/LayerTabs.tsx";
import type { KeyTravel } from "../../../src/web/keyboard/useKeyTravel.ts";
import { layerLight, reachedLayer, reachKey } from "../../../src/web/light/layer-light.ts";
import { type DraftState, KeyPanel, type KeyPanelHandle } from "../../../src/web/panel/KeyPanel.tsx";
import { HalfSwitcher } from "../../../src/web/shell/HalfSwitcher.tsx";
import { COARSE, NARROW, useMediaQuery } from "../../../src/web/shell/useMediaQuery.ts";
import { LAYOUT_ID, type Library, TOKEN } from "./library.ts";

type Note = { kind: "applied" | "refused" | "plain"; text: string };

const NOBODY: ReadonlySet<number> = new Set();
const CLEAN: DraftState = { binding: null, dirty: false, after: null };
const STILL: BoardLayout = { shift: 0, part: null, scale: 1 };
const APPLIED = "Changed. In the app, keyloom builds this and puts it on your keyboard.";

export function Bench({ library }: { library: Library }) {
  const detail = useSyncExternalStore(library.watch, library.read, library.read);
  const { document: layout, board, geometry, revision } = detail;
  const narrow = useMediaQuery(NARROW);
  const touch = useMediaQuery(COARSE);
  const [layerId, setLayerId] = useState(layout.layers[0]?.id ?? "");
  const [selected, setSelected] = useState<number | null>(null);
  const [editing, setEditing] = useState<Slot | null>(null);
  const [draft, setDraft] = useState<DraftState>(CLEAN);
  const [blocked, setBlocked] = useState(false);
  const [placements, setPlacements] = useState<Placement[]>([]);
  const [placing, setPlacing] = useState<PlaceRequest | null>(null);
  const [travel, setTravel] = useState<(KeyTravel & { layerId: string }) | null>(null);
  const [seat, setSeat] = useState<BoardLayout>(STILL);
  const [half, setHalf] = useState<"left" | "right">("right");
  const [note, setNote] = useState<Note | null>(null);
  const stage = useRef<HTMLElement>(null);
  const keyboard = useRef<KeyboardHandle>(null);
  const panel = useRef<KeyPanelHandle>(null);
  const saving = useRef(false);

  const view = draft.after ?? layout;
  const keys = useMemo(() => applyDisplayRotation(geometry.keys, board.display), [geometry, board]);
  const layerIndex = Math.max(0, view.layers.findIndex((layer) => layer.id === layerId));
  const layer = view.layers[layerIndex];
  const descriptions = useMemo(() => keys.map((_, position) => describeKey(view, layerIndex, position, modifierName)), [view, layerIndex, keys]);
  const lights = useMemo(() => view.layers.map((_, index) => layerLight(view.layers, index, keys.length)), [view, keys]);
  const leds = useMemo(() => view.layers.map((candidate) => (candidate.lighting === undefined ? null : keys.map((_, position) => {
    const colour = colourAt(candidate, position);
    return isDark(colour) ? null : hsvToHex(colour);
  }))), [view, keys]);
  const ledColors = useMemo(() => new Map((leds[layerIndex] ?? []).flatMap((colour, position) => (colour === null ? [] : [[position, colour] as const]))), [leds, layerIndex]);
  const reach = useMemo(() => new Map((layer?.bindings ?? []).flatMap((binding, position) => {
    const at = view.layers.findIndex((candidate) => candidate.id === reachedLayer(binding, view));
    return at === -1 ? [] : [[position, lights[at] ?? null] as const];
  })), [layer, view, lights]);
  const thumbs = useMemo(() => new Set(Object.entries(board.fingers).flatMap(([position, finger]) => (finger.endsWith("thumb") ? [Number(position)] : []))), [board]);

  useEffect(() => {
    if (travel === null) return;
    const timer = window.setTimeout(() => setTravel(null), 2200);
    return () => window.clearTimeout(timer);
  }, [travel]);

  if (layer === undefined) throw new Error("the sample layout has no layer to show");

  const clear = () => {
    setDraft(CLEAN);
    setBlocked(false);
    setPlacements([]);
    setPlacing(null);
  };
  const close = (refocus: boolean) => {
    const position = editing?.position;
    clear();
    setEditing(null);
    setSeat(STILL);
    if (refocus && position !== undefined) keyboard.current?.focusKey(position);
  };
  const open = (position: number) => {
    const slot = { layerId: layer.id, position };
    if (editing !== null && sameSlot(editing, slot)) return;
    if (draft.dirty) return setBlocked(true);
    clear();
    setNote(null);
    setSelected(position);
    setEditing(slot);
  };
  const place = (position: number) => {
    if (placing === null) return;
    setPlacements((all) => [...all.filter((other) => other.function !== placing.function), { ...placing, slot: { layerId: layer.id, position } }]);
    setPlacing(null);
  };
  const press = (position: number, via: "pointer" | "keyboard") => {
    if (placing !== null) return place(position);
    if (via === "keyboard" && editing?.position === position && editing.layerId === layer.id) return panel.current?.apply();
    open(position);
  };
  const showLayer = (id: string) => {
    if (draft.dirty && placing === null) return setBlocked(true);
    setLayerId(id);
    if (placing === null) close(false);
  };
  const drop = async (from: number, to: number, copy: boolean) => {
    if (saving.current) return;
    const [a, b] = [{ layerId: layer.id, position: from }, { layerId: layer.id, position: to }];
    const ops: ChangeOp[] | null = copy ? copyOps(layout, a, b) : swapOps(layout, a, b);
    if (ops === null) return setNote({ kind: "plain", text: "Both keys already do the same thing." });
    saving.current = true;
    const outcome = await applyOps({
      token: TOKEN, layoutRef: LAYOUT_ID, revisionId: revision.id,
      onChanged: async () => undefined, onNotShown: () => undefined, onStale: () => undefined,
    }, ops, copy ? copySummary(layout, a, b) : swapSummary(layout, a, b));
    saving.current = false;
    if (!outcome.ok) return setNote({ kind: "refused", text: outcome.problems[0] ?? outcome.message });
    setTravel({ layerId: layer.id, positions: copy ? [to] : [from, to], transfer: { from, to } });
    setNote({ kind: "applied", text: APPLIED });
  };
  const step = (by: -1 | 1) => {
    close(false);
    library.step(by);
    setNote({ kind: "plain", text: by === -1 ? "Undone. Every version is kept." : "Back again." });
  };

  const here = editing !== null && editing.layerId === layer.id;
  const card = editing === null ? null : (
    <KeyPanel
      key={`${revision.id}:${editing.layerId}:${editing.position}`}
      board={board}
      handle={panel}
      token={TOKEN}
      layoutRef={LAYOUT_ID}
      layout={layout}
      revisionId={revision.id}
      layerId={editing.layerId}
      position={editing.position}
      finger={board.fingers[String(editing.position)]}
      homeRow={(board.rows.home ?? []).includes(editing.position)}
      advanced={false}
      autoFocus
      blocked={blocked}
      onDraft={(next) => {
        setDraft(next);
        setBlocked(false);
      }}
      placements={placements}
      placing={placing}
      onPlace={setPlacing}
      onUnplace={(fn: LostFunction["function"]) => setPlacements((all) => all.filter((other) => other.function !== fn))}
      onClose={() => close(true)}
      onApplied={async () => {
        setTravel({ layerId: editing.layerId, positions: [editing.position] });
        setNote({ kind: "applied", text: APPLIED });
        close(true);
      }}
      onTuned={async () => {
        clear();
        setNote({ kind: "applied", text: APPLIED });
      }}
      onStale={() => close(false)}
      onShowLayer={showLayer}
      keycap={board.display?.keycaps?.[String(editing.position)]}
      led={here ? ledColors.get(editing.position) : undefined}
      reach={here ? reach.get(editing.position) : undefined}
      touch={touch}
    />
  );
  const hint = touch ? "Tap a key to change it" : "Click a key to change it, or drag one onto another to swap them";

  return (
    <div className="bench" data-editing={editing !== null || undefined} onKeyDown={(event) => {
      if (event.key !== "Escape" || editing === null) return;
      if (placing !== null) return setPlacing(null);
      if (panel.current?.closePicker() !== true) close(true);
    }}>
      <section ref={stage} className="stage" aria-label="Try the editor" data-card={(!narrow && editing !== null) || undefined} data-placing={placing !== null || undefined}>
        <header className="bench-top">
          <div className="caption">
            <h1 className="caption-layer">{layerDisplayName(layer.name)}</h1>
            <p>{board.name}</p>
          </div>
          {narrow ? <HalfSwitcher value={half} onChange={setHalf} hands={board.hands} /> : null}
          <div className="bench-steps">
            <button type="button" className="view-control" disabled={!revision.undoable} onClick={() => step(-1)}><Undo2 size={16} aria-hidden="true" />Undo</button>
            <button type="button" className="view-control" disabled={!library.canRedo} onClick={() => step(1)}><Redo2 size={16} aria-hidden="true" />Redo</button>
          </div>
        </header>
        <Keyboard
          handle={keyboard}
          keys={keys}
          keycaps={board.display?.keycaps}
          hands={board.hands}
          descriptions={descriptions}
          fingers={board.fingers}
          layerName={layer.name}
          selected={selected}
          current={here ? editing.position : null}
          partners={NOBODY}
          comboKeys={NOBODY}
          pendingIndex={here && draft.binding !== null ? editing.position : null}
          travel={travel?.layerId === layer.id ? travel : null}
          shiftPx={!narrow && editing !== null ? seat.shift : 0}
          part={!narrow && editing !== null ? seat.part : null}
          scale={!narrow && editing !== null ? seat.scale : 1}
          ledColors={ledColors}
          onSelect={setSelected}
          onPress={press}
          half={narrow ? half : null}
          {...(narrow ? { fitMin: 0 } : {})}
          onSwipe={(direction) => setHalf(direction === "left" ? "right" : "left")}
          revisionId={revision.id}
          dragEnabled={placing === null && !draft.dirty && !narrow && !touch}
          onDropKey={(from, to, copy) => void drop(from, to, copy)}
          display={board.display}
          layerKey={layer.id}
          light={lights[layerIndex] ?? null}
          reach={reach}
          rippleFrom={reachKey(view, layer.id, thumbs)}
        />
        <div className="stage-floor">
          <p className="bench-note" role="status" data-kind={note?.kind}>{placing !== null ? "Pick the key that should do it instead." : (note?.text ?? hint)}</p>
          <LayerTabs layout={view} selectedId={layer.id} onSelect={showLayer} renamingId={null} onRenaming={() => undefined} keys={keys} lights={lights} leds={leds} />
        </div>
        {!narrow && editing !== null && card !== null ? (
          <FloatingCard light={draft.dirty ? "pending" : undefined} stage={stage} keys={keys} display={board.display} position={editing.position} exchange={undefined} placeKey={`${editing.layerId}:${editing.position}:${layer.id}`} layout={seat} onLayout={setSeat}>
            {card}
          </FloatingCard>
        ) : null}
      </section>
      {narrow && card !== null ? <div className="bench-sheet">{card}</div> : null}
    </div>
  );
}
