import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";

export function ReplyActions({ text }: { text: string }) {
  const [state, setState] = useState<"ready" | "copied" | "failed">("ready");
  useEffect(() => {
    if (state !== "copied") return;
    const timer = window.setTimeout(() => setState("ready"), 1800);
    return () => window.clearTimeout(timer);
  }, [state]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
  }

  return (
    <>
      <button className="reply-copy" type="button" onClick={() => void copy()} aria-label="Copy reply" title="Copy reply">
        {state === "copied" ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
      </button>
      <span role="status">{state === "copied" ? "Copied" : state === "failed" ? "Select the reply and copy it manually." : null}</span>
    </>
  );
}
