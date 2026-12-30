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
    const html = renderToStaticMarkup(<OnboardingSteps current={2} onBack={() => {}} />);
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
    kanata: { version: "1.13.0", wanted: "1.13.0", update: null, path: "/opt/homebrew/bin/kanata", copyVersion: null },
    driverVersion: "8.9.0",
    findings: [
      { code: "kanata_version", name: "kanata", status: "ok", detail: "1.13.0" },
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

  const providerResponse = (ready: boolean) => ({
    active: { provider: "anthropic" as const, model: "claude-sonnet-4-6", effort: "default" as const },
    lockedBy: null,
    keyStore: "keychain" as const,
    providers: [{
      id: "anthropic" as const,
      label: "Anthropic",
      ready,
      credential: ready ? { source: "keychain" as const, last4: "1234" } : null,
      defaultModel: "claude-sonnet-4-6",
      installed: true,
      canInstall: false,
      setup: "Paste an Anthropic API key.",
      command: "keyloom provider key set anthropic",
    }],
  });

  test("the guide shows the selection, returns to step one and reserves the menu bar tip for Mac desktop", async () => {
    answerReads({
      "/api/chat/provider": providerResponse(true),
      "/api/system/docker": { ok: true, version: "1", engine: "Docker", autoStart: false },
    });
    const previous = Object.getOwnPropertyDescriptor(navigator, "platform");
    const choosePlatform = (value: string) => Object.defineProperty(navigator, "platform", { configurable: true, value });
    let back = 0;
    const guide = () => <OnboardingFinish token="t" boardId="keebart/corne-choc-pro-bt" boardName="Corne Choc Pro BT"
      layoutName="Travel" onBack={() => { back++; }} firmware="zmk" sync={fakeSync} onDone={() => {}} />;
    try {
      choosePlatform("MacIntel");
      const page = await mount(guide());
      expect(document.body.textContent).not.toContain("macOS menu bar");
      Object.defineProperty(globalThis, "__TAURI_INTERNALS__", { configurable: true, value: {} });
      await page.render(guide());
      expect(document.body.textContent).toContain("macOS menu bar");
      choosePlatform("Linux x86_64");
      await page.render(guide());
      expect(document.body.textContent).not.toContain("macOS menu bar");
      expect(document.body.textContent).toContain("Docker is running.");
      expect(document.body.textContent).toContain("Corne Choc Pro BT · Travel");
      await press("Change");
      await press("Back");
      await press("Choose your keyboard");
      await press("Continue to model setup");
      expect(document.body.textContent).toContain("Ctrl+K");
      expect(document.body.textContent).toContain("Corne Choc Pro BT · Travel");
      await press("Choose your keyboard");
      expect(back).toBe(4);
      await press("Ready your setup");
      expect(document.body.textContent).toContain("Step 2 of 3");
    } finally {
      Reflect.deleteProperty(globalThis, "__TAURI_INTERNALS__");
      if (previous) Object.defineProperty(navigator, "platform", previous);
      else Reflect.deleteProperty(navigator, "platform");
    }
  });

  test("shows MacBook driver update step inline and advances to model step", async () => {
    answerReads({
      "/api/chat/provider": providerResponse(true),
    });
    let finished = false;
    await mount(
      <OnboardingFinish
        token="t"
        boardId="apple/macbook-ansi"
        boardName="MacBook" layoutName="Typing" onBack={() => {}}
        firmware="kanata"
        sync={fakeSync}
        onDone={() => { finished = true; }}
      />,
    );
    const text = document.body.textContent ?? "";
    expect(text).toContain("MacBook · Typing");
    expect(text).toContain("Update driver to 8.9.0");
    await press("Continue to model setup");
    expect(document.body.textContent ?? "").toContain("Connect a model");
    expect(document.body.textContent ?? "").toContain("Model ready: anthropic");
    expect(document.body.textContent ?? "").not.toContain("Could not check available models");
    await press("Open your keyboard");
    expect(finished).toBe(true);
  });

  test("a chosen provider with no key is not called ready, renders the picker, and Skip stays", async () => {
    answerReads({ "/api/chat/provider": providerResponse(false) });
    await mount(<OnboardingFinish token="t" boardId="apple/macbook-ansi" boardName="MacBook" layoutName="Typing" onBack={() => {}} firmware="kanata" sync={fakeSync} onDone={() => undefined} />);
    await press("Continue to model setup");
    const text = document.body.textContent ?? "";
    expect(text).not.toContain("Could not check available models");
    expect(text).not.toContain("Model ready");
    expect(text).toContain("Anthropic");
    expect(text).toContain("claude-sonnet-4-6");
    expect(button("Change")).toBeDefined();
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
