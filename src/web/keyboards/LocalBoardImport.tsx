import { ArrowLeft, LoaderCircle, Upload } from "lucide-react";
import { useEffect, useId, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import type { LocalFilePreviewResponse } from "../../api/keyboards.ts";
import { isOnePiece } from "../../boards/one-piece.ts";
import { ApiError } from "../api.ts";
import { PHONE, useMediaQuery } from "../shell/useMediaQuery.ts";
import { addLocalBoardFile, previewLocalBoardFile } from "./api-keyboards.ts";
import { NewBoardKeyboard, newBoardHalf } from "./NewBoardKeyboard.tsx";

const NONE: ReadonlySet<number> = new Set();

type AddLocalInput = Omit<Parameters<typeof addLocalBoardFile>[1], "force">;

export function LocalBoardImport({ token, onBack, onAdded }: {
  token: string;
  onBack: () => void;
  onAdded: (board: { id: string; name: string }) => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const nameId = useId();
  const layoutId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const requestSeq = useRef(0);
  const [file, setFile] = useState<{ filename: string; content: string } | null>(null);
  const [preview, setPreview] = useState<LocalFilePreviewResponse | null>(null);
  const [name, setName] = useState("");
  const [homeRow, setHomeRow] = useState<number | null>(null);
  const [layout, setLayout] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [collision, setCollision] = useState<{ message: string; input: AddLocalInput } | null>(null);
  const [half, setHalf] = useState<"left" | "right">("left");
  const [dragging, setDragging] = useState(false);
  const phone = useMediaQuery(PHONE);
  const reviewing = preview !== null;
  useEffect(() => { heading.current?.focus(); }, [reviewing]);

  const loadPreview = async (nextFile: { filename: string; content: string }, opts: { name?: string; homeRow?: number; layout?: string } = {}, seq = ++requestSeq.current) => {
    setBusy(true);
    setProblem(null);
    setCollision(null);
    try {
      const res = await previewLocalBoardFile(token, {
        filename: nextFile.filename,
        content: nextFile.content,
        ...(opts.name ? { name: opts.name } : {}),
        ...(opts.homeRow ? { homeRow: opts.homeRow } : {}),
        ...(opts.layout ? { layout: opts.layout } : {}),
      });
      if (seq !== requestSeq.current) return;
      setFile(nextFile);
      setPreview(res);
      if (opts.name === undefined) setName(res.name);
      setHomeRow(opts.homeRow ?? res.guessedHomeRow);
      setLayout(res.layout);
    } catch (err) {
      if (seq !== requestSeq.current) return;
      if (nextFile !== file) setPreview(null);
      setProblem(err instanceof ApiError ? err.message : err instanceof Error ? err.message : "Could not read this layout file.");
    } finally {
      if (seq === requestSeq.current) setBusy(false);
    }
  };

  const readSelected = async (picked: File | undefined) => {
    if (!picked) return;
    const seq = ++requestSeq.current;
    setBusy(true);
    let content: string;
    try {
      content = await picked.text();
    } catch {
      if (seq !== requestSeq.current) return;
      setBusy(false);
      setProblem(`Your browser couldn't read ${picked.name}. Choose it again.`);
      return;
    }
    if (seq === requestSeq.current) await loadPreview({ filename: picked.name, content }, {}, seq);
  };

  const onFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    void readSelected(event.target.files?.[0]);
    event.target.value = "";
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    void readSelected(event.dataTransfer.files[0]);
  };

  const saveBoard = async (input: AddLocalInput, force: boolean) => {
    setSaving(true);
    setProblem(null);
    setCollision(null);
    try {
      const added = await addLocalBoardFile(token, { ...input, ...(force ? { force: true } : {}) });
      onAdded({ id: added.boardId, name: added.name });
    } catch (err) {
      if (err instanceof ApiError && err.code === "board_known") {
        setCollision({ message: `You already have a keyboard called ${input.name ?? preview?.name ?? "this"}. Replace it with this file, or give this one another name.`, input });
      } else {
        setProblem(err instanceof ApiError ? err.message : err instanceof Error ? err.message : "Could not save this keyboard.");
      }
    } finally {
      setSaving(false);
    }
  };
  const addShown = () => {
    if (!file || !preview) return;
    void saveBoard({
      filename: file.filename,
      content: file.content,
      homeRow: homeRow ?? preview.guessedHomeRow,
      ...(name.trim() ? { name: name.trim() } : {}),
      ...(layout ? { layout } : {}),
    }, false);
  };

  const drawn = preview?.board ?? null;
  const shownHalf = newBoardHalf(phone, drawn, undefined, half);
  const split = drawn !== null && !isOnePiece({ hands: drawn.hands }, drawn.keys);

  return (
    <div className="local-board-import">
      <div className="local-board-head">
        <button type="button" className="sheet-action" disabled={saving} onClick={onBack}>
          <ArrowLeft size={14} aria-hidden="true" />
          Back to keyboard list
        </button>
      </div>

      {preview === null || drawn === null ? (
        <section className="nb-card" aria-label="Load a custom keyboard from a QMK or ZMK file">
          <header className="nb-card-head">
            <div>
              <p className="nb-eyebrow"><Upload size={13} aria-hidden="true" />Custom keyboard</p>
              <h2 tabIndex={-1} ref={heading}>Add from a QMK or ZMK layout file</h2>
            </div>
          </header>
          <p className="nb-lead">
            Drop a QMK <code>info.json</code> or <code>keyboard.json</code>, or a ZMK physical layout file (<code>.dtsi</code>, <code>.overlay</code>, or <code>.keymap</code>). Keyloom shows the key positions so you can check them before adding the keyboard.
          </p>
          <div
            className="local-board-drop"
            data-dragging={dragging || undefined}
            onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
          >
            <input ref={fileInputRef} hidden aria-label="Keyboard layout file" type="file" accept=".json,.dtsi,.dts,.overlay,.keymap" onChange={onFileChange} />
            {busy ? <LoaderCircle size={18} className="spin" aria-hidden="true" /> : <Upload size={18} aria-hidden="true" />}
            <span>{busy ? "Reading key layout…" : "Drop a layout file here"}</span>
            <button type="button" className="sheet-action" disabled={busy} onClick={() => fileInputRef.current?.click()}>
              Choose a file
            </button>
            <small>QMK info.json / keyboard.json · ZMK physical layout (.dtsi, .overlay, .keymap)</small>
          </div>
          {problem ? <p className="sync-setup-problem" role="alert">{problem}</p> : null}
        </section>
      ) : (
        <div className="onboarding-workbench" data-panel="true">
          <section className="onboarding-stage" aria-label="Custom keyboard preview">
            <NewBoardKeyboard
              board={drawn}
              mode="confirm"
              homeRow={homeRow ?? preview.guessedHomeRow}
              mapped={null}
              placed={NONE}
              onPickRow={(row) => {
                if (saving || busy) return;
                if (file) void loadPreview(file, { name, homeRow: row, ...(layout ? { layout } : {}) });
              }}
              half={shownHalf}
              onSwipe={shownHalf === null ? undefined : (dir) => setHalf(dir === "left" ? "right" : "left")}
            />
            {split ? (
              <div className="onboarding-halves">
                <button type="button" className="sheet-action" aria-pressed={half === "left"} onClick={() => setHalf("left")}>Left</button>
                <button type="button" className="sheet-action" aria-pressed={half === "right"} onClick={() => setHalf("right")}>Right</button>
              </div>
            ) : null}
          </section>
          <div className="onboarding-panel">
            <section className="nb-panel" aria-label="Confirm custom keyboard">
              <h2 tabIndex={-1} ref={heading}>{name || preview.name}</h2>
              <p className="nb-lead">{preview.keyCount} keys · {preview.firmware.toUpperCase()} · Select a key to make its row the home row.</p>
              <div className="local-board-fields">
                <label htmlFor={nameId}>Keyboard name</label>
                <input id={nameId} className="nb-blank-input" value={name} disabled={saving} onChange={(e) => { setName(e.target.value); setCollision(null); }} />
                {preview.layouts.length > 1 ? (
                  <>
                    <label htmlFor={layoutId}>Layout variant</label>
                    <select
                      id={layoutId}
                      className="nb-blank-input"
                      disabled={saving || busy}
                      value={layout ?? ""}
                      onChange={(e) => {
                        const nextLayout = e.target.value;
                        if (file) void loadPreview(file, { name, layout: nextLayout });
                      }}
                    >
                      {preview.layouts.map((item) => (
                        <option key={item.name} value={item.name}>{item.name} ({item.keys} keys)</option>
                      ))}
                    </select>
                  </>
                ) : null}
                <p className="nb-note">Home row: row {homeRow ?? preview.guessedHomeRow} of {preview.rows.length}.</p>
                {drawn.flash.manualReason === null ? null : <p className="nb-note"><b>keyloom can't build this board's firmware.</b> {drawn.flash.manualReason}</p>}
              </div>
              {problem ? <p className="sync-setup-problem" role="alert">{problem}</p> : null}
              {collision ? (
                <div className="sync-setup-problem" role="alert">
                  <p>{collision.message}</p>
                  <button type="button" className="sheet-action" disabled={busy || saving} onClick={() => void saveBoard(collision.input, true)}>
                    Replace existing board
                  </button>
                </div>
              ) : null}
              <div className="local-board-actions">
                <button type="button" className="sheet-action" disabled={busy || saving} onClick={() => { setPreview(null); setFile(null); setProblem(null); setCollision(null); }}>
                  Choose another file
                </button>
                <button type="button" className="bar-apply" disabled={busy || saving} onClick={addShown}>
                  {busy || saving ? <LoaderCircle size={14} className="spin" aria-hidden="true" /> : null}
                  Add keyboard
                </button>
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
