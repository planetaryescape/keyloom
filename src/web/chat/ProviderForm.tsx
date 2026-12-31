import { ArrowLeft, ArrowRight } from "lucide-react";
import { useId, useState, type Ref } from "react";
import type { ChatProviderChoice, ChatProviderStatus } from "../../api/http.ts";
import { ApiError } from "../api.ts";
import { FailureNote } from "../shell/UnexpectedWayOut.tsx";
import { type PageFailure, pageFailure } from "../shell/unexpected.ts";
import { chooseProvider } from "./api-chat.ts";
import { ModelField } from "./ModelField.tsx";
import { ModelSetup } from "./ModelSetup.tsx";
import { failureReloads, lockWords, providerName, setupProviders } from "./setup-words.ts";

type Provider = ChatProviderStatus["providers"][number];
type Props = {
  token: string;
  status: ChatProviderStatus;
  saving: boolean;
  setSaving: (saving: boolean) => void;
  onChanged: (status: ChatProviderStatus) => void;
  onReload: () => void;
} & (
  | { panel: { ref: Ref<HTMLFormElement>; close: () => void; saved: (status: ChatProviderStatus) => void }; guide?: never }
  | { guide: { back: () => void; finish: () => void; draft: ChatProviderChoice | null; onDraft: (choice: ChatProviderChoice) => void }; panel?: never }
);

const order = ["codex", "openai", "anthropic", "openrouter"];

function description(provider: Provider) {
  if (provider.id === "openai") return provider.ready ? "Configured" : "Local or hosted API";
  if (provider.id === "codex") {
    if (!provider.ready) return provider.installed ? "Sign in with ChatGPT" : "Install Codex to sign in";
    if (provider.codexAuth === "chatgpt") return "Signed in";
  }
  return provider.ready ? "Ready" : "API key required";
}

function connection(provider: Provider, status: ChatProviderStatus): ChatProviderChoice {
  if (provider.id === "openai" && !provider.ready && status.active?.provider !== "openai") return { provider: provider.id, endpoint: "", model: "" };
  const model = status.active?.provider === provider.id ? status.active.model : provider.defaultModel;
  return { provider: provider.id, model, endpoint: provider.endpoint };
}

function ProviderOptions({ providers, value, onChange }: {
  providers: Provider[]; value: Provider["id"]; onChange: (provider: Provider) => void;
}) {
  const id = useId();
  return (
    <div className="provider-options">
      {providers.map(p => (
        <label key={p.id} className="provider-choice" data-ready={p.ready}>
          <input type="radio" name={id} value={p.id} checked={value === p.id} onChange={() => onChange(p)} />
          <span className="provider-choice-text">
            <strong>{p.id === "codex" && !p.ready ? "ChatGPT via Codex" : providerName(p)}</strong>
            <span className="muted">{description(p)}</span>
          </span>
        </label>
      ))}
    </div>
  );
}

function EndpointFields({ status, provider, choice, update }: {
  status: ChatProviderStatus; provider: Provider; choice: ChatProviderChoice; update: (next: ChatProviderChoice) => void;
}) {
  const credential = choice.endpoint === provider.endpoint ? provider.credential : null;
  return <>
    <p className="muted">Use a Chat Completions server you trust. It receives your messages, layout context and tool results.</p>
    <div className="provider-address">
      <label className="provider-model">
        <span>Base URL</span>
        <input type="url" required value={choice.endpoint} placeholder="http://localhost:11434/v1" spellCheck={false}
          onChange={event => update({ provider: "openai", backup: choice.backup, endpoint: event.target.value, model: event.target.value === provider.endpoint ? provider.defaultModel : "" })} />
      </label>
      <label className="provider-model">
        <span>API key</span>
        <input type="password" autoComplete="off" disabled={choice.forgetKey || !status.keyStore || credential?.source === "environment"}
          value={choice.apiKey ?? ""} onChange={event => update({ ...choice, apiKey: event.target.value })}
          placeholder={credential ? "Using key ending " + credential.last4 : "Optional for local servers"} />
      </label>
    </div>
    {!status.keyStore ? <p className="muted">For a server that needs a key, set KEYLOOM_OPENAI_BASE_URL and KEYLOOM_OPENAI_API_KEY together.</p> : null}
    {credential && credential.source !== "environment" ? (
      <label className="provider-choice"><input type="checkbox" checked={choice.forgetKey ?? false}
        onChange={event => update({ ...choice, forgetKey: event.target.checked, apiKey: "" })} />Forget this endpoint’s saved key</label>
    ) : null}
  </>;
}

