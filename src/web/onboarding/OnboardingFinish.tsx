import { ArrowLeft, ArrowRight, CircleCheck, LoaderCircle, MessageSquare, Terminal, Wrench } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { BoardChoice, ChatProviderChoice } from "../../api/http.ts";
import type { DockerReadinessResponse } from "../../api/system.ts";
import { ProviderForm } from "../chat/ProviderForm.tsx";
import { useProviderStatus } from "../chat/useProviderStatus.ts";
import { inDesktopApp } from "../shell/server-gone.ts";
import { RemapperSetup } from "../sync/RemapperSetup.tsx";
import type { SyncApi } from "../sync/useSync.ts";
import { fetchDockerReadiness, startDockerEngine } from "../system.ts";
import { OnboardingSteps } from "./OnboardingSteps.tsx";
import "./onboarding.css";

export const ONBOARDING_DONE_KEY = "keyloom:onboarding:done";
export const ONBOARDING_HINT_KEY = "keyloom:onboarding:hint-seen";

export function shouldStartOnboarding(previousLayoutCount: number, storage?: Pick<Storage, "getItem"> | null): boolean {
  if (previousLayoutCount !== 0) return false;
  try {
    const store = storage === undefined ? (typeof window !== "undefined" ? window.localStorage : null) : storage;
    return store?.getItem(ONBOARDING_DONE_KEY) !== "1";
  } catch {
    return true;
  }
}

