import { ArrowLeft, Keyboard, RefreshCw, Search, Upload, Usb } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { BoardChoice } from "../../api/http.ts";
import type { DetectedKeyboard } from "../../api/detected-keyboards.ts";
import { CollectionResponseSchema, type CollectionKeyboard } from "../../api/keyboards.ts";
import { request } from "../api-write.ts";
import type { SyncApi } from "../sync/useSync.ts";
import { ImportScreen } from "../import/ImportScreen.tsx";
import { type CardMemory, keyboardKey, useNewKeyboard } from "./useNewKeyboard.ts";
import { CONTRIBUTION_GUIDE, searchNote } from "./search-words.ts";
import { NewKeyboardCard } from "./NewKeyboardCard.tsx";
import { SearchFailed } from "./SearchFailed.tsx";
import { SetupCard } from "./SetupCard.tsx";
import { FlowProblem } from "./FlowProblem.tsx";
import { NewBoardPanel, type PutSource } from "./NewBoardPanel.tsx";
import { NewBoardKeyboard, newBoardHalf } from "./NewBoardKeyboard.tsx";
import { Silhouette } from "../keyboard/Silhouette.tsx";
import { PHONE, useMediaQuery } from "../shell/useMediaQuery.ts";
import { isOnePiece } from "../../boards/one-piece.ts";
import { KeyboardGuide, matchingModels } from "./KeyboardGuide.tsx";
import { catalogueNote, type BoardsRead } from "./catalogue-words.ts";
import { welcomeLead } from "./onboarding-words.ts";
import { RetryOrRestart } from "../shell/UnexpectedWayOut.tsx";
import { type PageFailure, pageFailure, wayOutFor } from "../shell/unexpected.ts";
import { shouldStartOnboarding } from "../onboarding/OnboardingFinish.tsx";
import { OnboardingSteps } from "../onboarding/OnboardingSteps.tsx";
import { LocalBoardImport } from "./LocalBoardImport.tsx";
import "./collection.css";

function focusWelcome(title: HTMLHeadingElement | null) {
  if (title && document.activeElement === document.body) title.focus({ preventScroll: true });
}

function SavedLayout({ sources, selected, resume }: {
  sources: readonly PutSource[]; selected: string; resume: (id: string) => void;
}) {
  const [choice, setChoice] = useState<string | null>(null);
  const current = sources.find(source => source.id === (choice ?? selected)) ?? sources[0];
  if (!current) return null;
  return (
    <div className="onboarding-selection">
      {sources.length === 1 ? <span><b>{current.boardName}</b> · {current.name} · Selected</span> : (
        <select aria-label="Saved layout" value={current.id} onChange={event => setChoice(event.target.value)}>
          {sources.map(source => <option key={source.id} value={source.id}>{source.boardName} · {source.name}</option>)}
        </select>
      )}
      <button className="button" type="button" onClick={() => resume(current.id)}>Continue</button>
    </div>
  );
}

