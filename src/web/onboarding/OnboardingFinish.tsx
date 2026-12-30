import { ArrowLeft, ArrowRight, CircleCheck, LoaderCircle, MessageSquare, Terminal, Wrench } from "lucide-react";
import { useEffect, useState } from "react";
import type { BoardChoice } from "../../api/http.ts";
import type { DockerReadinessResponse } from "../../api/system.ts";
import { ProviderPicker } from "../chat/ProviderPicker.tsx";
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

export function OnboardingFinish({ token, boardId, boardName, layoutName, firmware, sync, onBack, onDone }: {
  token: string;
  boardId: string;
  boardName: string;
  layoutName: string;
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
  const mac = /^Mac/i.test(globalThis.navigator?.platform ?? "");
  const active = provider.status?.active;
  const modelReady = active != null && provider.status?.providers.some((p) => p.id === active.provider && p.ready) === true;
  const [choosing, setChoosing] = useState(false);
  useEffect(() => {
    if (provider.status !== null && !modelReady) setChoosing(true);
  }, [provider.status, modelReady]);

  useEffect(() => {
    if (firmware === "kanata") return;
    const controller = new AbortController();
    setDocker("loading");
    void fetchDockerReadiness(token, controller.signal)
      .then((res) => { if (!controller.signal.aborted) setDocker(res); })
      .catch(() => { if (!controller.signal.aborted) setDocker(null); });
    return () => controller.abort();
  }, [token, firmware]);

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
      <OnboardingSteps current={step} onBack={(target) => target === 1 ? onBack() : setStep(2)} />
      <div className="onboarding-selection">
        <span><b>{boardName}</b> · {layoutName}</span>
        <button className="sheet-action" type="button" onClick={onBack}>Change</button>
      </div>
      <section className="onboarding-finish-card" aria-label={step === 2 ? "Ready your setup" : "Connect a model"}>
        {step === 2 ? (
          <>
            <header className="onboarding-finish-head">
              <div>
                <p className="onboarding-finish-eyebrow"><Wrench size={13} aria-hidden="true" />Step 2 of 3</p>
                <h1>Ready your setup</h1>
                <p className="onboarding-finish-lead">
                  {firmware === "kanata"
                    ? "Your layout is ready to edit. Finish these macOS steps when you want your MacBook keyboard to run it."
                    : "You can edit your layout now. You only need Docker to build firmware."}
                </p>
              </div>
            </header>

            <div className="onboarding-finish-section">
              {firmware === "kanata" ? (
                <RemapperSetup sync={sync} boardId={boardId} mode="setup" />
              ) : docker === "loading" ? (
                <p className="onboarding-status-row" role="status">
                  <LoaderCircle size={15} className="spin" aria-hidden="true" />
                  <span>Checking Docker for firmware builds…</span>
                </p>
              ) : docker === null ? (
                <p className="onboarding-status-row">
                  <span>You can start editing right away. Open Build and flash later to check Docker and flashing tools.</span>
                </p>
              ) : docker.ok ? (
                <div className="onboarding-status-row">
                  <CircleCheck size={16} className="onboarding-status-ok" aria-hidden="true" />
                  <div className="onboarding-status-body">
                    <p>{docker.engine} is running.</p>
                    <p>keyloom can build firmware for your {boardName} right away.</p>
                  </div>
                </div>
              ) : (
                <div className="onboarding-status-row">
                  <div className="onboarding-status-body">
                    <p>{docker.problem === "not-installed" ? "Docker is not installed yet." : "Docker is not ready yet."}</p>
                    <p>{docker.reason}</p>
                    {dockerMessage ? <p role="alert">{dockerMessage}</p> : null}
                    {docker.canStart ? (
                      <div className="onboarding-status-actions">
                        <button type="button" className="button" disabled={startingDocker} onClick={() => void handleStartDocker()}>
                          {startingDocker ? <LoaderCircle size={14} className="spin" aria-hidden="true" /> : null}
                          Start Docker
                        </button>
                      </div>
                    ) : null}
                  </div>
                </div>
              )}
            </div>

            {mac && inDesktopApp() ? (
              <div className="onboarding-desktop-tip">
                <Terminal size={15} aria-hidden="true" />
                <span>In the macOS menu bar, choose Install command-line tool to link the keyloom terminal command to this app.</span>
              </div>
            ) : null}

            <footer className="onboarding-finish-foot">
              <button type="button" className="sheet-action" onClick={onBack}><ArrowLeft size={14} aria-hidden="true" />Back</button>
              <div className="onboarding-finish-foot-actions">
                <button type="button" className="sheet-action" onClick={finish}>Skip to editor</button>
                <button type="button" className="bar-apply" onClick={() => setStep(3)}>
                  Continue to model setup
                  <ArrowRight size={14} aria-hidden="true" />
                </button>
              </div>
            </footer>
          </>
        ) : (
          <>
            <header className="onboarding-finish-head">
              <div>
                <p className="onboarding-finish-eyebrow"><MessageSquare size={13} aria-hidden="true" />Step 3 of 3 · Optional</p>
                <h1>Connect a model</h1>
                <p className="onboarding-finish-lead">
                  Describe layout frustrations in plain words and preview validated changes on the keys. You can skip this and edit every key by hand.
                </p>
              </div>
            </header>

            <div className="onboarding-finish-section">
              {provider.status && !provider.failed ? (
                <>
                  {active != null && modelReady ? (
                    <div className="onboarding-status-row">
                      <CircleCheck size={16} className="onboarding-status-ok" aria-hidden="true" />
                      <div className="onboarding-status-body">
                        <p>Model ready: {active.provider} ({active.model}).</p>
                        <p>Press {mac ? "⌘K" : "Ctrl+K"} anywhere in the editor to ask for layout changes, or switch models in Settings.</p>
                      </div>
                    </div>
                  ) : null}
                  {choosing || !modelReady ? (
                    <ProviderPicker token={token} status={provider.status} pinned={null} onChanged={provider.replace} onReload={provider.reload} />
                  ) : null}
                </>
              ) : provider.failed ? (
                <button type="button" className="link-button" onClick={() => provider.reload()}>Could not check available models. Try again</button>
              ) : (
                <p className="onboarding-status-row" role="status">
                  <LoaderCircle size={15} className="spin" aria-hidden="true" />
                  <span>Checking available models…</span>
                </p>
              )}
            </div>

            <footer className="onboarding-finish-foot">
              <button type="button" className="sheet-action" onClick={() => setStep(2)}>
                <ArrowLeft size={14} aria-hidden="true" />
                Back
              </button>
              <div className="onboarding-finish-foot-actions">
                {modelReady ? null : (
                  <button type="button" className="sheet-action" onClick={finish}>Skip for now</button>
                )}
                <button type="button" className="bar-apply" onClick={finish}>
                  Open your keyboard
                  <ArrowRight size={14} aria-hidden="true" />
                </button>
              </div>
            </footer>
          </>
        )}
      </section>
    </div>
  );
}