function BackupChoice({ providers, choice, onChange }: {
  providers: Provider[]; choice: ChatProviderChoice; onChange: (backup: ChatProviderChoice["backup"]) => void;
}) {
  const options = providers.filter(p => p.id !== choice.provider && (p.ready || p.id === choice.backup));
  const selected = options.find(p => p.id === choice.backup);
  if (!options.length) return <p className="muted">No backup. Keyloom stops if this provider reaches a limit.</p>;
  return <>
    <label className="provider-model">
      <span>Backup provider</span>
      <select value={choice.backup ?? ""} onChange={event => onChange(options.find(p => p.id === event.target.value)?.id)}>
        <option value="">No backup</option>
        {options.map(p => <option key={p.id} value={p.id} disabled={!p.ready}>
          {providerName(p)}{p.ready ? "" : " (unavailable)"}
        </option>)}
      </select>
    </label>
    {selected ? <p className="muted">If the first provider reaches a limit, Keyloom sends the new chat or full review to {selected.defaultModel} on {selected.endpoint ?? providerName(selected)}. Charges can apply.</p> : null}
  </>;
}

function useProviderChoice({ token, status, saving, setSaving, onChanged, onReload, guide, panel }: Props) {
  const providers = setupProviders(status);
  if (guide) providers.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  const [choice, setCurrent] = useState<ChatProviderChoice>(() => {
    const draft = guide?.draft;
    if (!status.lockedBy && draft && providers.some(p => p.id === draft.provider)) return draft;
    const initial = providers.find(p => p.id === status.active?.provider) ?? providers[0];
    return initial ? { ...connection(initial, status), backup: status.backup } : { provider: "codex" };
  });
  const [revision, setRevision] = useState(0);
  const [problem, setProblem] = useState<PageFailure | null>(null);
  const chosen = providers.find(p => p.id === choice.provider);
  const locked = status.lockedBy !== null;
  const model = choice.model?.trim() ?? "";
  const apiKey = choice.apiKey?.trim() || undefined;
  const endpoint = choice.endpoint?.trim();
  const compatible = choice.provider === "openai";
  const query = { provider: choice.provider, endpoint, apiKey, forgetKey: choice.forgetKey };
  const ready = compatible && !locked ? !!endpoint : chosen?.ready;

  function setChoice(next: ChatProviderChoice) {
    setCurrent(next);
    guide?.onDraft({ provider: next.provider, endpoint: next.endpoint, model: next.model, backup: next.backup });
  }

  function reset(next: ChatProviderChoice) {
    setProblem(null);
    setChoice(next);
    setRevision(n => n + 1);
  }

  async function save() {
    if (!chosen || saving || !model) return;
    if (locked) return guide?.finish();
    setSaving(true);
    setProblem(null);
    try {
      const next = await chooseProvider(token, { ...query, backup: choice.backup, model });
      onChanged(next);
      if (guide && !next.providers.some(p => p.id === next.active?.provider && p.ready)) {
        reset({ ...choice, apiKey: "", forgetKey: false });
        setProblem({ message: "Add a key for this provider or choose another one." });
        return;
      }
      if (guide) guide.finish();
      else panel.saved(next);
    } catch (error) {
      if (compatible && error instanceof ApiError && (failureReloads(error.code) || error.code === "key_store_failed")) {
        reset({ ...choice, apiKey: "", forgetKey: false });
        onReload();
      }
      setProblem(pageFailure(error, "Could not save the model."));
    } finally {
      setSaving(false);
    }
  }

  return { providers, choice, chosen, query, locked, ready, compatible, model, saving, problem, revision, reset, setChoice, save };
}