export function KeyboardWelcome({ token, guide, choices, boardsRead = "ready", boardsFailure = null, onRetryBoards, onBoardAdded, setup = null, onSetupOpened, sync, sources, onMade, onManage, onBack, collectionVersion = 0, cardMemory, onImportHold }: {
  token: string; choices: readonly BoardChoice[];
  guide?: { id: string; resume: (id: string) => void } | undefined;
  /** Where the read of `choices` stands (R6-04): the list says it is reading, or that it couldn't, with Try again. */
  boardsRead?: BoardsRead; onRetryBoards?: () => void;
  /** Why the read of `choices` failed, so its code picks Restart keyloom where a second read fails the same way (R9-05). */
  boardsFailure?: PageFailure | null;
  /** A keyboard was just added: `choices` is read again, so one left with Later is in the list below (R8-06). */
  onBoardAdded?: () => void;
  /** A keyboard whose Set up was pressed in Your keyboards: its setup card opens, and `onSetupOpened` says so (R8-06). */
  setup?: { id: string; name: string } | null; onSetupOpened?: () => void;
  sync: Pick<SyncApi, "newKeyboards" | "setupBoards" | "connectedBoards" | "live">; sources: readonly PutSource[];
  /** `review`: an import, which opens its board review, where the person says what the board is for (D-672). */
  onMade: (id: string, arrival?: { proposals?: boolean; review?: boolean }) => void; onManage: (removed?: boolean) => void; onBack?: (() => void) | undefined; collectionVersion?: number;
  /** The import screen's hold (R11-01): App keeps this screen up while an import's note is still to show. */
  onImportHold?: ((holding: boolean) => void) | undefined;
  /** App's memory of the cards already shown or put off, so the editor doesn't open them again (R10-08). */
  cardMemory?: CardMemory | undefined;
}) {
  const [importingLocalFile, setImportingLocalFile] = useState(false);
  const flow = useNewKeyboard(token, sync.newKeyboards, sync.setupBoards, onBoardAdded, { memory: cardMemory, hold: importingLocalFile || !!guide });
  const chooseKnown = flow.chooseKnown;
  // The import screen, at one board's card when it opened from that board's setup (R7-13), or at every card.
  const [importing, setImporting] = useState<{ board: string | null } | null>(null);
  useEffect(() => {
    if (setup === null) return;
    chooseKnown(setup);
    // The import screen covers the setup card, so Set up pressed while it shows would seem to do nothing (PR #307 review).
    setImporting(null);
    onSetupOpened?.();
    // Opened once per Set up: the callbacks are rebuilt each render and say nothing new.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setup]);
  const searchBox = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [half, setHalf] = useState<"left" | "right">("left");
  const [firmwareSearch, setFirmwareSearch] = useState(false);
  const [collection, setCollection] = useState<CollectionKeyboard[] | null>(null);
  // Kept whole, so a failure no screen planned for offers Restart keyloom, not a Try again that fails the same way (R9-05).
  const [collectionProblem, setCollectionProblem] = useState<PageFailure | null>(null);
  const [collectionAttempt, setCollectionAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setCollection(null); setCollectionProblem(null);
    void request("GET", "/api/keyboards/collection", token, CollectionResponseSchema, controller.signal).then(
      (result) => { if (!controller.signal.aborted) setCollection(result.keyboards); },
      (error: unknown) => { if (!controller.signal.aborted) setCollectionProblem(pageFailure(error, "")); },
    );
    return () => controller.abort();
  }, [token, collectionVersion, collectionAttempt]);
  const retry = (run: () => void) => {
    searchBox.current?.focus();
    run();
  };
  const phone = useMediaQuery(PHONE);
  const search = flow.search;
  const activeFirmwareSearch = firmwareSearch || query.trim().length >= 2;
  useEffect(() => {
    if (!activeFirmwareSearch || collection === null) return;
    const timer = window.setTimeout(() => void search(query), 200);
    return () => window.clearTimeout(timer);
  }, [query, activeFirmwareSearch, search, collection]);
  // The import screen's way back names this screen, and its title is a first layout's on a first run (R6-25).
  if (importing !== null) return <ImportScreen token={token} onImported={(result) => onMade(result.layoutId, { review: true })} onStartedBlank={onMade} onBack={() => setImporting(null)} backLabel="Back to choosing a keyboard" first={sources.length === 0} only={importing.board} onHold={onImportHold} />;
  const targetId = flow.step.kind === "put" ? flow.step.boardId : null;
  const chosenId = flow.step.kind === "put" || flow.step.kind === "setup" ? flow.step.boardId : null;
  const chosen = choices.find((board) => board.id === chosenId)?.firmware ?? null;
  const known = choices.find((board) => board.id === targetId);
  const preview = flow.preview?.board;
  const drawn = preview ?? (known?.keys && known.hands && known.fingers && known.rows ? {
    keys: known.keys, hands: known.hands, fingers: known.fingers,
    rows: Object.entries(known.rows).map(([name, positions]) => ({ name, positions })),
  } : null);
  const display = preview ? preview.display : known?.display;
  const shownHalf = newBoardHalf(phone, drawn, display, half);
  const split = drawn !== null && !isOnePiece({ hands: drawn.hands, display }, drawn.keys);
  const placed = new Set(flow.putPreview?.placements.flatMap((placement) => {
    if (flow.step.kind !== "put" || placement.blocked !== undefined || !placement.candidates[0]) return [];
    return [flow.step.choices[String(placement.source)] ?? placement.candidates[0].target];
  }) ?? []);
  const panel = flow.step.kind === "confirm" || flow.step.kind === "review" || flow.step.kind === "put";
  const removedIds = new Set(collection?.filter(board => board.removedAt !== null).map(board => board.boardId));
  const connected = new Set(sync.live ? sync.connectedBoards.map(board => board.id) : []);
  if (sync.live) {
    for (const keyboard of flow.setupWaiting) {
      if (keyboard.knownBoard) connected.add(keyboard.knownBoard.id);
    }
  }
  const rows = choices.filter((board) => `${board.name} ${board.vendor} ${board.id}`.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => Number(connected.has(b.id)) - Number(connected.has(a.id)));
  const lead = welcomeLead(chosen, flow.step.kind === "idle", sync.live ? [
    ...choices.filter(board => connected.has(board.id)), ...flow.waiting.map(keyboard => keyboard.knownBoard),
  ] : [], removedIds);
  const designs = matchingModels(query);
  const hasResults = flow.foundFor === query.trim() && flow.found.length > 0;
  const note = catalogueNote(boardsRead, collection !== null ? "ready" : collectionProblem !== null ? "failed" : "loading", rows.length, activeFirmwareSearch);
  const custom = collection?.find(item => item.builtIn === false && item.removedAt === null);
  const settingUp = flow.step.kind === "setup";
  const first = shouldStartOnboarding(sources.length) && (settingUp || removedIds.size === 0);
  const title = importingLocalFile ? "Add a custom keyboard" : sources.length ? "Add a keyboard" : first ? "Your first keyboard" : "Choose your keyboard";
  return <div className="keyboard-welcome" data-setup={settingUp || undefined}>
    {first || guide ? <OnboardingSteps current={1} /> : null}
    {settingUp ? null : guide && !importingLocalFile && flow.step.kind === "idle" ? <>
      <header><div><h1 tabIndex={-1} ref={focusWelcome}>Choose your keyboard</h1><p>Continue with a saved layout or choose a keyboard below to start another.</p></div></header>
      <SavedLayout key={guide.id} sources={sources} selected={guide.id} resume={guide.resume} />
    </> : (
      <header>
        <div>
          {onBack ? <button className="sheet-action" type="button" onClick={onBack}><ArrowLeft size={14} />Back to your keyboard</button> : null}
          <h1 tabIndex={-1} ref={focusWelcome}>{title}</h1>
          {importingLocalFile ? null : <p role="status">{lead}</p>}
        </div>
        {sources.length === 0 ? null : <button type="button" className="sheet-action" onClick={() => onManage()}>Manage keyboards</button>}
      </header>)}
    <div className="onboarding-workbench" data-panel={panel || undefined}>
      <section className="onboarding-stage" aria-label="Keyboard setup">
        {drawn && panel ? <><NewBoardKeyboard board={drawn} display={display} mode={flow.step.kind === "review" ? "review" : flow.step.kind === "put" ? "put" : "confirm"} homeRow={flow.step.kind === "confirm" || flow.step.kind === "review" ? flow.step.homeRow ?? flow.preview?.guessedHomeRow ?? null : null} mapped={flow.putPreview} placed={placed} onPickRow={flow.setHomeRow} half={shownHalf} onSwipe={shownHalf === null ? undefined : (direction) => setHalf(direction === "left" ? "right" : "left")} />{split ? <div className="onboarding-halves"><button type="button" className="sheet-action" aria-pressed={half === "left"} onClick={() => setHalf("left")}>Left</button><button type="button" className="sheet-action" aria-pressed={half === "right"} onClick={() => setHalf("right")}>Right</button></div> : null}</> : null}
        <NewKeyboardCard flow={flow} />
        <SetupCard welcome flow={flow} live={sync.live} boards={choices} hasConfigs={sources.some(source => source.boardId !== chosenId)} onImport={(board) => setImporting({ board })} onMade={onMade} />
        {flow.step.kind === "idle" && importingLocalFile ? (
          <LocalBoardImport
            token={token}
            onBack={() => setImportingLocalFile(false)}
            onAdded={(board) => {
              setImportingLocalFile(false);
              onBoardAdded?.();
              flow.chooseKnown(board);
            }}
          />
        ) : flow.step.kind === "idle" ? <div className="onboarding-choices">
          <label className="keyboard-picker-search"><Search size={16} /><input ref={searchBox} type="search" aria-label="Find a keyboard to add" placeholder="Search by name or maker" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
          {/* A plugged-in keyboard put off with Not now stays one press away, as the editor's chip keeps it (R8-15). */}
          <PluggedIn waiting={flow.waiting} onReopen={flow.reopen} />
          <div className="onboarding-catalogue">
            {note === "boards_failed" ? <ReadFailed token={token} words="keyloom couldn't read its keyboard list." failure={boardsFailure} onRetry={onRetryBoards && (() => retry(onRetryBoards))} />
              : note === "boards_loading" ? <p role="status">Reading keyloom's keyboard list…</p>
              : note === "collection_failed" ? <ReadFailed token={token} words="Couldn't check your keyboard collection." failure={collectionProblem} onRetry={() => retry(() => setCollectionAttempt(n => n + 1))} />
              : collection === null ? <p role="status">Checking your keyboard collection…</p> : rows.map((board) => {
              const removed = removedIds.has(board.id);
              const plugged = connected.has(board.id);
              const detail = removed ? plugged ? "Restore in Keyloom" : "Removed · restore" : board.vendor;
              const select = () => {
                if (removed) return onManage(true);
                const device = plugged && flow.setupWaiting.find(keyboard => keyboard.knownBoard?.id === board.id);
                if (device) flow.reopenSetup(device);
                else flow.chooseKnown(board);
              };
              return <button key={board.id} type="button" onClick={select} data-connected={plugged || undefined}>
                {board.keys ? <Silhouette keys={board.keys} display={board.display} width={48} height={24} /> : <Keyboard size={22} aria-hidden="true" />}
                <span>{board.name}<small>{detail}{plugged && <> <span className="onboarding-connected"><Usb size={13} aria-hidden="true" />Connected</span></>}</small>
                  {removed && plugged ? <small>Restore keeps your saved configs and leaves sync paused.</small> : null}
                </span>
              </button>;
            })}
            {/* Once the QMK and ZMK search runs, its own answer below says what to do next. */}
            {note === "none" ? <p>No built-in keyboard matches. <button type="button" className="link-button" onClick={() => { setFirmwareSearch(true); void flow.search(query); }}>Search QMK and ZMK</button> for it, or <button type="button" className="link-button" onClick={() => setImportingLocalFile(true)}>load a QMK or ZMK layout file</button>.</p> : null}
          </div>
          {collection !== null && boardsRead === "ready" ? <KeyboardGuide query={query} results={hasResults ? flow.found : []} onFind={text => { setQuery(text); searchBox.current?.focus(); }} /> : null}
          {activeFirmwareSearch && collection !== null && (!designs.length || hasResults || flow.foundFor !== query.trim()) ? (
            <div className="onboarding-firmware-group">
              <p className="onboarding-group-label">From QMK and ZMK (3,700+ keyboards)</p>
              <FirmwareResults query={query} flow={flow} />
            </div>
          ) : null}
          <div className="onboarding-secondary-actions">
            {!activeFirmwareSearch ? (
              <button type="button" className="sheet-action" disabled={collection === null} onClick={() => { setFirmwareSearch(true); void flow.search(query); }}>Not listed? Search 3,700+ QMK and ZMK keyboards</button>
            ) : null}
            <button type="button" className="sheet-action" onClick={() => setImportingLocalFile(true)}>
              <Upload size={14} aria-hidden="true" />
              Use a QMK info.json or ZMK layout file
            </button>
          </div>
          <FlowProblem flow={flow} />
          {activeFirmwareSearch && flow.searchProblem !== null ? <SearchFailed flow={flow} /> : null}
          <p className="nb-note">Already have a keymap? <button type="button" className="sheet-action" onClick={() => setImporting({ board: null })}>Import a layout</button></p>
          <details className="onboarding-contribution">
            <summary>Contribute a keyboard design so other people can choose it in Keyloom</summary>
            {custom ? <p>Open <button type="button" className="link-button" onClick={() => onManage()}>Manage keyboards</button>. Expand <strong>Contribute this design</strong> under your keyboard and choose <strong>Download design (ZIP)</strong>. Your personal layouts stay private.</p>
              : <p>If your keyboard is missing, you can submit its design for review on GitHub. You can use Keyloom without contributing.</p>}
            <p>Keyloom uploads nothing. <a href={CONTRIBUTION_GUIDE} target="_blank" rel="noopener">How to submit a keyboard design on GitHub</a></p>
          </details>
        </div> : null}
      </section>
      {panel ? <div className="onboarding-panel"><NewBoardPanel flow={flow} sources={sources} onMade={(id) => onMade(id, { proposals: flow.step.kind === "put" && flow.step.source !== null })} onImport={(board) => setImporting({ board })} /><button type="button" className="sheet-action" onClick={() => setImporting({ board: targetId })}>Import an existing keymap instead</button></div> : null}
    </div>
  </div>;
}

/**
 * A read the welcome's list waits on that failed (R9-05): its sentence, then Try again, or Restart keyloom (and the log) for a failure no
 * screen planned for. The page's sentence is said first; keyloom's own words follow only for such a failure, where they explain the button.
 */
export function ReadFailed({ token, words, failure, onRetry }: { token: string; words: string; failure: PageFailure | null; onRetry?: (() => void) | undefined }) {
  const unexpected = failure !== null && failure.message !== "" && wayOutFor(failure, true) !== null ? failure.message : null;
  return (
    <div className="onboarding-read-failed" role="alert">
      <span>{words}{unexpected === null ? "" : ` ${unexpected}`}</span>
      {onRetry === undefined ? null : failure === null ? (
        <button type="button" className="sheet-action" onClick={onRetry}><RefreshCw size={13} aria-hidden="true" />Try again</button>
      ) : <RetryOrRestart token={token} failure={failure} onRetry={onRetry} className="sheet-action" />}
    </div>
  );
}

/** A plugged-in keyboard keyloom hasn't met, put off with Not now: one press opens its card again (R8-15). */
export function PluggedIn({ waiting, onReopen }: { waiting: readonly DetectedKeyboard[]; onReopen: (keyboard: DetectedKeyboard) => void }) {
  if (waiting.length === 0) return null;
  return (
    <p className="onboarding-waiting">
      {waiting.map((keyboard) => (
        <button key={keyboardKey(keyboard)} type="button" className="sheet-action" onClick={() => onReopen(keyboard)}>
          <Usb size={13} aria-hidden="true" />Set up the keyboard you plugged in{keyboard.device.product === "" ? "" : ` (${keyboard.device.product})`}
        </button>
      ))}
    </p>
  );
}

function FirmwareResults({ query, flow }: { query: string; flow: ReturnType<typeof useNewKeyboard> }) {
  const note = searchNote(query, flow.foundFor, flow.found.length, flow.searchProblem !== null);
  return (
    <div className="nb-list onboarding-firmware-list" aria-live="polite">
      {note === "too_short" ? <p>Type at least two letters in the search above.</p>
        : note === "searching" ? <p role="status">Searching QMK and ZMK…</p>
        : note === "none" ? <p>No match for “{query.trim()}”. Try the maker’s name or use a keyboard file below.</p>
        : flow.searchProblem !== null || flow.foundFor !== query.trim() ? null
        : flow.found.map((candidate) => (
          <button key={candidate.id} type="button" onClick={() => flow.chooseCandidate(candidate)}>
            <Keyboard size={16} aria-hidden="true" className="onboarding-firmware-icon" />
            <span>{candidate.displayName}<small>{candidate.detail}</small></span>
          </button>
        ))}
    </div>
  );
}
