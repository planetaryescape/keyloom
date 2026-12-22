import { Cpu } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ChatProviderStatus } from "../../api/http.ts";
import { ApiError } from "../api.ts";
import { chooseProvider } from "./api-chat.ts";
import { ModelSetup } from "./ModelSetup.tsx";
import { failureReloads, PROVIDER_NAMES, providerName, lockedProvider, setupProviders } from "./setup-words.ts";
import type { Pinned } from "./transcript.ts";
import { FailureNote } from "../shell/UnexpectedWayOut.tsx";
import { type PageFailure, pageFailure } from "../shell/unexpected.ts";

type Provider = ChatProviderStatus["providers"][number];


interface Props {
  token: string;
  status: ChatProviderStatus | null;
  /** The provider and model the open conversation started on; it can't switch (D-111). */
  pinned: Pinned | null;
  onChanged: (status: ChatProviderStatus) => void;
  /** Re-reads the status, when a key save finds it changed under the page (an environment key appeared, the store went away). */
  onReload: () => void;
  reading?: boolean;
  menuOpened?: { open: boolean; onClose: () => void };
}

// Which model answers, and the way to change it for the next conversation (19#choosing-a-provider).
// The choice goes to the data directory's config.json; a conversation already going keeps its own.
export function ProviderPicker({ token, status, pinned, onChanged, onReload, menuOpened, reading = false }: Props) {
  const [open, setOpen] = useState(false);
  const [provider, setProvider] = useState<Provider["id"]>("anthropic");
  const [model, setModel] = useState("");
  const [endpoint, setEndpoint] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [forgetKey, setForgetKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<PageFailure | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const id = useId();
  const bar = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLFormElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const shownOpen = menuOpened === undefined ? open : menuOpened.open && open;
  // Opened from the bar's menu: start from what the next conversation would use, each time it opens.
  const outsideOpen = menuOpened?.open ?? false;
  useEffect(() => {
    if (outsideOpen) start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outsideOpen, status === null]);

  useLayoutEffect(() => {
    const element = picker.current;
    if (!shownOpen || element === null) return;
    const chat = bar.current?.closest(".chat");
    const trigger = bar.current?.querySelector<HTMLElement>(".provider-change")
      ?? chat?.querySelector<HTMLElement>('.chat-model[aria-expanded="true"], .bar-more')
      ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    returnFocus.current = trigger;
    const position = () => {
      const viewport = window.visualViewport;
      const left = viewport?.offsetLeft ?? 0;
      const top = viewport?.offsetTop ?? 0;
      const width = viewport?.width ?? window.innerWidth;
      const height = viewport?.height ?? window.innerHeight;
      element.style.width = `${Math.max(0, Math.min(340, width - 24))}px`;
      element.style.maxHeight = `${Math.max(0, height - 24)}px`;
      const anchor = trigger?.getBoundingClientRect() ?? bar.current?.getBoundingClientRect();
      const bounds = element.getBoundingClientRect();
      const x = Math.max(left + 12, Math.min(anchor?.left ?? left + 12, left + width - bounds.width - 12));
      const above = (anchor?.top ?? top + 12) - bounds.height - 8;
      const below = (anchor?.bottom ?? top + 12) + 8;
      const y = above >= top + 12 ? above : Math.min(below, top + height - bounds.height - 12);
      element.style.left = `${x}px`;
      // The anchor may still have its pre-resize position when the viewport has changed.
      // Placement preference never overrides the final viewport bounds.
      element.style.top = `${Math.max(top + 12, Math.min(y, top + height - bounds.height - 12))}px`;
    };
    position();
    (element.querySelector<HTMLElement>("input:checked:enabled") ?? element.querySelector<HTMLElement>("input:enabled, button:enabled"))?.focus({ preventScroll: true });
    let frame = 0;
    const schedulePosition = () => {
      if (frame !== 0) return;
      frame = window.requestAnimationFrame(() => { frame = 0; position(); });
    };
    const observer = new ResizeObserver(schedulePosition);
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !element.contains(event.target) && !trigger?.contains(event.target)) {
        setOpen(false);
        menuOpened?.onClose();
      }
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      close();
    };
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("keydown", escape, true);
    observer.observe(element);
    // The shell can finish resizing the chat after the window's resize frame.
    if (chat) observer.observe(chat);
    window.addEventListener("resize", schedulePosition);
    window.addEventListener("scroll", schedulePosition, true);
    window.visualViewport?.addEventListener("resize", schedulePosition);
    window.visualViewport?.addEventListener("scroll", schedulePosition);
    return () => {
      observer.disconnect();
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("keydown", escape, true);
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", schedulePosition);
      window.removeEventListener("scroll", schedulePosition, true);
      window.visualViewport?.removeEventListener("resize", schedulePosition);
      window.visualViewport?.removeEventListener("scroll", schedulePosition);
    };
  }, [shownOpen, status === null]);

  if (status === null && pinned === null && menuOpened === undefined) return null;
  const shown = pinned ? { provider: pinned.provider, model: pinned.model } : (status?.active ?? null);
  const current = status?.providers.find((candidate) => candidate.id === shown?.provider);
  const chosen = status?.providers.find((candidate) => candidate.id === provider);

  function start() {
    // Starts from what the next conversation would use, so Save without a change is a no-op rather than a surprise.
    setProvider((status === null ? null : lockedProvider(status)) ?? status?.active?.provider ?? status?.providers[0]?.id ?? "anthropic");
    setModel(status?.active?.model ?? "");
    setEndpoint(status?.providers.find(p => p.id === "openai")?.endpoint ?? "");
    setApiKey("");
    setForgetKey(false);
    setProblem(null);
    setSaved(null);
    setOpen(true);
  }

  async function save() {
    setSaving(true);
    setProblem(null);
    try {
      const typed = model.trim();
      // The default is not written, so a later change to it applies; only a model BK typed is pinned.
      const next = await chooseProvider(token, provider === "openai" ? {
        provider, endpoint: endpoint.trim(), model: typed, ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}), forgetKey,
      } : { provider, ...(typed === "" || typed === chosen?.defaultModel ? {} : { model: typed }) });
      onChanged(next);
      close();
      setSaved(next.active === null ? null : `Next conversation: ${PROVIDER_NAMES[next.active.provider]}, ${next.active.model}.`);
    } catch (error) {
      if (provider === "openai" && error instanceof ApiError && (failureReloads(error.code) || error.code === "key_store_failed")) {
        setApiKey("");
        setForgetKey(false);
        onReload();
      }
      setProblem(pageFailure(error, "Couldn't save the choice."));
    } finally {
      setSaving(false);
    }
  }

  const locked = status?.lockedBy ?? null;
  const close = () => {
    setApiKey("");
    setOpen(false);
    menuOpened?.onClose();
    if (returnFocus.current?.isConnected) returnFocus.current.focus({ preventScroll: true });
  };
  return (
    <div ref={bar} className="provider-bar" data-from-menu={menuOpened !== undefined}>
      {menuOpened !== undefined ? null : <p className="chat-provider">
        <Cpu size={12} aria-hidden="true" />
        {shown === null ? (
          <span>No model set up</span>
        ) : (
          <>
            <span>{current ? providerName(current) : PROVIDER_NAMES[shown.provider]}</span>
            {shown.model === null ? null : <span className="chat-provider-model">{shown.model}</span>}
          </>
        )}
        {status === null ? null : (
          <button type="button" className="link-button provider-change" aria-expanded={open} onClick={() => (open ? setOpen(false) : start())}>
            {open ? "Cancel" : shown ? "Change" : "Set up"}
          </button>
        )}
      </p>}
      {saved === null || open || menuOpened !== undefined ? null : (
        <p className="provider-saved" role="status">{pinned === null ? saved : `${saved} This conversation stays on ${PROVIDER_NAMES[pinned.provider]}.`}</p>
      )}
      {!shownOpen ? null : createPortal(
        <div role="dialog" aria-label="Model for the next conversation">
        <form
          ref={picker}
          className="provider-picker"
          onKeyDown={(event) => {
            if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(); }
          }}
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <div className="provider-picker-content">
          {status === null ? <ModelSetup token={token} status={null} reading={reading} onChanged={onChanged} onReload={onReload} /> : <>
          <fieldset disabled={saving || locked !== null}>
            <legend>Model for the next conversation</legend>
            {/* A lock leaves one provider that answers, so only it is listed (R2-04); ModelSetup below says why. */}
            {setupProviders(status).map((candidate) => (
              <label key={candidate.id} className="provider-choice" data-ready={candidate.ready}>
                <input
                  type="radio"
                  name={`${id}-provider`}
                  checked={provider === candidate.id}
                  onChange={() => {
                    setProvider(candidate.id);
                    setApiKey("");
                    setEndpoint(candidate.endpoint ?? "");
                    setForgetKey(false);
                    setModel(candidate.id === "openai" ? candidate.defaultModel : candidate.id === status.active?.provider ? status.active.model : "");
                  }}
                />
                <span className="provider-choice-text">
                  <strong>{providerName(candidate)}</strong>
                  <span className="muted">{candidate.ready ? candidate.id === "openai" ? "Configured" : "Ready" : candidate.id === "codex" ? candidate.installed ? "Sign in with ChatGPT" : "Install Codex for ChatGPT" : "Needs setup"}</span>
                </span>
              </label>
            ))}
            {provider === "openai" ? <>
              <p className="muted">Choose a server you trust. It receives your messages, layout context and tool results.</p>
              <label className="provider-model">
                <span>Base URL</span>
                <input type="url" required value={endpoint} placeholder="http://localhost:11434/v1" spellCheck={false} onChange={event => {
                  setEndpoint(event.target.value);
                  setForgetKey(false);
                  setApiKey("");
                }} />
              </label>
              <label className="provider-model">
                <span>API key</span>
                <input type="password" autoComplete="off" disabled={forgetKey || !status.keyStore || (endpoint === chosen?.endpoint && chosen?.credential?.source === "environment")} value={apiKey} onChange={e => setApiKey(e.target.value)}
                  placeholder={endpoint === chosen?.endpoint && chosen?.credential ? "Using key ending " + chosen.credential.last4 : "Optional for local servers"} />
              </label>
              {!status.keyStore ? <p className="muted">For a server that needs a key, set KEYLOOM_OPENAI_BASE_URL and KEYLOOM_OPENAI_API_KEY together.</p> : null}
              {endpoint === chosen?.endpoint && chosen?.credential && chosen.credential.source !== "environment" ? (
                <label className="provider-choice"><input type="checkbox" checked={forgetKey} onChange={e => { setForgetKey(e.target.checked); setApiKey(""); }} />Forget this endpoint’s saved key</label>
              ) : null}
            </> : null}
            <label className="provider-model">
              <span>Model</span>
              <input required={provider === "openai"} value={model} placeholder={chosen?.defaultModel ?? ""} spellCheck={false} onChange={(event) => setModel(event.target.value)} />
            </label>
          </fieldset>
          {chosen === undefined || chosen.id === "openai" ? null : (
            // Set it up, or replace or forget its saved key, right here; the choice below then saves a provider that works (D-496).
            // Under a lock this is the locked provider's setup, with the reason only it is listed.
            <ModelSetup token={token} status={status} only={[chosen.id]} onChanged={onChanged} onReload={onReload} />
          )}
          </>}
          {/* Save is the Try again; an answer that fails the same way every time adds Restart keyloom (R8-03). */}
          {problem === null ? null : <FailureNote token={token} failure={problem} className="chat-inline-error" />}
          </div>
          <div className="provider-actions">
            <button type="button" className="button" onClick={close}>{locked === null ? "Cancel" : "Close"}</button>
            {/* Nothing to choose under a lock, so no choice to save. */}
            {status !== null && locked === null ? <button type="submit" className="button button-primary" disabled={saving}>Use for new conversations</button> : null}
          </div>
        </form>
        </div>, document.body
      )}
    </div>
  );
}
