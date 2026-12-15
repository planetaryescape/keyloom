import "./case-finish.css";

export function CaseFinish({ id }: { id: string }) {
  return (
    <>
      <linearGradient id={`${id}-edge`}>
        <stop className="mat-base-end" />
        <stop offset="0.1" className="mat-base-mid" />
        <stop offset="0.46" className="mat-base-glint" />
        <stop offset="0.78" className="mat-base-mid" />
        <stop offset="1" className="mat-base-end" />
      </linearGradient>
      <linearGradient id={`${id}-bevel`} x1="0.36" y1="0" x2="0.56" y2="1">
        <stop stopColor="white" stopOpacity="0.18" />
        <stop offset="0.19" stopColor="white" stopOpacity="0.06" />
        <stop offset="0.48" stopColor="#090d19" stopOpacity="0.05" />
        <stop offset="0.92" stopColor="#0a1127" stopOpacity="0.09" />
        <stop offset="1" stopColor="#040717" stopOpacity="0.18" />
      </linearGradient>
    </>
  );
}
