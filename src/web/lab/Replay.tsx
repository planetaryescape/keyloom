import { RotateCcw } from "lucide-react";
import { useState, type CSSProperties } from "react";
import type { LabReadout } from "../../api/lab.ts";
import { Cap } from "../keyboard/Cap.tsx";
import "./replay.css";

type Suggestion = LabReadout["suggestions"][number];

export function ReplayScope({ suggestion }: { suggestion: Suggestion }) {
  const { affected, proposal } = suggestion;
  if (!affected?.length || !proposal) return <p className="lab-lead">We replayed your keys with this setting.</p>;
  const total = affected.reduce((count, layer) => count + layer.keys.length, 0);
  const chordal = proposal.ops.some((op) => op.op === "setFirmwareSetting" && op.setting.key === "CHORDAL_HOLD" && op.setting.value === true);
  return (
    <div className="lab-lead">
      <details className="lab-scope">
        <summary>{total} {total === 1 ? "binding" : "bindings"} on {affected.length} {affected.length === 1 ? "layer" : "layers"}</summary>
        {affected.map(({ layer, keys }, i) => (
          <section key={`${i}-${layer}`}>
            <h3>{layer} · {keys.length}</h3>
            <ul>{keys.map((key, j) => <li key={`${j}-${key}`}>{key}</li>)}</ul>
          </section>
        ))}
      </details>
      {chordal && <p>For shortcuts on one hand, wait for the hold.</p>}
    </div>
  );
}

export function ReplayCounts({ suggestion }: { suggestion: Suggestion }) {
  const { before, after, removed, introduced } = suggestion;
  return (
    <table className="lab-count">
      <caption>Misfires on these keys</caption>
      <thead>
        <tr>
          <th scope="col">Before</th>
          <th scope="col">After</th>
          <th scope="col">Removed</th>
          <th scope="col">New</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>{before}</td>
          <td data-better={after < before || undefined}>{after}</td>
          <td>{removed}</td>
          <td data-new={introduced > 0 || undefined}>{introduced}</td>
        </tr>
      </tbody>
    </table>
  );
}

function ReplayKey({ label }: { label: string }) {
  return <Cap as="span" unit={36} width={1} tone="key" legend={{ tap: label }} style={{ width: 36, height: 36 }} />;
}

export function TimingExample({ example }: { example: NonNullable<Suggestion["example"]> }) {
  const [play, setPlay] = useState(0);
  const { held, next, heldMs, overlapMs, termMs } = example;
  const span = Math.max(1, heldMs, termMs ?? 0);
  const percent = (ms: number) => `${100 * ms / span}%`;
  const pressAt = next !== null && overlapMs > 0 && overlapMs <= heldMs ? heldMs - overlapMs : null;
  const duration = heldMs > 0 ? 1250 : 0;
  const timing: CSSProperties & Record<`--${string}`, string> = {
    "--lab-duration": `${duration}ms`,
    "--lab-arrival": `${pressAt === null ? 0 : duration * pressAt / heldMs}ms`,
  };
  return (
    <figure className="lab-example">
      <figcaption>
        <span>
          You held {held} for {heldMs} ms.
          {pressAt !== null && ` You pressed ${next} ${pressAt} ms into that hold and released ${held} ${overlapMs} ms later.`}
          {termMs !== null && <span className="sr-only"> The tap limit was {termMs} ms.</span>}
        </span>
        {duration > 0 && (
          <button type="button" className="sheet-close" aria-label="Replay the timing" title="Replay the timing" onClick={() => setPlay((n) => n + 1)}>
            <RotateCcw size={15} aria-hidden="true" />
          </button>
        )}
      </figcaption>
      <div key={play} className="lab-timeline" style={timing} aria-hidden="true">
        <ReplayKey label={held} />
        <div className="lab-track">
          <div className="lab-held" style={{ width: percent(heldMs) }} />
          {termMs !== null && (
            <>
              <span className="lab-term" style={{ left: percent(termMs) }} />
              <span className="lab-term-label" style={{ left: `clamp(52px, ${percent(termMs)}, 100% - 52px)` }}>Tap limit {termMs} ms</span>
            </>
          )}
        </div>
        <span>{heldMs} ms</span>
        {next !== null && pressAt !== null && (
          <>
            <ReplayKey label={next} />
            <div className="lab-track">
              <span className="lab-onset" style={{ left: percent(pressAt) }} />
            </div>
            <span>+{pressAt} ms</span>
          </>
        )}
      </div>
    </figure>
  );
}