export function markOnboardingDone(storage?: Pick<Storage, "setItem"> | null): void {
  try {
    const store = storage === undefined ? (typeof window !== "undefined" ? window.localStorage : null) : storage;
    store?.setItem(ONBOARDING_DONE_KEY, "1");
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

export function OnboardingFinish({ token, boardId, boardName, layoutName, firmware, layoutOnly, sync, onBack, onDone, draft, onDraft }: {
  token: string;
  boardId: string;
  boardName: string;
  layoutName: string;
  layoutOnly?: boolean;
  draft?: ChatProviderChoice | null;
  onDraft?: (choice: ChatProviderChoice) => void;
  onBack: () => void;
  firmware: BoardChoice["firmware"];
  sync: SyncApi;
  onDone: () => void;
}) {
  const [step, setStep] = useState<2 | 3>(2);
  const [docker, setDocker] = useState<DockerReadinessResponse | null | "loading">("loading");
  const [startingDocker, setStartingDocker] = useState(false);
  const [dockerMessage, setDockerMessage] = useState<string | null>(null);
  const provider = useProviderStatus(token);
  const [saving, setSaving] = useState(false);
  const [localDraft, setLocalDraft] = useState<ChatProviderChoice | null>(null);
  const [attempt, setAttempt] = useState(0);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { title.current?.focus(); }, [step]);
  const mac = /^Mac/i.test(globalThis.navigator?.platform ?? "");
  useEffect(() => {
    if (firmware === "kanata" || layoutOnly) return;
    const controller = new AbortController();
    setDocker("loading");
    setDockerMessage(null);
    void fetchDockerReadiness(token, controller.signal)
      .then((res) => { if (!controller.signal.aborted) setDocker(res); })
      .catch(() => { if (!controller.signal.aborted) setDocker(null); });
    return () => controller.abort();
  }, [token, firmware, layoutOnly, attempt]);

  const checkDocker = () => {
    title.current?.focus();
    setAttempt(n => n + 1);
  };

  const finish = () => {
    markOnboardingDone();
    onDone();
  };

  const handleStartDocker = async () => {
    setStartingDocker(true);
    setDockerMessage(null);
    try {
      const res = await startDockerEngine(token);
      if (res.ok) {
        setDocker(await fetchDockerReadiness(token));
      } else {
        setDockerMessage(res.reason);
      }
    } catch (err) {
      setDockerMessage(err instanceof Error ? err.message : "Could not start Docker.");
    } finally {
      setStartingDocker(false);
    }
  };

  return (
    <div className="onboarding-finish-wrap">
      <OnboardingSteps current={step} saving={saving} onBack={(target) => target === 1 ? onBack() : setStep(2)} />
      <div className="onboarding-selection">
        <span><b>{boardName}</b> · {layoutName}</span>
        <button className="sheet-action" type="button" disabled={saving} onClick={onBack}>Change</button>
      </div>
      <section className="onboarding-finish-card" aria-label={step === 2 ? "Your layout is ready" : "Connect a model"}>
        {step === 2 ? (
          <>
            <header className="onboarding-finish-head">
              <div>
                <p className="onboarding-finish-eyebrow"><Wrench size={13} aria-hidden="true" />Optional tools</p>
                <h1 ref={title} tabIndex={-1}>Your layout is ready</h1>
                <p className="onboarding-finish-lead">
                  {firmware === "kanata"
                    ? "You can edit now. Set up Kanata to use this layout on a MacBook."
                    : layoutOnly ? "You can edit and export this layout. Use your QMK or ZMK project to build firmware."
                    : "Open the editor to try your layout. You only need Docker if you decide to build firmware."}
                </p>
              </div>
            </header>

            {layoutOnly ? null : <div className="onboarding-finish-section">
              {firmware === "kanata" ? (
                <RemapperSetup sync={sync} boardId={boardId} mode="setup" />
              ) : docker === "loading" ? (
                <p className="onboarding-status-row" role="status">
                  <LoaderCircle size={15} className="spin" aria-hidden="true" />
                  <span>Checking Docker for firmware builds…</span>
                </p>
              ) : docker === null ? (
                <p className="onboarding-status-row">
                  <span role="alert">Keyloom couldn’t check Docker.</span>
                  <button type="button" className="sheet-action" onClick={checkDocker}>Try again</button>
                </p>
              ) : docker.ok ? (
                <div className="onboarding-status-row">
                  <CircleCheck size={16} className="onboarding-status-ok" aria-hidden="true" />
                  <div className="onboarding-status-body">
                    <p>{docker.engine} is running.</p>
                  </div>
                </div>
              ) : (
                <div className="onboarding-status-row">
                  <div className="onboarding-status-body">
                    <p>{docker.problem === "not-installed" ? "Docker is not installed yet." : "Docker is not ready yet."}</p>
                    <p>{docker.reason}</p>
                    {dockerMessage ? <p role="alert">{dockerMessage}</p> : null}
                    <div className="onboarding-status-actions">
                      {docker.canStart ? (
                        <button type="button" className="button" disabled={startingDocker} onClick={() => void handleStartDocker()}>
                          {startingDocker ? <LoaderCircle size={14} className="spin" aria-hidden="true" /> : null}
                          Start Docker
                        </button>
                      ) : null}
                      <button type="button" className="sheet-action" disabled={startingDocker} onClick={checkDocker}>Check again</button>
                    </div>
                  </div>
                </div>
              )}
            </div>}

            {mac && inDesktopApp() ? (
              <div className="onboarding-desktop-tip">
                <Terminal size={15} aria-hidden="true" />
                <span>In the macOS menu bar, choose Install command-line tool to link the keyloom terminal command to this app.</span>
              </div>
            ) : null}

            <footer className="onboarding-finish-foot">
              <button type="button" className="sheet-action" onClick={onBack}><ArrowLeft size={14} aria-hidden="true" />Back</button>
              <div className="onboarding-finish-foot-actions">
                <button type="button" className="sheet-action" onClick={() => setStep(3)}>Set up a model</button>
                <button type="button" className="bar-apply" onClick={finish}>
                  Open editor
                  <ArrowRight size={14} aria-hidden="true" />
                </button>
              </div>
            </footer>
          </>
        ) : (
          <>
            <header className="onboarding-finish-head">
              <div>
                <p className="onboarding-finish-eyebrow"><MessageSquare size={13} aria-hidden="true" />Optional</p>
                <h1 ref={title} tabIndex={-1}>Connect a model</h1>
                <p className="onboarding-finish-lead">
                  Choose a provider for layout questions ({mac ? "⌘K" : "Ctrl+K"}). You can change this in the editor.
                </p>
              </div>
              <button type="button" className="sheet-action" disabled={saving} onClick={finish}>Skip for now</button>
            </header>

            {provider.status && !provider.failed ? (
              <ProviderForm token={token} status={provider.status} saving={saving} setSaving={setSaving} onChanged={provider.replace} onReload={provider.reload}
                guide={{ back: () => setStep(2), finish, draft: draft ?? localDraft, onDraft: onDraft ?? setLocalDraft }} />
            ) : (
              <>
                <div className="onboarding-finish-section">
                  {provider.failed ? (
                    <p role="alert">Keyloom couldn’t check available models. <button type="button" className="link-button" disabled={provider.reading} onClick={() => { title.current?.focus(); provider.reload(); }}>Try again</button></p>
                  ) : (
                    <p className="onboarding-status-row" role="status">
                      <LoaderCircle size={15} className="spin" aria-hidden="true" />
                      <span>Checking available models…</span>
                    </p>
                  )}
                </div>
                <footer className="onboarding-finish-foot">
                  <button type="button" className="sheet-action" onClick={() => setStep(2)}><ArrowLeft size={14} aria-hidden="true" />Back</button>
                </footer>
              </>
            )}
          </>
        )}
      </section>
    </div>
  );
}
