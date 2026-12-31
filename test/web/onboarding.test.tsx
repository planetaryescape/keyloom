import { describe, expect, spyOn, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { RemapperSetupResponse } from "../../src/api/system-remapper.ts";
import { FirstEditHint } from "../../src/web/onboarding/FirstEditHint.tsx";
import { ONBOARDING_DONE_KEY, OnboardingFinish, markOnboardingDone, shouldStartOnboarding } from "../../src/web/onboarding/OnboardingFinish.tsx";
import { OnboardingSteps } from "../../src/web/onboarding/OnboardingSteps.tsx";
import type { SyncApi } from "../../src/web/sync/useSync.ts";
import { act, answerReads, button, mount, press, setUpDom, type } from "../helpers/dom.tsx";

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
    expect(html).toContain("Keyboard");
    expect(html).toContain("Tools");
    expect(html).toContain("Model");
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
      await press("Keyboard");
      await press("Set up a model");
      expect(document.body.textContent).toContain("Ctrl+K");
      expect(document.body.textContent).toContain("Corne Choc Pro BT · Travel");
      await press("Keyboard");
      expect(back).toBe(4);
      await press("Tools");
      expect(document.body.textContent).toContain("Your layout is ready");
    } finally {
      Reflect.deleteProperty(globalThis, "__TAURI_INTERNALS__");
      if (previous) Object.defineProperty(navigator, "platform", previous);
      else Reflect.deleteProperty(navigator, "platform");
    }
  });

  test("a layout-only keyboard skips build checks and opens the editor without a model", async () => {
    answerReads({ "/api/chat/provider": providerResponse(false) });
    const requests = spyOn(globalThis, "fetch");
    let finished = false;
    try {
      await mount(<OnboardingFinish token="t" boardId="custom/pad" boardName="Pad" layoutName="Daily" layoutOnly firmware="qmk"
        sync={fakeSync} onDone={() => { finished = true; }} onBack={() => {}} />);
      expect(document.body.textContent).toContain("edit and export");
      expect(document.body.textContent).not.toContain("Docker");
      await press("Open editor");
      expect(finished).toBe(true);
      expect(requests.mock.calls.some(([url, init]) => url === "/api/system/docker" || init?.method === "POST")).toBe(false);
    } finally {
      requests.mockRestore();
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
    await press("Set up a model");
    expect(document.body.textContent ?? "").toContain("Connect a model");
    expect(document.querySelector<HTMLInputElement>(".provider-choice input:checked")?.value).toBe("anthropic");
    expect(document.querySelector<HTMLInputElement>(".provider-model input")?.value).toBe("claude-sonnet-4-6");
    expect(document.body.textContent ?? "").not.toContain("Could not check available models");
    await press("Save and open");
    expect(finished).toBe(true);
  });

  test("a chosen provider with no key is not called ready, renders the picker, and Skip stays", async () => {
    answerReads({ "/api/chat/provider": providerResponse(false) });
    await mount(<OnboardingFinish token="t" boardId="apple/macbook-ansi" boardName="MacBook" layoutName="Typing" onBack={() => {}} firmware="kanata" sync={fakeSync} onDone={() => undefined} />);
    await press("Set up a model");
    const text = document.body.textContent ?? "";
    expect(text).not.toContain("Could not check available models");
    expect(text).not.toContain("Model ready");
    expect(text).toContain("Anthropic");
    expect(document.querySelector<HTMLInputElement>(".provider-model input")?.value).toBe("claude-sonnet-4-6");
    expect(button("Change")).toBeDefined();
    expect(button("Skip for now")).toBeDefined();
  });

  test("an existing ChatGPT login still offers providers, model IDs and an optional backup", async () => {
    const sample = providerResponse(false).providers[0]!;
    const codex = { ...sample, id: "codex", ready: true, codexAuth: "chatgpt", defaultModel: "codex-model" };
    const openai = { ...sample, id: "openai", endpoint: "https://api.openai.com/v1", defaultModel: "hosted" };
    const status = { ...providerResponse(false), active: { provider: "codex", model: "codex-model", effort: "default" }, providers: [sample, codex, openai] };
    answerReads({ "/api/chat/provider": status, "/api/chat/provider/models": { models: ["codex-model", "another-model"] } });
    let finished = false;
    await mount(<OnboardingFinish token="t" boardId="apple/macbook-ansi" boardName="MacBook" layoutName="Typing" onBack={() => {}} firmware="kanata" sync={fakeSync} onDone={() => { finished = true; }} />);
    await press("Set up a model");
    expect(document.body.textContent).toContain("ChatGPT via Codex");
    expect(document.body.textContent).toContain("Signed in");
    expect(document.body.textContent).toContain("another-model");
    expect(document.body.textContent).toContain("OpenAI compatible");
    await act(() => document.querySelector<HTMLInputElement>("input[value=openai]")!.click());
    await type("input[type=password]", "synthetic-key");
    await type("input[type=url]", "http://localhost:11434/v1");
    expect(document.querySelector<HTMLInputElement>("input[type=password]")!.value).toBe("");
    expect(button("Save and open")?.disabled).toBe(true);
    const backup = document.querySelector<HTMLSelectElement>("select")!;
    expect(backup.value).toBe("");
    await act(() => {
      backup.value = "codex";
      backup.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await type(".model-label + input", "my-model");
    expect(button("Save and open")?.disabled).toBe(false);
    await press("Back");
    expect(document.activeElement?.textContent).toBe("Your layout is ready");
    await press("Set up a model");
    expect(document.querySelector<HTMLInputElement>("input[type=url]")!.value).toBe("http://localhost:11434/v1");
    expect(document.querySelector<HTMLInputElement>(".model-label + input")!.value).toBe("my-model");
    expect(document.querySelector<HTMLSelectElement>("select")!.value).toBe("codex");
    answerReads({ "/api/chat/provider": { ...status, active: { ...status.active, provider: "openai", model: "my-model" }, providers: [codex, { ...openai, ready: true }] } });
    const requests = spyOn(globalThis, "fetch");
    try {
      await press("Save and open");
      const sent = requests.mock.calls.filter(([url, init]) => url === "/api/chat/provider" && init?.method === "POST")
        .map(([, init]) => JSON.parse(String(init?.body)));
      expect(sent).toEqual([{ provider: "openai", endpoint: "http://localhost:11434/v1", model: "my-model", backup: "codex" }]);
      expect(finished).toBe(true);
    } finally {
      requests.mockRestore();
    }
  });

  test("an installed but signed-out Codex offers ChatGPT sign-in and lets someone skip", async () => {
    const sample = providerResponse(false);
    const codex = { ...sample.providers[0], id: "codex" };
    answerReads({ "/api/chat/provider": { ...sample, active: null, providers: [...sample.providers, codex] } });
    let finished = false;
    await mount(<OnboardingFinish token="t" boardId="apple/macbook-ansi" boardName="MacBook" layoutName="Typing" onBack={() => {}} firmware="kanata" sync={fakeSync} onDone={() => { finished = true; }} />);
    await press("Set up a model");
    expect(button("Sign in with ChatGPT")).toBeDefined();
    await press("Skip for now");
    expect(finished).toBe(true);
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
