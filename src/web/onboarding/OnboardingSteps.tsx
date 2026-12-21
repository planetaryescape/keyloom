import { CircleCheck } from "lucide-react";
import "./onboarding.css";

const STEPS = [
  { num: 1, label: "Choose your keyboard" },
  { num: 2, label: "Ready your setup" },
  { num: 3, label: "Connect a model" },
] as const;

export function OnboardingSteps({ current }: { current: 1 | 2 | 3 }) {
  return (
    <ol className="onboarding-steps" aria-label="Setup steps">
      {STEPS.map((step) => {
        const state = step.num < current ? "done" : step.num === current ? "current" : "upcoming";
        return (
          <li key={step.num} className="onboarding-step-item" data-state={state} aria-current={state === "current" ? "step" : undefined}>
            {state === "done" ? (
              <CircleCheck size={16} aria-hidden="true" />
            ) : (
              <span className="onboarding-step-num" aria-hidden="true">{step.num}</span>
            )}
            <span>{step.label}</span>
          </li>
        );
      })}
    </ol>
  );
}
