import { CircleCheck } from "lucide-react";
import "./onboarding.css";

const STEPS = [
  { num: 1, label: "Keyboard" },
  { num: 2, label: "Tools" },
  { num: 3, label: "Model" },
] as const;

export function OnboardingSteps({ current, onBack, saving }: { current: 1; saving?: never; onBack?: never } | { current: 2 | 3; saving?: boolean; onBack: (step: 1 | 2) => void }) {
  return (
    <ol className="onboarding-steps" aria-label="Setup steps">
      {STEPS.map((step) => {
        const state = step.num < current ? "done" : step.num === current ? "current" : "upcoming";
        return (
          <li key={step.num} className="onboarding-step-item" data-state={state} aria-current={state === "current" ? "step" : undefined}>
            {state === "done" ? (
              <button type="button" className="onboarding-complete" disabled={saving} onClick={() => onBack?.(step.num === 1 ? 1 : 2)}>
                <CircleCheck size={16} aria-hidden="true" />{step.label}
              </button>
            ) : <>
              <span className="onboarding-step-num" aria-hidden="true">{step.num}</span>
              <span>{step.label}</span>
            </>}
          </li>
        );
      })}
    </ol>
  );
}
