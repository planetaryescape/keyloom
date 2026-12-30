import { useEffect, useRef, useState } from "react";
import type { KeyboardReadProgress } from "../../api/keyboards.ts";
import type { Layout } from "../../layout/schema.ts";
import { readKeyboard } from "./api-keyboards.ts";
import { IMPORTED_UNREADABLE, uploadLayout } from "../import/api-import.ts";
import { ApiError } from "../api.ts";
import type { NewKeyboard } from "./useNewKeyboard.ts";

type State = "idle" | "waiting" | "manual" | "failed" | "saving" | "saved" | "preview";

function ReadProgress({ progress, manual }: { progress: KeyboardReadProgress | null; manual: boolean }) {
  const label = progress?.state === "checking" ? "Checking the layout…" : progress ? "Reading the layout…" : "Waiting for the Corne’s USB drive…";
  const percent = progress?.state === "reading" ? progress.percent : undefined;
  return <>
    {manual && !progress ? <>
      <h3>Press reset twice on the left half</h3>
      <p>Quickly press the button on the underside twice. Keep the USB cable connected.</p>
    </> : null}
    <div className="nb-read-status"><span>{label}</span><b>{percent === undefined ? null : percent + "%"}</b></div>
    <div className="progress" role="progressbar" aria-label={label} aria-valuenow={percent}>
      <span style={percent === undefined ? undefined : { width: percent + "%", animation: "none" }} />
    </div>
  </>;
}

export function ReadCorne({ flow, code, onMade }: { flow: NewKeyboard; code: string; onMade: (id: string) => void }) {
  const [state, setState] = useState<State>("idle");
  const [layout, setLayout] = useState<Layout | null>(null);
  const [progress, setProgress] = useState<KeyboardReadProgress | null>(null);
  const [problem, setProblem] = useState("");
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  async function read(restart: boolean) {
    if (state === "waiting" || state === "manual") return;
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    flow.readFromKeyboard(code);
    setState("waiting");
    setProgress(null);
    setProblem("");
    const deadline = setTimeout(() => {
      if (controller.signal.aborted) return;
      controller.abort();
      setProblem("Keyloom could not finish reading the Corne in 90 seconds. Check the USB cable and try again.");
      setState("failed");
    }, 90000);
    const start = Date.now();
    try {
      while (!controller.signal.aborted) {
        const result = await readKeyboard(flow.token, { code, restart }, controller.signal, setProgress);
        if (controller.signal.aborted) return;
        restart = false;
        if (result.state === "ready") {
          setLayout(result.layout);
          setState("preview");
          return;
        }
        if (result.state === "manual" || Date.now() - start > 6500) setState("manual");
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      setProblem(err instanceof Error ? err.message : "Keyloom lost the connection to the Corne.");
      setState("failed");
    } finally {
      clearTimeout(deadline);
    }
  }

  async function save() {
    if (!layout || state !== "preview") return;
    setState("saving");
    setProblem("");
    const doc = { kind: "keyloom-layout", schema_version: 1, board_id: layout.boardId, layout_name: "Recovered Corne", layout };
    try {
      const saved = await uploadLayout(flow.token, layout.boardId, new File([JSON.stringify(doc)], "Corne.json"), flow.activities);
      if (!active.current?.signal.aborted) onMade(saved.layoutId);
    } catch (err) {
      setProblem(err instanceof Error ? err.message : "Keyloom could not save this layout.");
      setState(err instanceof ApiError && err.code === IMPORTED_UNREADABLE ? "saved" : "preview");
    }
  }

  if (state === "idle") return <>
    <p className="nb-lead">The left half stores the keys for both halves. Reading pauses typing. Press reset once when prompted to resume.</p>
    <p className="nb-read-actions"><button type="button" className="button button-primary" onClick={() => void read(true)}>Read layout from keyboard</button></p>
  </>;
  const waiting = state === "waiting" || state === "manual";
  const resumed = flow.setupWaiting.some(k => k.buildKey === code && k.device.serial?.startsWith("keyloom/" + code + "-L"));
  return <div className="nb-transfer" aria-live="polite">
    {waiting ? <ReadProgress progress={progress} manual={state === "manual"} /> : null}
    {layout ? <>
      <h3>{layout.layers.length} {layout.layers.length === 1 ? "layer" : "layers"} · {layout.layers[0]?.bindings.length} keys per layer · {layout.combos.length} {layout.combos.length === 1 ? "combo" : "combos"}</h3>
      <p>{layout.layers.map(layer => layer.name).join(" · ")}</p>
      <p>This copy includes both halves’ keys. It leaves out the right half’s colours, firmware settings, unused definitions and edit history. Review it before flashing.</p>
    </> : null}
    {problem ? <p role="alert">{problem}</p> : null}
    {waiting || !resumed ? <p><b>{waiting ? "If you cancel while typing is paused, press reset once to resume." : "Press reset once on the left half to resume typing."}</b></p> : null}
    <div className="nb-read-actions">
      {state === "preview" || state === "saving" ? <button type="button" className="button button-primary" disabled={state === "saving"} onClick={() => void save()}>{state === "saving" ? "Saving…" : "Save layout"}</button> : null}
      {state === "failed" ? <button type="button" className="sheet-action" onClick={() => void read(false)}>Check the drive again</button> : null}
      <button type="button" className="sheet-action" disabled={state === "saving"} onClick={() => { active.current?.abort(); setState("idle"); setLayout(null); flow.readFromKeyboard(null); }}>{waiting ? "Cancel read" : "Back"}</button>
    </div>
  </div>;
}
