import { Laptop, LoaderCircle, Plus, Usb } from "lucide-react";
import { useState } from "react";
import type { BoardChoice } from "../../api/http.ts";
import { importLine } from "../import/export-steps.ts";
import type { NewKeyboard } from "./useNewKeyboard.ts";
import { RestoreKeyboard } from "./RestoreKeyboard.tsx";
import { SetupPreview } from "./SetupPreview.tsx";
import { ReadCorne } from "./ReadCorne.tsx";
import { CopyCommand } from "../shell/CopyCommand.tsx";
import { setupFoot } from "./onboarding-words.ts";
import { FlowProblem } from "./FlowProblem.tsx";
import "./keyboards.css";

function focusTitle(title: HTMLHeadingElement | null) {
  if (title && document.activeElement === document.body) title.focus({ preventScroll: true });
}

type SetupProps = {
  flow: NewKeyboard;
  live?: boolean;
  welcome?: boolean;
  /** The boards keyloom has, for where the layout of the one being set up comes from (R6-11). */
  boards?: readonly BoardChoice[];
  /** False on a first run: with no config to put on it, that choice is not offered (R1-25). */
  hasConfigs: boolean;
  /** Opens the import screen at this board's card, where its own export (Oryx, the MoErgo editor, a zmk-config) is dropped (R7-13). */
  onImport: (boardId: string) => void;
  onMade: (configId: string) => void;
};

export function SetupCard({ flow, live = false, welcome = false, boards = [], hasConfigs, onImport, onMade }: SetupProps) {
  const { step } = flow;
  if (step.kind !== "setup") return null;
  const board = boards.find((b) => b.id === step.boardId);
  const devices = live ? flow.setupWaiting.filter((keyboard) => keyboard.knownBoard?.id === step.boardId) : [];
  const connected = devices.length > 0;
  const code = devices.every((device) => device.buildKey === devices[0]?.buildKey) ? devices[0]?.buildKey : undefined;
  const corne = step.boardId === "keebart/corne-choc-pro-bt";
  const left = devices.filter(k => k.device.serial?.startsWith("keyloom/" + code + "-L"));
  const readCode = step.reading ?? (corne && left.length === 1 ? code : undefined);
  const title = step.boardName;
  const Heading = welcome ? "h1" : "h2";
  const preview = welcome ? board : undefined;
  const firmware = board?.firmware;
  return (
    <section className="nb-card nb-setup" aria-label={title}>
      <header className="nb-card-head">
        <div>
          <p role="status" className={connected && !step.reading ? "nb-eyebrow nb-eyebrow-ok" : "nb-eyebrow"}>{firmware === "kanata" ? <Laptop size={13} aria-hidden="true" /> : <Usb size={13} aria-hidden="true" />}{step.reading ? "Read from keyboard" : connected ? "Connected via USB" : "Set up a keyboard"}</p>
          <Heading tabIndex={-1} ref={focusTitle}>{title}</Heading>
        </div>
      </header>
      {readCode ? <ReadCorne key={readCode} flow={flow} code={readCode} board={preview} onMade={onMade} /> : preview ? <SetupPreview board={preview} /> : null}
      {step.reading ? null : <SetupOptions flow={flow} board={board} connected={connected} code={code} canRead={!!readCode} hasConfigs={hasConfigs} onImport={onImport} onMade={onMade} />}
    </section>
  );
}

function SetupOptions({ flow, board, connected, code, canRead, hasConfigs, onImport, onMade }: SetupProps & {
  board: BoardChoice | undefined; connected: boolean; code: string | undefined; canRead: boolean;
}) {
  const [name, setName] = useState("");
  const { step } = flow;
  if (step.kind !== "setup") return null;
  const firmware = board?.firmware;
  const corne = step.boardId === "keebart/corne-choc-pro-bt";
  const startBlank = async () => {
    const id = name.trim() === "" ? await flow.startBlank(`${step.boardName} blank`, { free: true }) : await flow.startBlank(name);
    if (id !== null) onMade(id);
  };
  return (
    <>
      {canRead ? null : <p className="nb-lead">
        {corne && code ? "Connect the left half by USB to read the keys on both halves." : code ? "Your keyboard shares its build code over USB. The editable layout lives on the computer that built it."
          : "To edit your layout on this computer, import a copy or start a new one."}
      </p>}
      {code ? (
        <details className="nb-transfer" open={!corne}>
          <summary>Get an exact copy from another computer</summary>
          <p>On the computer that built the layout, open <b>More → Keyboards → Export by code</b> in keyloom and enter this code.</p>
          <CopyCommand key={code} command={code} noun="build code" />
        </details>
      ) : null}
      <div className="nb-list nb-setup-list">
        <button type="button" onClick={() => onImport(step.boardId)}>
          <span className="nb-setup-body"><b>Import a layout</b><small>{code ? "Use a saved keyloom export or your original layout file." : importLine(board)}</small></span>
        </button>
        {hasConfigs ? (
          <button type="button" onClick={flow.startPut}>
            <span className="nb-setup-body"><b>Copy from another keyboard</b><small>Make a new layout from a config in your library.</small></span>
          </button>
        ) : null}
      </div>
      <details className="nb-blank">
        <summary className="nb-blank-label">Start a new layout</summary>
        <div className="nb-blank-row">
          <input id="nb-blank-name" className="nb-blank-input" aria-label="New layout name" value={name} placeholder={`${step.boardName} blank`} autoComplete="off" spellCheck={false} onChange={(e) => setName(e.target.value)} />
          <button type="button" className="sheet-action" disabled={flow.busy || flow.stuck} onClick={() => void startBlank()}>
            {flow.busy ? <LoaderCircle size={14} className="spin" aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
            Start blank
          </button>
        </div>
      </details>
      {flow.removed === null ? null : (
        <RestoreKeyboard token={flow.token} restore={() => flow.restoreKeyboard(step.boardId)} boardName={step.boardName} doing="start this config" onRestored={startBlank} />
      )}
      <FlowProblem flow={flow} />
      <footer className="nb-foot">
        <span className="nb-note">{setupFoot(firmware, connected)}</span>
        <button type="button" className="sheet-action" disabled={flow.busy} onClick={flow.notNow}>Not now</button>
      </footer>
    </>
  );
}
