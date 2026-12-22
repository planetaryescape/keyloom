import { ArrowLeft, LoaderCircle, Upload } from "lucide-react";
import { useId, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import type { LocalFilePreviewResponse } from "../../api/keyboards.ts";
import { isOnePiece } from "../../boards/one-piece.ts";
import { ApiError } from "../api.ts";
import { PHONE, useMediaQuery } from "../shell/useMediaQuery.ts";
import { addLocalBoardFile, previewLocalBoardFile } from "./api-keyboards.ts";
import { NewBoardKeyboard, newBoardHalf } from "./NewBoardKeyboard.tsx";

const NONE: ReadonlySet<number> = new Set();

export function LocalBoardImport({ token, onBack, onAdded }: {
  token: string;
  onBack: () => void;
  onAdded: (board: { id: string; name: string }) => void;
}) {
  const fileId = useId();
  const nameId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const requestSeq = useRef(0);
  const [file, setFile] = useState<{ filename: string; content: string } | null>(null);
  const [preview, setPreview] = useState<LocalFilePreviewResponse | null>(null);
  const [name, setName] = useState("");
  const [homeRow, setHomeRow] = useState<number | null>(null);
  const [layout, setLayout] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [collision, setCollision] = useState<string | null>(null);
  const [half, setHalf] = useState<"left" | "right">("left");
  const [dragging, setDragging] = useState(false);
  const phone = useMediaQuery(PHONE);

  const loadPreview = async (nextFile: { filename: string; content: string }, opts: { name?: string; homeRow?: number; layout?: string } = {}) => {
    const seq = ++requestSeq.current;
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
      setName(opts.name ?? res.name);
      setHomeRow(opts.homeRow ?? res.guessedHomeRow);
      setLayout(res.layout);
    } catch (err) {
      if (seq !== requestSeq.current) return;
      setPreview(null);
      setProblem(err instanceof ApiError ? err.message : err instanceof Error ? err.message : "Could not read this layout file.");
    } finally {
      if (seq === requestSeq.current) setBusy(false);
    }
  };

  const readSelected = async (picked: File | undefined) => {
    if (!picked) return;
    const content = await picked.text();
    await loadPreview({ filename: picked.name, content });
  };

  const onFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    void readSelected(event.target.files?.[0]);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    void readSelected(event.dataTransfer.files[0]);
  };

  const saveBoard = async (force: boolean) => {
    if (!file || !preview) return;
    setBusy(true);
    setProblem(null);
    setCollision(null);
    try {
      const added = await addLocalBoardFile(token, {
        filename: file.filename,
        content: file.content,
        homeRow: homeRow ?? preview.guessedHomeRow,
        ...(name.trim() ? { name: name.trim() } : {}),
        ...(layout ? { layout } : {}),
        ...(force ? { force: true } : {}),
      });
      onAdded({ id: added.boardId, name: added.name });
    } catch (err) {
      if (err instanceof ApiError && err.code === "board_known") {
        setCollision(err.message);
      } else {
        setProblem(err instanceof ApiError ? err.message : err instanceof Error ? err.message : "Could not save this keyboard.");
      }
    } finally {
      setBusy(false);
    }
  };

  const drawn = preview?.board ?? null;
  const shownHalf = newBoardHalf(phone, drawn, undefined, half);
  const split = drawn !== null && !isOnePiece({ hands: drawn.hands }, drawn.keys);

  return (
    <div className="local-board-import">
      <div className="local-board-head">
        <button type="button" className="sheet-action" onClick={onBack}>
          <ArrowLeft size={14} aria-hidden="true" />
          Back to keyboard list
        </button>
      </div>

      {preview === null || drawn === null ? (
        <section className="nb-card" aria-label="Load a custom keyboard from a QMK or ZMK file">
          <header className="nb-card-head">
            <div>
              <p className="nb-eyebrow"><Upload size={13} aria-hidden="true" />Custom keyboard</p>
              <h2>Add from a QMK or ZMK layout file</h2>
            </div>
          </header>
          <p className="nb-lead">
            Drop a QMK <code>info.json</code> or <code>keyboard.json</code>, or a ZMK physical layout file (<code>.dtsi</code>, <code>.overlay</code>, or <code>.keymap</code>). keyloom reads the key coordinates and builds a clean, sculpted keyboard graphic automatically.
          </p>
          <div
            className="local-board-drop"
            data-dragging={dragging || undefined}
            onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
          >
            <input ref={fileInputRef} id={fileId} className="sr-only" type="file" accept=".json,.dtsi,.dts,.overlay,.keymap" onChange={onFileChange} />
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
                setHomeRow(row);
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
          <aside className="onboarding-panel">
            <section className="nb-panel" aria-label="Confirm custom keyboard">
              <h2>{name || preview.name}</h2>
              <p className="nb-lead">{preview.keyCount} keys · {preview.firmware.toUpperCase()} · Click any key on the preview to pick its row as the home row.</p>
              <div className="local-board-fields">
                <label htmlFor={nameId}>Keyboard name</label>
                <input id={nameId} className="nb-blank-input" value={name} onChange={(e) => { setName(e.target.value); setCollision(null); }} />
                {preview.layouts.length > 1 ? (
                  <>
                    <label>Layout variant</label>
                    <select
                      className="nb-blank-input"
                      value={layout ?? ""}
                      onChange={(e) => {
                        const nextLayout = e.target.value;
                        setLayout(nextLayout);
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
              </div>
              {problem ? <p className="sync-setup-problem" role="alert">{problem}</p> : null}
              {collision ? (
                <div className="sync-setup-problem" role="alert">
                  <p>{collision}</p>
                  <button type="button" className="sheet-action" disabled={busy} onClick={() => void saveBoard(true)}>
                    Replace existing board
                  </button>
                </div>
              ) : null}
              <div className="local-board-actions">
                <button type="button" className="sheet-action" disabled={busy} onClick={() => { setPreview(null); setFile(null); setProblem(null); setCollision(null); }}>
                  Choose another file
                </button>
                <button type="button" className="bar-apply" disabled={busy} onClick={() => void saveBoard(false)}>
                  {busy ? <LoaderCircle size={14} className="spin" aria-hidden="true" /> : null}
                  Add keyboard
                </button>
              </div>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}
