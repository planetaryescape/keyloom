import type { LabReadout } from "../../api/lab.ts";
import { Cap } from "../keyboard/Cap.tsx";
import "./replay.css";

type Suggestion = LabReadout["suggestions"][number];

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
  const { held, next, heldMs, overlapMs, termMs } = example;
  const span = Math.max(1, heldMs, termMs ?? 0);
  const percent = (ms: number) => `${100 * ms / span}%`;
  const pressAt = next !== null && overlapMs > 0 && overlapMs <= heldMs ? heldMs - overlapMs : null;
  const duration = 1250;
  return (
    <figure className="lab-example">
      <figcaption>
        You held {held} for {heldMs} ms.
        {pressAt !== null && ` You pressed ${next} ${pressAt} ms into that hold and released ${held} ${overlapMs} ms later.`}
        {termMs !== null && <span className="sr-only"> The tap limit was {termMs} ms.</span>}
      </figcaption>
      <div className="lab-timeline" aria-hidden="true">
        <ReplayKey label={held} />
        <div className="lab-track">
          <div className="lab-held" style={{ width: percent(heldMs), animationDuration: `${duration}ms` }} />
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
              <span className="lab-onset" style={{ left: percent(pressAt), animationDelay: `${duration * pressAt / heldMs}ms` }} />
            </div>
            <span>+{pressAt} ms</span>
          </>
        )}
      </div>
    </figure>
  );
}
