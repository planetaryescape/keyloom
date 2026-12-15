import type { BoardSync } from "../../api/http.ts";

export type KeyStep = Extract<BoardSync["state"], { kind: "syncing" }>["step"] | "confirmed";

export function KeySignal({ step, outline }: { step: KeyStep; outline: string | null }) {
  return (
    <svg className="key-signal" data-step={step} aria-hidden="true">
      {outline === null ? <rect width="100%" height="100%" pathLength="1" /> : <path d={outline} pathLength="1" />}
    </svg>
  );
}
