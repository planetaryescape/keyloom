import { X } from "lucide-react";
import { useState } from "react";
import { ONBOARDING_HINT_KEY } from "./OnboardingFinish.tsx";
import "./onboarding.css";

function isHintSeen(): boolean {
  try {
    return typeof window !== "undefined" && window.localStorage.getItem(ONBOARDING_HINT_KEY) === "1";
  } catch {
    return true;
  }
}

export function FirstEditHint({ show, children }: { show: boolean; children?: string }) {
  const [dismissed, setDismissed] = useState<boolean>(() => isHintSeen());
  if (!show || dismissed) return children ?? null;

  const dismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(ONBOARDING_HINT_KEY, "1");
    } catch {
      // Ignore storage errors.
    }
  };

  return (
    <span className="onboarding-hint" role="status">
      <span>Click any key to change it, or press <kbd>{/^Mac/i.test(globalThis.navigator?.platform ?? "") ? "⌘K" : "Ctrl+K"}</kbd> to describe what you want.</span>
      <button type="button" className="onboarding-hint-close" onClick={dismiss}>
        <X size={13} aria-hidden="true" />
        Got it
      </button>
    </span>
  );
}
