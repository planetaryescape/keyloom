import { Laptop, LoaderCircle, Plus, Usb, X } from "lucide-react";
import { useState } from "react";
import type { BoardChoice } from "../../api/http.ts";
import { importLine } from "../import/export-steps.ts";
import type { NewKeyboard } from "./useNewKeyboard.ts";
import { RestoreKeyboard } from "./RestoreKeyboard.tsx";
import { CopyCommand } from "../shell/CopyCommand.tsx";
import { setupFoot } from "./onboarding-words.ts";
import { FlowProblem } from "./FlowProblem.tsx";
import "./keyboards.css";

export function SetupCard({ flow, live = false, boards = [], hasConfigs, onImport, onMade }: {
  flow: NewKeyboard;
  live?: boolean;
  /** The boards keyloom has, for where the layout of the one being set up comes from (R6-11). */
  boards?: readonly BoardChoice[];
  /** False on a first run: with no config to put on it, that choice is not offered (R1-25). */
  hasConfigs: boolean;
  /** Opens the import screen at this board's card, where its own export (Oryx, the MoErgo editor, a zmk-config) is dropped (R7-13). */
  onImport: (boardId: string) => void;
  onMade: (configId: string) => void;
}) {
  const { step } = flow;
  const [name, setName] = useState("");
  if (step.kind !== "setup") return null;
  const board = boards.find((b) => b.id === step.boardId);
  const devices = live ? flow.setupWaiting.filter((keyboard) => keyboard.knownBoard?.id === step.boardId) : [];
  const connected = devices.length > 0;
  const code = devices.every((device) => device.buildKey === devices[0]?.buildKey) ? devices[0]?.buildKey : undefined;
  const title = code ? `Your ${step.boardName} is running a keyloom layout` : `Set up your ${step.boardName}`;
  const firmware = board?.firmware;
  const startBlank = async () => {
    const id = name.trim() === "" ? await flow.startBlank(`${step.boardName} blank`, { free: true }) : await flow.startBlank(name);
    if (id !== null) onMade(id);
  };
  return (
    <section className="nb-card" aria-label={title}>
      <header className="nb-card-head">
        <div>
          <p className={connected ? "nb-eyebrow nb-eyebrow-ok" : "nb-eyebrow"}>{firmware === "kanata" ? <Laptop size={13} aria-hidden="true" /> : <Usb size={13} aria-hidden="true" />}{connected ? "Connected via USB" : "Set up a keyboard"}</p>
          <h2>{title}</h2>
        </div>
        <button type="button" className="sheet-close" aria-label="Not now" onClick={flow.notNow}><X size={16} aria-hidden="true" /></button>
      </header>
      <p className="nb-lead">
        {code ? "Your keyboard shares its build code over USB. The editable layout lives on the computer that built it."
          : "To edit your layout on this computer, import a copy or start a new one."}
      </p>
      {code ? (
        <div className="nb-transfer">
          <h3>Get your layout</h3>
          <p>On that computer, open <b>More → Keyboards → Export by code</b> in keyloom and enter this code.</p>
          <CopyCommand key={code} command={code} noun="build code" />
        </div>
      ) : null}
      <div className="nb-list nb-setup-list">
        <button type="button" onClick={() => onImport(step.boardId)}>
          <span className="nb-setup-body"><b>Import a layout</b><small>{code ? "Bring the downloaded JSON file here, or use your original layout file." : importLine(board)}</small></span>
        </button>
        {hasConfigs ? (
          <button type="button" onClick={flow.startPut}>
            <span className="nb-setup-body"><b>Put one of my configs on it</b><small>Map a config you already use onto this keyboard, as a new config.</small></span>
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
        <button type="button" className="sheet-action" onClick={flow.notNow}>Not now</button>
      </footer>
    </section>
  );
}
