import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { RemapperSetupResponse } from "../../src/api/system-remapper.ts";
import { FirstEditHint } from "../../src/web/onboarding/FirstEditHint.tsx";
import { ONBOARDING_DONE_KEY, OnboardingFinish, markOnboardingDone, shouldStartOnboarding } from "../../src/web/onboarding/OnboardingFinish.tsx";
import { OnboardingSteps } from "../../src/web/onboarding/OnboardingSteps.tsx";
import type { SyncApi } from "../../src/web/sync/useSync.ts";
import { answerReads, button, mount, press, setUpDom } from "../helpers/dom.tsx";

await setUpDom();

describe("onboarding state", () => {
  test("starts only after creating the very first layout when not already completed", () => {
    const map = new Map<string, string>();
    const store = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
    };
    expect(shouldStartOnboarding(0, store)).toBe(true);
    expect(shouldStartOnboarding(1, store)).toBe(false);
    markOnboardingDone(store);
    expect(map.get(ONBOARDING_DONE_KEY)).toBe("1");
    expect(shouldStartOnboarding(0, store)).toBe(false);
  });

  test("renders three-step indicator with current step marked", () => {
    const html = renderToStaticMarkup(<OnboardingSteps current={2} />);
    expect(html).toContain("Choose your keyboard");
    expect(html).toContain("Ready your setup");
    expect(html).toContain("Connect a model");
    expect(html).toContain('aria-current="step"');
  });
});

describe("OnboardingFinish", () => {
  const macStatus: RemapperSetupResponse = {
    platform: "darwin",
    canInstall: true,
    canDownload: true,
    install: { state: "idle", action: null, log: [], failure: null },
    kanata: { version: "1.12.0", wanted: "1.13.0", update: "brew", path: "/opt/homebrew/bin/kanata", copyVersion: null },
    driverVersion: "8.9.0",
    findings: [
      { code: "kanata_version", name: "kanata", status: "warn", detail: "1.12.0" },
      { code: "driver_mismatch", name: "driver", status: "fail", detail: "6.5.0" },
      { code: "permissions", name: "permissions", status: "unknown", detail: "unknown" },
      { code: "daemon_missing", name: "daemon", status: "fail", detail: "missing" },
      { code: "port_closed", name: "port", status: "fail", detail: "closed" },
    ],
  };

  const fakeSync = {
    token: "t",
    boards: [],
    remapperSetup: {
      status: async () => macStatus,
      installKanata: async () => ({ ok: true }),
      cancelInstall: async () => ({ ok: true }),
      startKanata: async () => ({ ok: true }),
      restartKanata: async () => ({ ok: true }),
      kanataLog: async () => ({ ok: true, lines: [] }),
      installDriver: async () => ({ ok: true }),
      openSettings: async () => ({ ok: true }),
    },
  } as unknown as SyncApi;

  test("shows MacBook kanata and driver update steps inline and advances to model step", async () => {
    answerReads({
      "/api/providers": {
        active: null,
        lockedBy: null,
        providers: [],
        keyStore: "keychain",
      },
    });
    let finished = false;
    await mount(
      <OnboardingFinish
        token="t"
        boardId="apple/macbook-ansi"
        boardName="MacBook"
        firmware="kanata"
        sync={fakeSync}
        onDone={() => { finished = true; }}
      />,
    );
    const text = document.body.textContent ?? "";
    expect(text).toContain("Ready your MacBook");
    expect(text).toContain("Update kanata");
    expect(text).toContain("Update driver to 8.9.0");
    await press("Continue to model setup");
    expect(document.body.textContent ?? "").toContain("Connect an AI model");
    await press("Open your keyboard");
    expect(finished).toBe(true);
  });

  test("a chosen provider with no key is not called ready, and Skip stays", async () => {
    answerReads({ "/api/providers": { active: { provider: "anthropic", model: "m", effort: "default" }, lockedBy: null, keyStore: "keychain", providers: [{ id: "anthropic", ready: false, credential: null, defaultModel: "m", installed: true, canInstall: false }] } });
    await mount(<OnboardingFinish token="t" boardId="apple/macbook-ansi" boardName="MacBook" firmware="kanata" sync={fakeSync} onDone={() => undefined} />);
    await press("Continue to model setup");
    expect(document.body.textContent ?? "").not.toContain("Model ready");
    expect(button("Skip for now")).toBeDefined();
  });

  test("FirstEditHint dismisses cleanly on click", async () => {
    window.localStorage.removeItem("keyloom:onboarding:hint-seen");
    await mount(<FirstEditHint show={true} />);
    expect(document.body.textContent ?? "").toContain("Click any key to change it");
    expect(button("Got it")).toBeDefined();
    await press("Got it");
    expect(button("Got it")).toBeUndefined();
  });
});
