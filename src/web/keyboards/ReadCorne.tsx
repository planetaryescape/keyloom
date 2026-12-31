import { useEffect, useRef, useState } from "react";
import type { KeyboardReadProgress, KeyboardReadResponse } from "../../api/keyboards.ts";
import { readKeyboard, saveKeyboardRead } from "./api-keyboards.ts";
import { ApiError } from "../api.ts";
import type { BoardChoice } from "../../api/http.ts";
import { SetupPreview } from "./SetupPreview.tsx";
import type { NewKeyboard } from "./useNewKeyboard.ts";

type State = "idle" | "waiting" | "manual" | "failed" | "expired" | "saving" | "preview";

function ReadProgress({ progress, manual, Heading }: { Heading: "h2" | "h3"; progress: KeyboardReadProgress | null; manual: boolean }) {
  const label = progress?.state === "checking" ? "Checking the layout…" : progress ? "Reading the layout…" : "Waiting for the Corne’s USB drive…";
  const percent = progress?.state === "reading" ? progress.percent : undefined;
  return <>
    {manual && !progress ? <>
      <Heading>Press reset twice on the left half</Heading>
      <p>Quickly press the button on the underside twice. Keep the USB cable connected.</p>
    </> : null}
    <div className="nb-read-status"><span>{label}</span><b>{percent === undefined ? null : percent + "%"}</b></div>
    <div className="progress" role="progressbar" aria-label={label} aria-valuenow={percent}>
      <span style={percent === undefined ? undefined : { width: percent + "%", animation: "none" }} />
    </div>
  </>;
}

export function ReadCorne({ flow, code, onMade, board }: { board?: BoardChoice | undefined; flow: NewKeyboard; code: string; onMade: (id: string) => void }) {
  const [state, setState] = useState<State>("idle");
  const [preview, setPreview] = useState<Extract<KeyboardReadResponse, { state: "ready" }> | null>(null);
  const layout = preview?.layout;
  const Heading = board ? "h2" : "h3";
  const [progress, setProgress] = useState<KeyboardReadProgress | null>(null);
  const [problem, setProblem] = useState("");
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  const region = useRef<HTMLDivElement>(null);
  const stage = state === "manual" ? "waiting" : state === "saving" ? "preview" : state;
  useEffect(() => {
    const element = region.current;
    if (!element || stage === "idle") return;
    const select = element.parentElement?.querySelector<HTMLSelectElement>(".setup-preview select");
    (select ?? element).focus();
  }, [stage]);

  async function read(restart: boolean) {
    if (state === "waiting" || state === "manual") return;
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    flow.readFromKeyboard(code);
    setPreview(null);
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
          setPreview(result);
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
    if (!preview || state !== "preview") return;
    setState("saving");
    setProblem("");
    try {
      const saved = await saveKeyboardRead(flow.token, { previewId: preview.previewId, activities: flow.activities });
      if (!active.current?.signal.aborted) onMade(saved.layoutId);
    } catch (err) {
      if (active.current?.signal.aborted) return;
      if (err instanceof ApiError && err.code === "preview_expired") {
        setPreview(null);
        setState("expired");
        setProblem(err.message);
        return;
      }
      setProblem(err instanceof Error ? err.message : "Keyloom could not save this layout.");
      setState("preview");
    }
  }

  if (state === "idle") return <>
    {board ? <SetupPreview board={board} /> : null}
    <p className="nb-lead">Read both halves from the left half. Typing pauses briefly. You can check each layer before saving a copy on this computer.</p>
    <p className="nb-read-actions"><button type="button" className="button button-primary" onClick={() => void read(true)}>Read layout from keyboard</button></p>
  </>;
  const waiting = state === "waiting" || state === "manual";
  const resumed = flow.setupWaiting.some(k => k.buildKey === code && k.device.serial?.startsWith("keyloom/" + code + "-L"));
  return <>
    {board ? <SetupPreview key={preview?.previewId} board={board} layout={layout} /> : null}
    <div ref={region} tabIndex={-1} role="group" aria-label={waiting ? "Reading layout" : layout ? "Layout preview" : "Read interrupted"} className="nb-transfer" aria-live="polite">
      {waiting ? <ReadProgress Heading={Heading} progress={progress} manual={state === "manual"} /> : null}
      {layout ? <>
        <Heading>{layout.layers.length} {layout.layers.length === 1 ? "layer" : "layers"} · {layout.layers[0]?.bindings.length} keys per layer · {layout.combos.length} {layout.combos.length === 1 ? "combo" : "combos"}</Heading>
        {board?.keys ? null : <p>{layout.layers.map(layer => layer.name).join(" · ")}</p>}
        <p>Save both halves’ keys on this computer. Your keyboard stays as it is.</p>
        <p>This copy leaves out the right half’s colours, firmware settings, unused definitions and edit history.</p>
      </> : null}
      {problem ? <p role="alert">{problem}</p> : null}
      <p><b>{waiting ? "If you cancel while typing is paused, press reset once to resume." : "If typing is paused, press reset once on the left half to resume."}</b></p>
      <div className="nb-read-actions">
        {state === "preview" || state === "saving" ? <button type="button" className="button button-primary" disabled={state === "saving"} onClick={() => void save()}>{state === "saving" ? "Saving…" : "Save layout"}</button> : null}
        {state === "expired" ? <button type="button" className="button button-primary" onClick={() => void read(resumed)}>Read again</button> : null}
        {state === "failed" ? <button type="button" className="sheet-action" onClick={() => void read(false)}>Check the drive again</button> : null}
        <button type="button" className="sheet-action" disabled={state === "saving"} onClick={() => { active.current?.abort(); setState("idle"); setPreview(null); flow.readFromKeyboard(null); }}>{waiting ? "Cancel read" : "Back"}</button>
      </div>
    </div>
  </>;
}
