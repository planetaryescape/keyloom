import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { LabPassage } from "../../api/lab.ts";
import type { Lab } from "./useLab.ts";
import type { Pair } from "./usePracticeKeys.ts";
import { practiceProgress, practicePrompt } from "./practice-prompt.ts";
import { clock } from "./lab-words.ts";

const AUTO_STOP_TEXT_MS = 350;
const AUTO_STOP_HOLD_MS = 450;

function TypingLine({ runs, rest }: { runs: readonly { text: string; missed: boolean }[]; rest: string }) {
  const passage = useRef<HTMLParagraphElement>(null);
  const caret = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const line = passage.current;
    const mark = caret.current;
    if (!line || !mark) return;
    const follow = () => {
      const height = parseFloat(getComputedStyle(line).lineHeight);
      line.scrollTop = Math.max(0, Math.floor(mark.offsetTop / height) - 1) * height;
    };
    follow();
    if (typeof ResizeObserver === "undefined") return;
    const resize = new ResizeObserver(follow);
    resize.observe(line);
    return () => resize.disconnect();
  }, [rest]);

  return (
    <p ref={passage} className="lab-passage" aria-hidden="true">
      <span className="lab-passage-done">
        {runs.map((run, i) => run.missed ? <span key={i} className="lab-mismatch">{run.text}</span> : run.text)}
      </span>
      <span ref={caret} className="lab-caret" />
      {rest || <span className="lab-end"> Finished. Reading your typing…</span>}
    </p>
  );
}

function Timer({ startedAt }: { startedAt: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(t);
  }, []);
  return <span className="lab-timer" role="timer">{clock(Math.max(0, now - startedAt))}</span>;
}

export function Listening({ lab, boardName, startedAt, passage, onType, onPrompt }: {
  lab: Lab; boardName: string; startedAt: number; passage: LabPassage; onType: (ch: string) => void; onPrompt: ((pair: Pair) => () => void) | undefined;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const stopped = useRef(false);
  const description = useId();
  const [typed, setTyped] = useState("");
  const { holds, text } = useMemo(() => practicePrompt(passage), [passage]);
  const [step, setStep] = useState({ index: 0, offset: 0 });
  const hold = holds[step.index];
  const progress = useMemo(() => (text ? practiceProgress(text, typed.slice(step.offset)) : null), [text, typed, step.offset]);
  const finished = !hold && (text.length > 0 ? progress?.rest === "" : holds.length > 0);
  const advance = () => setStep({ index: step.index + 1, offset: input.current?.value.length ?? 0 });
  const target = (e: KeyboardEvent<HTMLTextAreaElement>) => hold && (
    e.key.toLowerCase() === hold.then || e.code === "Key" + hold.then.toUpperCase()
  );

  const stop = lab.stop;
  const finishWith = (value: string) => {
    if (stopped.current) return;
    stopped.current = true;
    void stop(value);
  };
  useLayoutEffect(() => {
    const field = input.current;
    if (!field) return;
    field.focus();
    const leave = () => finishWith(field.value);
    const hidden = () => { if (document.hidden) leave(); };
    window.addEventListener("blur", leave);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("blur", leave);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [stop]);
  useEffect(() => {
    if (!finished) return;
    const delay = text.length > 0 ? AUTO_STOP_TEXT_MS : AUTO_STOP_HOLD_MS;
    const timer = window.setTimeout(() => {
      finishWith(input.current?.value ?? typed);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [finished, typed, text.length, stop]);
  useLayoutEffect(() => hold && onPrompt?.(hold), [hold, onPrompt]);
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      stopped.current = true;
      void lab.cancel();
      return;
    }
    if (finished && e.key === "Enter") {
      e.preventDefault();
      finishWith(input.current?.value ?? typed);
      return;
    }
    if (e.nativeEvent.isComposing || e.repeat) return;
    if (target(e) && (e.metaKey || e.ctrlKey || e.altKey)) e.preventDefault();
    if (e.key.length === 1) onType(e.key.toLowerCase());
  };
  return (
    <div className="lab-listening">
      <h1 className="sr-only">Typing lab on your {boardName}</h1>
      <div className="lab-pill-row">
        <div className="lab-pill">
          <i className="lab-rec" aria-hidden="true" />
          <span role="status">Listening to your {boardName}</span>
          <Timer startedAt={startedAt} />
          <span className="lab-sep">Esc to discard</span>
          <button type="button" className="lab-stop" onMouseDown={(e) => e.preventDefault()} onClick={() => finishWith(typed)}>Stop</button>
        </div>
      </div>
      {hold ? (
        <div className="lab-instruction">
          <div id={description} role="status">
            <span className="lab-step">Pair {step.index + 1} of {holds.length}</span>
            Hold <kbd>{hold.key.toUpperCase()}</kbd> and tap <kbd>{hold.then.toUpperCase()}</kbd>. Release both.
          </div>
          <button type="button" className="button" onMouseDown={(e) => e.preventDefault()} onClick={advance}>Skip pair</button>
        </div>
      ) : (
        <>
          <span className="sr-only" id={description}>{text || "Finished. Reading your typing…"}</span>
          {progress ? <TypingLine runs={progress.runs} rest={progress.rest} /> : <p className="lab-instruction" role="status">Finished. Reading your typing…</p>}
        </>
      )}
      <textarea
        ref={input}
        className="lab-typing"
        aria-label="Type the passage"
        aria-describedby={description}
        value={typed}
        spellCheck={false}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        maxLength={40_000}
        onChange={(e) => setTyped(e.target.value)}
        onKeyDown={onKey}
        onKeyUp={(e) => { if (target(e) && !e.nativeEvent.isComposing) advance(); }}
        onBlur={(e) => finishWith(e.currentTarget.value)}
      />
    </div>
  );
}
