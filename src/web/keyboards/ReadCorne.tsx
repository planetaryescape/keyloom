import { useEffect, useRef, useState } from "react";
import { KeyboardReadResponseSchema } from "../../api/keyboards.ts";
import type { Layout } from "../../layout/schema.ts";
import { request } from "../api-write.ts";
import { IMPORTED_UNREADABLE, uploadLayout } from "../import/api-import.ts";
import { ApiError } from "../api.ts";
import type { NewKeyboard } from "./useNewKeyboard.ts";

type State = "idle" | "waiting" | "manual" | "failed" | "saving" | "saved" | "preview";

export function ReadCorne({ flow, code, onMade }: { flow: NewKeyboard; code: string; onMade: (id: string) => void }) {
  const [state, setState] = useState<State>("idle");
  const [layout, setLayout] = useState<Layout | null>(null);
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
    setProblem("");
    const start = Date.now();
    try {
      while (!controller.signal.aborted) {
        const result = await request("POST", "/api/keyboards/read", flow.token, KeyboardReadResponseSchema, controller.signal, { code, restart });
        if (controller.signal.aborted) return;
        restart = false;
        if (result.state === "ready") {
          setLayout(result.layout);
          setState("preview");
          return;
        }
        if (result.state === "manual" || Date.now() - start > 6500) setState("manual");
        if (Date.now() - start > 90000) throw new Error("Keyloom did not find the KEEBART drive. Check the USB cable and try again.");
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      setProblem(err instanceof Error ? err.message : "Keyloom lost the connection to the Corne.");
      setState("failed");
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
    {state === "waiting" ? <h3>Waiting for the Corne’s USB drive…</h3> : null}
    {state === "manual" ? <>
      <h3>Press reset twice on the left half</h3>
      <p>Keep the USB cable connected. Quickly press the button on the underside twice. Keyloom will read the drive when it appears.</p>
    </> : null}
    {layout ? <>
      <h3>{layout.layers.length} {layout.layers.length === 1 ? "layer" : "layers"} · {layout.layers[0]?.bindings.length} keys per layer · {layout.combos.length} {layout.combos.length === 1 ? "combo" : "combos"}</h3>
      <p>{layout.layers.map(layer => layer.name).join(" · ")}</p>
      <p>This copy includes both halves’ keys. It leaves out the right half’s colours, firmware settings and edit history. Review it before flashing.</p>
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