function ProviderFields({ token, status, guide, state }: Pick<Props, "token" | "status"> & { guide: Props["guide"]; state: ReturnType<typeof useProviderChoice> }) {
  const { providers, choice, chosen, query, locked, ready, compatible, saving, revision, reset, setChoice } = state;
  return (
    <fieldset disabled={saving || locked}>
      <legend>{guide ? "Provider" : "Model for the next conversation"}</legend>
      <ProviderOptions providers={providers} value={choice.provider} onChange={p => reset(connection(p, status))} />
      {chosen && compatible ? <EndpointFields provider={chosen} choice={choice} status={status} update={reset} /> : null}
      <div className="provider-models">
        {chosen ? <ModelField key={revision} token={token} query={query} available={!!ready && !locked}
          value={choice.model ?? ""} placeholder={compatible ? "Enter the server’s model ID" : chosen.defaultModel}
          onChange={value => setChoice({ ...choice, model: value })} /> : null}
        {!locked ? <BackupChoice providers={providers} choice={choice} onChange={backup => setChoice({ ...choice, backup })} /> : null}
      </div>
    </fieldset>
  );
}

function ProviderLogin({ token, status, onChanged, onReload, guide, chosen }: Props & { chosen: Provider | undefined }) {
  if (!chosen) return null;
  if (chosen.id === "openai") return status.lockedBy ? <p className="muted">{lockWords(status)}</p> : null;
  return <ModelSetup guide={!!guide} token={token} status={status} only={[chosen.id]} onChanged={onChanged} onReload={onReload} />;
}

export function ProviderForm(props: Props) {
  const { token, status, guide, panel } = props;
  const state = useProviderChoice(props);
  const { chosen, locked, ready, model, saving, problem, save } = state;
  return (
    <form role={panel ? "dialog" : undefined} aria-label={panel ? "Model for the next conversation" : undefined}
      className={guide ? "onboarding-model" : "provider-picker"} ref={panel?.ref} onSubmit={event => {
        event.preventDefault();
        if (!guide || ready) void save();
      }}>
      <div className={guide ? "onboarding-finish-section" : "provider-picker-content"}>
        <ProviderFields token={token} status={status} guide={guide} state={state} />
        <ProviderLogin {...props} chosen={chosen} />
        {guide ? <GuideRequirement state={state} /> : null}
        {problem ? <FailureNote token={token} failure={problem} className="chat-inline-error" /> : null}
      </div>
      {guide ? (
        <GuideActions guide={guide} saving={saving} locked={locked} disabled={!ready || !model} />
      ) : (
        <PanelActions state={state} close={panel.close} />
      )}
    </form>
  );
}

function PanelActions({ state, close }: { state: ReturnType<typeof useProviderChoice>; close: () => void }) {
  const { locked, saving, model } = state;
  return (
    <div className="provider-actions">
      <button type="button" className="button" disabled={saving} onClick={close}>{locked ? "Close" : "Cancel"}</button>
      {!locked ? <button type="submit" className="button button-primary" disabled={saving || !model}>{saving ? "Saving…" : "Use for new conversations"}</button> : null}
    </div>
  );
}

function GuideRequirement({ state }: { state: ReturnType<typeof useProviderChoice> }) {
  if (state.locked) return null;
  if (state.ready && !state.model) return <p className="muted">Choose a model or enter its ID to save.</p>;
  if (state.compatible && !state.ready) return <p className="muted">Enter the server’s base URL and model ID to save.</p>;
  return null;
}

function GuideActions({ guide, saving, locked, disabled }: {
  guide: NonNullable<Props["guide"]>; saving: boolean; locked: boolean; disabled: boolean;
}) {
  return (
    <footer className="onboarding-finish-foot">
      <button type="button" className="sheet-action" disabled={saving} onClick={guide.back}><ArrowLeft size={14} aria-hidden="true" />Back</button>
      <div className="onboarding-finish-foot-actions">
        <button type="submit" className="bar-apply" disabled={saving || disabled}>
          {saving ? "Saving…" : locked ? "Open your keyboard" : "Save and open"}
          <ArrowRight size={14} aria-hidden="true" />
        </button>
      </div>
    </footer>
  );
}
