import { ArrowRightLeft, Layers, ScanSearch, Keyboard, KeyRound, ArrowUpLeft, RefreshCw, Send, Square, TriangleAlert, X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { ChatProviderStatus } from "../../api/http.ts";
import { ModelSetup } from "./ModelSetup.tsx";
import { retryOffer } from "./provider-ready.ts";
import { PROVIDER_NAMES, setupLead } from "./setup-words.ts";
import type { SelectedKeys } from "./Composer.tsx";
import type { Problem } from "./useChat.ts";
import { RetryOrRestart, UnexpectedWayOut } from "../shell/UnexpectedWayOut.tsx";
import { type PageFailure, wayOutFor } from "../shell/unexpected.ts";

export function EmptyChat({ selection, onPick, promptsOnly }: { selection: SelectedKeys | null; promptsOnly?: boolean; onPick: (prompt: string) => void }) {
  const count = selection?.keys.length ?? 0;
  const target = count === 1 ? "this key" : "these keys";
  const prompts = count > 0 ? [
    [count === 1 ? "Explain this key" : "Explain these keys", `How do I use ${target}? Explain taps, holds and any layer changes.`],
    ["Improve reach", `Suggest an easier way to reach ${target} without losing any shortcuts.`],
    ["Check for conflicts", `Check for conflicts between ${target} and combos or other bindings. Explain any trade-offs.`],
  ] as const : [
    ["Find a shortcut", "How do I press Command–Shift on this layout? Show me which keys to use."],
    ["Bring Escape closer", "Suggest a way to press Escape from the home row. Keep my existing shortcuts."],
    ["Check my layers", "Can I reach every layer and get back to the base layer? Show me any gaps."],
  ] as const;
  return (
    <div className="chat-empty" data-selection={count > 0}>
      {promptsOnly ? null : <>
      <h3>{count > 0 ? `${count === 1 ? selection?.keys[0]?.label : `${count} keys`} on ${selection?.layerName}` : "What gets in your way?"}</h3>
      <p>{count ? "Your selection goes with your next message." : "Select keys on the board or describe a problem. You can preview changes before you apply them."}</p>
      </>}
      <ul className="prompt-list" aria-label="Example messages">
        {prompts.map(([label, prompt], index) => {
          const Icon = [ScanSearch, Keyboard, Layers][index] ?? Keyboard;
          return (
            <li key={label}>
              <button type="button" className="prompt" onClick={() => onPick(prompt)}><Icon size={16} aria-hidden="true" /><span>{label}</span><ArrowUpLeft size={15} aria-hidden="true" /></button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

type Setup = { token: string; status: ChatProviderStatus | null; reading?: boolean; onChanged: (status: ChatProviderStatus) => void; onReload: () => void };
type ProviderId = ChatProviderStatus["providers"][number]["id"];
/** The refused message: the provider its conversation is pinned to, and how to send it again or move it to a ready provider. */
type Retry = { pinned: ProviderId | null; onRetry?: (() => void) | undefined; onSwitch?: ((id: ProviderId) => void) | undefined };

/**
 * Shown before anything is typed when no provider has a credential, and again if a send is refused for the same reason. Setting
 * one up here works at once (D-496). Sending again is offered only once the provider that would answer is ready; until then a
 * ready provider can take the message in a new conversation.
 */
export function MissingKey({ setup, retry }: { setup: Setup; retry?: Retry | undefined }) {
  const offer = retry === undefined ? { kind: "none" as const } : retryOffer(setup.status, retry.pinned);
  return (
    <div className="chat-problem chat-missing-key" role="alert">
      <span className="state-icon" aria-hidden="true">
        <KeyRound size={22} />
      </span>
      <h3>Chat needs a model</h3>
      <p>{setupLead(setup.status)}</p>
      <ModelSetup {...setup} />
      {offer.kind === "send" && retry?.onRetry !== undefined ? (
        <button type="button" className="button button-primary" onClick={retry.onRetry}>
          <Send size={14} aria-hidden="true" />
          Send your message
        </button>
      ) : null}
      {offer.kind === "switch" && retry?.onSwitch !== undefined ? (
        <div className="setup-actions">
          {offer.to.map((id) => (
            <button key={id} type="button" className="button" onClick={() => retry.onSwitch?.(id)}>
              <ArrowRightLeft size={14} aria-hidden="true" />
              Use {PROVIDER_NAMES[id]} in a new conversation
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

const TITLES: Record<Exclude<Problem["kind"], "missing_key">, string> = {
  busy: "keyloom is still answering",
  rate_limit: "The model is busy",
  unreachable: "Can't reach keyloom",
  other: "That message didn't go through",
  stop: "keyloom couldn't stop the reply",
};

// A refusal before the reply started. Your message is back in the box, so Try again is one click. An answer that fails the same way every
// time offers Restart keyloom in its place, and an exception adds keyloom's log (R8-03, R8-09). A Stop that failed has its own way on:
// Stop again while the reply runs, never a Try again that sends the box's draft (R9-03).
export function ProblemNotice({ problem, setup, retry, onStop, onDismiss }: { problem: Problem; setup: Setup; retry: Retry; onStop?: (() => void) | undefined; onDismiss: () => void }) {
  if (problem.kind === "missing_key") return <MissingKey setup={setup} retry={retry} />;
  const stopping = problem.kind === "stop";
  const onRetry = stopping ? onStop : retry.onRetry;
  const unexpected = wayOutFor(problem, onRetry !== undefined) !== null;
  const label = stopping ? "Stop again" : "Try again";
  return (
    <div className="chat-problem" role="alert">
      <TriangleAlert size={18} aria-hidden="true" />
      <div className="chat-problem-body">
        <strong>{TITLES[problem.kind]}</strong>
        <p>{problem.message}</p>
        <div className="chat-problem-actions">
          {unexpected ? <UnexpectedWayOut token={setup.token} failure={problem} onRetry={onRetry} retryLabel={label} /> : onRetry === undefined ? null : (
            <button type="button" className="button" onClick={onRetry}>
              {stopping ? <Square size={14} aria-hidden="true" /> : <RefreshCw size={14} aria-hidden="true" />}
              {label}
            </button>
          )}
        </div>
      </div>
      <button type="button" className="icon-button" aria-label="Dismiss" onClick={onDismiss}>
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

/**
 * Choosing a provider was refused or never arrived (R4-18). The conversation and its provider are as they were; Try again asks once more,
 * because saving the choice again is safe. An answer that fails the same way every time offers Restart keyloom instead (R8-03).
 */
export function SwitchFailed({ token, to, failure, onRetry, onDismiss }: { token: string; to: ProviderId; failure: PageFailure; onRetry: () => void; onDismiss: () => void }) {
  // The switch was pressed higher up the conversation, so the answer is brought into view where it is said: once per failure, not on every
  // render, which would pull the page back each time the conversation above it changed. Each failure brings its own `onRetry`.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.scrollIntoView({ block: "nearest" }), [onRetry]);
  return (
    <div className="chat-problem" role="alert" ref={box}>
      <TriangleAlert size={18} aria-hidden="true" />
      <div className="chat-problem-body">
        <strong>keyloom couldn&apos;t switch to {PROVIDER_NAMES[to]}</strong>
        <p>{failure.message} Your conversation and its model are unchanged.</p>
        <div className="chat-problem-actions">
          <RetryOrRestart token={token} failure={failure} onRetry={onRetry} />
        </div>
      </div>
      <button type="button" className="icon-button" aria-label="Dismiss" onClick={onDismiss}>
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

