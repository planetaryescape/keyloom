import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import type { ChatProviderChoice, BoardChoice, FittingRevisionResponse, ImportResponse, LayoutDetail, LayoutSummary } from "../api/http.ts";
import { ApiError, TOKEN_REJECTED, fetchLayout, fetchLayouts } from "./api.ts";
import { applyDisplayRotation } from "./keyboard/geometry.ts";
import { Header } from "./shell/Header.tsx";
import { fetchBoards } from "./import/api-import.ts";
import { ImportScreen } from "./import/ImportScreen.tsx";
import { BoardSkeleton } from "./shell/BoardSkeleton.tsx";
import { rememberShape } from "./shell/shape.ts";
import { ErrorState } from "./shell/States.tsx";
import { UnexpectedWayOut } from "./shell/UnexpectedWayOut.tsx";
import { type PageFailure, failsAgain, pageFailure, unexpectedWayOut } from "./shell/unexpected.ts";
import { RestartAdvice, ServerGoneBanner, ServerGoneContext, useServerGone } from "./shell/ServerGone.tsx";
import { buildQuestion } from "./release/build-failure-words.ts";
import { ReleaseHost, type ReleaseHandle } from "./release/ReleaseHost.tsx";
import type { ReleaseStatus } from "./release/status.ts";
import { useSync, type SyncApi } from "./sync/useSync.ts";
import { autoPaused } from "./sync/words.ts";
import { Viewer, type Arrival } from "./Viewer.tsx";
import { KeyboardCollection } from "./keyboards/KeyboardCollection.tsx";
import { KeyboardWelcome } from "./keyboards/KeyboardWelcome.tsx";
import { type CardMemory, useCardMemory } from "./keyboards/useNewKeyboard.ts";
import type { BoardsRead } from "./keyboards/catalogue-words.ts";
import { Pegboard } from "./home/Pegboard.tsx";
import { markOpened, undoChange } from "./api-write.ts";
import { fetchFittingRevision } from "./release/flash-api.ts";
import { headline } from "../layout/history-summary.ts";
import { archiveConfig, useConfig } from "./configs/api-configs.ts";
import { archiveChoice } from "./configs/archive-choice.ts";
import { useConfigs } from "./configs/useConfigs.ts";
import { ConfirmDialog } from "./configs/ConfigDialogs.tsx";
import { type GoBackRefusal, type MismatchAction, goBackRefusal, lookupFailedWords, mismatchActionOff, mismatchUnexpected } from "./shell/mismatch-words.ts";
import { refusalProblem } from "./sync/useSyncToasts.ts";
import { PutOnKanataSetup } from "./sync/RemapperSetup.tsx";
import { OnboardingFinish, shouldStartOnboarding } from "./onboarding/OnboardingFinish.tsx";
import type { FindingRepairDraft } from "../api/review.ts";

// `gone` is a layout that isn't there (404), which no Try again brings back (R1-08); `waiting` is a keyloom that stopped answering,
// which the page reads again by itself when it is back (D-494).
// `code`: the failure's own code, for the buttons a failure no screen planned for gets (R7-01).
type Failure = { message: string; retryable: boolean; kind?: "gone" | "waiting" | "token"; code?: string };
type View = { id: string; detail: LayoutDetail; error?: Failure } | { id: string; error: Failure };

// Runs a state change that replaces the page as a crossfade where the browser has view transitions; elsewhere, and with reduced
// motion, it happens at once. flushSync makes React commit inside the transition's callback, so the new page is what it captures.
function crossfade(update: () => void, onComplete?: () => void) {
  const doc = document as Document & {
    startViewTransition?: (callback: () => void) => { finished: Promise<void> };
  };
  // A collection change can switch the underlying layout. Do not cover an open dialog with the page's transition snapshot.
  if (doc.startViewTransition === undefined || document.querySelector("dialog[open]") !== null || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    update();
    onComplete?.();
    return;
  }
  const transition = doc.startViewTransition(() => flushSync(update));
  if (onComplete && transition && typeof transition.finished?.then === "function") {
    transition.finished.finally(onComplete);
  }
}

export function App({ token }: { token: string }) {
  const [layouts, setLayouts] = useState<LayoutSummary[] | null>(null);
  const [listError, setListError] = useState<Failure | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Whether the pegboard wall is shown.
  const [onWall, setOnWall] = useState(true);
  const [flyingId, setFlyingId] = useState<string | null>(null);
  // What a board or config switch carries to the layout it opens (D-317), kept with that layout's ID so nothing else picks it up.
  const [carry, setCarry] = useState<(Arrival & { id: string }) | null>(null);
  const [view, setView] = useState<View | null>(null);
  // Only this new request is carried across the pegboard's Viewer unmount, scoped by config.
  const [repairDrafts, setRepairDrafts] = useState<Record<string, FindingRepairDraft>>({});
  const requestSequence = useRef(0);
  // The import screen from the layout menu; with no layouts it is the page itself.
  const [importing, setImporting] = useState(false);
  // The one board's card the import screen shows, when a board's setup card opened it (R7-13); null shows every card.
  const [importOnly, setImportOnly] = useState<string | null>(null);
  const openImport = (boardId?: string | null) => {
    setImportOnly(boardId ?? null);
    setImporting(true);
  };
  const [managing, setManaging] = useState(false);
  const [manageRemoved, setManageRemoved] = useState(false);
  useEffect(() => {
    if (!managing && document.activeElement === document.body) {
      document.querySelector<HTMLElement>(".keyboard-welcome h1")?.focus({ preventScroll: true });
    }
  }, [managing]);
  const [adding, setAdding] = useState(false);
  // A first-run import whose card still has the Karabiner edit or warnings to show (R11-01): the welcome stays up though a layout now exists.
  const [importHold, setImportHold] = useState(false);
  const startedEmpty = useRef(false);
  const [onboardingLayoutId, setOnboardingLayoutId] = useState<string | null>(null);
  const [modelDraft, setModelDraft] = useState<ChatProviderChoice | null>(null);
  // Bumping this refetches the list; it backs the "Check again" and "Try again" buttons.
  const [attempt, setAttempt] = useState(0);
  // Where each keyboard stands against its layout's head; the server's engine does the work and this follows it (17).
  const sync = useSync(token);
  // Said once for the whole page while keyloom is gone; when it is back, everything on screen is read again (D-494).
  const gone = useServerGone(sync.live, () => setAttempt((count) => count + 1));
  const banner = gone ? <ServerGoneBanner tokenRejected={sync.tokenRejected} /> : null;
  const connection = useMemo(() => ({ gone, tokenRejected: gone && sync.tokenRejected }), [gone, sync.tokenRejected]);
  // Every board keyloom knows, for the silhouettes in the board switcher. Without it the switcher shows a plain keyboard icon.
  const [boardChoices, setBoardChoices] = useState<BoardChoice[]>([]);
  // Whether the list was read, so first run says it is reading or that it couldn't, never "No supported board matches" (R6-04).
  // A read again after one that worked keeps the list it has.
  const [boardsRead, setBoardsRead] = useState<BoardsRead>("loading");
  // Why it failed, kept whole, so the welcome offers Restart keyloom where a second read fails the same way (R9-05).
  const [boardsFailure, setBoardsFailure] = useState<PageFailure | null>(null);
  const [boardsAttempt, setBoardsAttempt] = useState(0);
  // A keyboard with no config whose Set up was pressed in Your keyboards (R8-06): the welcome opens its setup card once.
  const [setupBoard, setSetupBoard] = useState<{ id: string; name: string } | null>(null);
  // Which plugged-in keyboards' cards opened or were put off with Not now, for the whole page: the editor remounts on every config switch
  // and would open them again (R10-08).
  const cardMemory = useCardMemory();
  const readBoardsAgain = () => setBoardsAttempt((n) => n + 1);
  useEffect(() => {
    const controller = new AbortController();
    setBoardsRead((now) => (now === "ready" ? now : "loading"));
    fetchBoards(token, controller.signal).then((boards) => {
      setBoardChoices(boards);
      setBoardsRead("ready");
      setBoardsFailure(null);
    }, (error: unknown) => {
      if (controller.signal.aborted) return;
      setBoardsRead((now) => (now === "ready" ? now : "failed"));
      setBoardsFailure(pageFailure(error, ""));
    });
    return () => controller.abort();
    // Again on a reload: a keyboard just added is a board the switch should draw (D-336).
  }, [token, attempt, boardsAttempt]);

  useEffect(() => {
    const controller = new AbortController();
    setListError(null);
    fetchLayouts(token, controller.signal)
      .then((list) => {
        if (controller.signal.aborted) return;
        const live = list.filter((layout) => layout.archivedAt == null);
        setLayouts(live);
        setSelectedId((previous) =>
          live.some((layout) => layout.id === previous) ? previous : (live[0]?.id ?? null),
        );
      })
      .catch((error) => {
        if (!controller.signal.aborted) setListError(describe(error));
      });
    return () => controller.abort();
  }, [token, attempt, sync.lastLayoutUpdated]);

  const showLayout = useEffectEvent((id: string, detail: LayoutDetail, sequence: number, signal: AbortSignal) => {
    const commit = () => {
      if (!signal.aborted && sequence === requestSequence.current) setView({ id, detail });
    };
    if (onWall || view?.id === id || view === null) commit();
    else crossfade(commit);
  });

  useEffect(() => {
    if (selectedId === null) return;
    const controller = new AbortController();
    const sequence = ++requestSequence.current;
    fetchLayout(token, selectedId, controller.signal)
      .then((detail) => {
        if (!controller.signal.aborted && sequence === requestSequence.current) showLayout(selectedId, detail, sequence, controller.signal);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted && sequence === requestSequence.current) setView((now) => now?.id === selectedId && "detail" in now ? { ...now, error: describe(error) } : { id: selectedId, error: describe(error) });
      });
    return () => controller.abort();
  }, [token, selectedId, attempt, sync.lastLayoutUpdated]);

  // Refetches the open layout in place after an edit or undo, without the loading state a retry has.
  const refresh = useCallback(async () => {
    if (selectedId === null) return;
    const sequence = ++requestSequence.current;
    const detail = await fetchLayout(token, selectedId, new AbortController().signal);
    if (sequence === requestSequence.current) setView({ id: selectedId, detail });
  }, [token, selectedId]);

  const retry = () => {
    setView((now) => now !== null && "detail" in now ? now : null);
    setAttempt((count) => count + 1);
  };

  const reload = (selectId?: string) => {
    if (selectId !== undefined) { setSelectedId(selectId); setOnWall(false); setAdding(false); setImporting(false); }
    setAttempt((count) => count + 1);
  };
  const controls = {
    onManageKeyboards: () => { setManageRemoved(false); setManaging(true); },
    onAddKeyboard: () => { setManaging(false); setImporting(false); setAdding(true); },
  };
  // Restart keyloom beside a failure no screen planned for (R7-01, R7-09); ErrorState's own Try again stays for one that may pass.
  const wayOut = (failure: Failure) => (unexpectedWayOut(failure.code, false) === null ? {} : { actions: <UnexpectedWayOut token={token} code={failure.code} /> });
  const readFailure = listError ?? (view !== null && "detail" in view ? view.error ?? null : null);
  const readWays = readFailure === null ? undefined : wayOut(readFailure).actions;
  const readNotice = readFailure === null || layouts === null ? null : (
    <div className="callout callout-error page-read-error" role="alert">
      <div className="callout-body">
        <p>{readFailure.kind === "token" ? <RestartAdvice lead="keyloom restarted, so this page's link no longer works." /> : `keyloom couldn't refresh this page. ${readFailure.message}`}</p>
        <p>Your loaded page stays open. Your draft is kept.</p>
        <div className="callout-actions">
          {readFailure.retryable ? <button type="button" className="button" onClick={retry}>Try again</button> : null}
          {readFailure.kind === "gone" ? <button type="button" className="button" onClick={() => { setView(null); setSelectedId(null); setOnWall(true); setAttempt((count) => count + 1); }}>Show your other layouts</button> : readWays === undefined ? null : <details><summary>More recovery options</summary>{readWays}</details>}
        </div>
      </div>
    </div>
  );
  const resumeSetup = (id: string) => {
    setManaging(false);
    setImporting(false);
    setImportHold(false);
    setAdding(false);
    setOnWall(false);
    setSelectedId(id);
    setOnboardingLayoutId(id);
  };
  const wrap = (page: ReactNode) => <ServerGoneContext.Provider value={connection}>{banner}{readNotice}{page}{managing ? <KeyboardCollection token={token} choices={boardChoices} connectedBoards={sync.live ? sync.connectedBoards : []}
    active={layouts?.find((layout) => layout.id === selectedId)?.boardId ?? null} onChanged={reload} initiallyRemoved={manageRemoved}
    onClose={() => setManaging(false)} onAdd={controls.onAddKeyboard}
    onReviewSetup={resumeSetup} onSetUp={(board) => { setManaging(false); setImporting(false); setSetupBoard(board); setAdding(true); }} /> : null}</ServerGoneContext.Provider>;

  if (listError !== null && layouts === null) {
    return wrap(
      <Shell>
        <ErrorState level={1} title="Can't load your layouts" {...(listError.retryable ? { onRetry: retry } : {})} {...wayOut(listError)}>
          {listError.kind === "token" ? <RestartAdvice lead="keyloom restarted, so this page's link no longer works." /> : listError.message}
        </ErrorState>
      </Shell>
    );
  }
  // The imported layout is selected before the list that holds it arrives; the skeleton covers the gap, so the old layout doesn't flash.
  // An import opens its review; a blank config started from the import screen (R3-12) has nothing to review yet.
  const opened = (layoutId: string, review: boolean) => {
    setLayouts(null);
    setView(null);
    setSelectedId(layoutId);
    if (onboardingLayoutId !== null) setOnboardingLayoutId(layoutId);
    setCarry({ id: layoutId, layerName: null, chatOpen: false, thread: null, review });
    setImporting(false);
    setAdding(false);
    setOnWall(false);
    setAttempt((count) => count + 1);
  };
  const imported = (result: ImportResponse) => opened(result.layoutId, true);
  if (layouts === null) {
    return (
      <Shell fill>
        <BoardSkeleton boardId={null} label="Loading layouts" />
      </Shell>
    );
  }
  if (layouts.length === 0) startedEmpty.current = true;
  else if (!adding && !importHold) startedEmpty.current = false;
  if (layouts.length === 0 || adding || importHold) {
    const guide = onboardingLayoutId && layouts.some(layout => layout.id === onboardingLayoutId) ? { id: onboardingLayoutId, resume: resumeSetup } : undefined;
    return wrap(
      <Shell menu={{ ...controls, layouts, selectedId: selectedId ?? "", boardChoices, onSelect: (id) => { if (guide) resumeSetup(id); else { setSelectedId(id); setAdding(false); setImportHold(false); } }, onImport: openImport }}>
        <KeyboardWelcome token={token} collectionVersion={attempt} guide={guide} choices={guide ? boardChoices : boardChoices.filter((board) => !layouts.some((layout) => layout.boardId === board.id))} boardsRead={boardsRead} boardsFailure={boardsFailure} onRetryBoards={readBoardsAgain} onBoardAdded={readBoardsAgain}
          setup={setupBoard} onSetupOpened={() => setSetupBoard(null)}
          sync={guide ? { ...sync, setupBoards: [...sync.setupBoards, ...sync.boards.flatMap(board => board.setupDevices ?? [])] } : sync} sources={layouts.map((layout) => ({ id: layout.id, name: layout.name, boardId: layout.boardId,
          boardName: boardChoices.find((b) => b.id === layout.boardId)?.name ?? layout.boardId, note: null }))}
          onImportHold={setImportHold}
          onMade={(id, { proposals = false, review = false } = {}) => {
            const startGuide = !!guide || shouldStartOnboarding(startedEmpty.current ? 0 : layouts.length);
            startedEmpty.current = false;
            setAdding(false);
            setImportHold(false);
            setImporting(false);
            setLayouts(null);
            setView(null);
            setCarry({ id, layerName: null, chatOpen: false, thread: null, proposals, review });
            if (startGuide) setOnboardingLayoutId(id);
            reload(id);
          }}
          onManage={(removed = false) => { setManageRemoved(removed); setManaging(true); }} onBack={layouts.length === 0 ? undefined : () => setAdding(false)} cardMemory={cardMemory} />
      </Shell>
    );
  }

  const summary = layouts.find((layout) => layout.id === selectedId) ?? layouts[0];
  if (summary === undefined) return null;
  // A new, renamed or restored config changes the list; the switcher asks for it again, and a new config opens (D-315).
  const menu = {
    ...controls,
    layouts,
    selectedId: summary.id,
    onSelect: (id: string) => {
      setImporting(false);
      setCarry(null);
      if (onboardingLayoutId !== null) setOnboardingLayoutId(id);
      setSelectedId(id);
      setOnWall(false);
    },
    onImport: openImport,
    onReload: (selectId?: string) => {
      if (selectId !== undefined) {
        setSelectedId(selectId);
        setOnWall(false);
      }
      reload(selectId);
    },
    boardChoices,
  };

  const openBoardFromWall = (target: LayoutSummary, detail: LayoutDetail, triggerElement?: HTMLElement | null) => {
    if (triggerElement) {
      triggerElement.style.viewTransitionName = "flying-board";
    }
    setFlyingId(target.id);
    setSelectedId(target.id);
    // A board opened from the wall arrives plain: an import's review or a carried chat belongs to the arrival that made it (PR #365 review).
    setCarry(null);
    setView({ id: target.id, detail });
    void markOpened(token, target.id);
    crossfade(
      () => {
        setOnWall(false);
      },
      () => {
        setFlyingId(null);
        if (triggerElement) triggerElement.style.viewTransitionName = "";
      },
    );
  };

  const returnToWall = () => {
    const deskBoard = document.querySelector<HTMLElement>(".stage > .keyboard-well");
    if (deskBoard) {
      deskBoard.style.viewTransitionName = "flying-board";
    }
    setFlyingId(selectedId);
    crossfade(
      () => {
        setOnWall(true);
        setAttempt((n) => n + 1);
      },
      () => {
        setFlyingId(null);
        if (deskBoard) deskBoard.style.viewTransitionName = "";
      },
    );
  };

  if (!importing && onboardingLayoutId !== null && summary.id === onboardingLayoutId) {
    const board = boardChoices.find((choice) => choice.id === summary.boardId);
    const boardName = board?.name.replace(/ keyboard \(ANSI\)$/, "") ?? summary.boardId;
    const firmware = board?.firmware ?? (summary.boardId === "apple/macbook-ansi" ? "kanata" : "qmk");
    return wrap(
      <Shell menu={menu}>
        <OnboardingFinish
          key={summary.id}
          token={token}
          boardId={summary.boardId}
          boardName={boardName}
          layoutName={summary.name}
          layoutOnly={board?.layoutOnly === true}
          draft={modelDraft}
          onDraft={setModelDraft}
          onBack={() => setAdding(true)}
          firmware={firmware}
          sync={sync}
          onDone={() => {
            setOnboardingLayoutId(null);
            setModelDraft(null);
            setCarry(previous => ({
              ...(previous?.id === summary.id ? previous : { id: summary.id, layerName: null, chatOpen: false, thread: null }),
              firstEdit: true,
            }));
            setOnWall(false);
          }}
        />
      </Shell>
    );
  }
  if (onWall) {
    return wrap(
      <Shell fill menu={menu}>
        <Pegboard token={token} layouts={layouts} sync={sync} flying={flyingId} onOpen={openBoardFromWall} onOpenById={(target) => {
          // The wall's tile failed to read this layout, and the failure was cleared here: read it again, or an unchanged `selectedId`
          // would leave the page on "Loading layout" with no read on its way (R7-01).
          setView(null); setSelectedId(target.id); setCarry(null); setOnWall(false); setAttempt((count) => count + 1);
        }} />
      </Shell>
    );
  }
  if (importing) {
    return wrap(
      <Shell menu={menu}>
        <ImportScreen token={token} onImported={imported} onStartedBlank={(layoutId) => opened(layoutId, false)} onBack={() => setImporting(false)} only={importOnly} />
      </Shell>
    );
  }

  // A switch keeps the board on screen until the next one has loaded, then the two crossfade: a loading skeleton in between flashed
  // the whole page (BK, 2026-10-17: "the screen kinda just flashes, it's a little jarring").
  const previous = view !== null && "detail" in view ? layouts.find((layout) => layout.id === view.id) : undefined;
  const current = view !== null && view.id === summary.id ? view : previous !== undefined ? view : null;
  const shown = current !== null && current.id !== summary.id && previous !== undefined ? previous : summary;
  if (current === null) {
    return wrap(
      <Shell menu={menu} fill>
        <BoardSkeleton boardId={summary.boardId} label="Loading layout" />
      </Shell>
    );
  }
  if (!("detail" in current)) {
    const gone = current.error.kind === "gone";
    return wrap(
      <Shell menu={menu}>
        <ErrorState
          level={1}
          title={gone ? "This layout is gone" : "Can't show this layout"}
          {...(current.error.retryable ? { onRetry: retry } : {})}
          {...(gone ? { actions: <button type="button" className="button button-primary" onClick={() => { setView(null); setSelectedId(null); setOnWall(true); setAttempt((count) => count + 1); }}>Show your other layouts</button> } : wayOut(current.error))}
        >
          {current.error.kind === "token" ? <RestartAdvice lead="keyloom restarted, so this page's link no longer works." /> : current.error.message}
        </ErrorState>
      </Shell>
    );
  }

  return wrap(
    <>
      <LayoutPage
        key={shown.id}
        token={token}
        summary={shown}
        detail={current.detail}
        menu={menu}
        boardChoices={boardChoices}
        cardMemory={cardMemory}
        sync={sync}
        onHome={returnToWall}
        onChanged={refresh}
        arrival={carry !== null && carry.id === shown.id ? carry : null}
        repairDraft={repairDrafts[shown.id] ?? null}
        onRepairDraft={(id, draft, replace = false) => setRepairDrafts((current) => {
          if (replace && current[shown.id] !== undefined) return current;
          if (!replace && current[shown.id]?.id !== id) return current;
          if (draft === null) {
            if (current[shown.id] === undefined) return current;
            const next = { ...current };
            delete next[shown.id];
            return next;
          }
          return { ...current, [shown.id]: draft };
        })}
        onCarry={(id, next) => {
          setCarry({ id, ...next });
          setImporting(false);
          setSelectedId(id);
          setOnWall(false);
        }}
      />
    </>
  );
}

function LayoutPage({
  token,
  summary,
  detail,
  menu,
  boardChoices,
  cardMemory,
  sync,
  onHome,
  onChanged,
  arrival,
  repairDraft,
  onRepairDraft,
  onCarry,
}: {
  token: string;
  summary: LayoutSummary;
  detail: LayoutDetail;
  menu: HeaderMenu;
  boardChoices: readonly BoardChoice[];
  cardMemory: CardMemory;
  sync: SyncApi;
  onHome?: () => void;
  onChanged: () => Promise<void>;
  arrival: Arrival | null;
  repairDraft: FindingRepairDraft | null;
  onRepairDraft: (id: string, draft: FindingRepairDraft | null, replace?: boolean) => void;
  onCarry: (id: string, carry: Arrival) => void;
}) {
  const { document: layout, board, geometry } = detail;
  const problem = findProblem(detail);
  const rotated = useMemo(() => {
    try {
      return { keys: applyDisplayRotation(geometry.keys, board.display) };
    } catch (error) {
      return { error: describe(error).message };
    }
  }, [geometry.keys, board.display]);

  const boardSync = sync.boards.find((candidate) => candidate.boardId === summary.boardId);
  const autoSync = boardSync === undefined ? null : { on: boardSync.auto.on, paused: autoPaused(boardSync), onPause: () => void sync.setPaused(boardSync.boardId, true), onResume: () => void sync.setPaused(boardSync.boardId, false) };
  // The shape of the board is kept for the next first load's skeleton.
  useEffect(() => {
    if ("keys" in rotated) rememberShape(summary.boardId, rotated.keys, board.hands.left);
  }, [summary.boardId, rotated, board.hands.left]);

  const failure = problem ?? ("error" in rotated ? rotated.error : null);
  // "Ask keyloom about this build" (R5-02): the dialog closes and the Viewer puts this question in the chat.
  const [asked, setBuildQuestion] = useState<{ id: string; buildId: string; request: string } | null>(null);
  const page = (release: ReleaseHandle | null, dialog: ReactNode) => (
    <Shell menu={menu} bare={failure === null && "keys" in rotated} fill>
      {failure !== null || !("keys" in rotated) ? (
        <MismatchState token={token} sync={sync} summary={summary} kanata={board.firmware === "kanata"} fixable={problem !== null && board.keyCount === geometry.keys.length} problem={failure ?? "keyloom couldn't place this layout's keys on its board."} onHome={onHome} onReload={menu.onReload} />
      ) : (
        <Viewer
          detail={detail}
          summary={summary}
          keys={rotated.keys}
          token={token}
          layoutRef={summary.id}
          sync={sync}
          onChanged={onChanged}
          onOpenRelease={release?.open ?? noRelease}
          repairDraft={repairDraft}
          onRepairDraft={onRepairDraft}
          buildQuestion={asked}
          chrome={{ ...menu, onHome, boardChoices, ...(release === null ? {} : { release: { status: release.status, onOpen: () => release.open() } }), arrival, onCarry, cardMemory }}
        />
      )}
      {dialog}
    </Shell>
  );
  // The MacBook keyboard is applied by kanata, never built or flashed (R2-01): no dialog, no header button, no Docker check.
  if (board.firmware === "kanata") return page(null, null);
  return (
    <ReleaseHost
      token={token}
      layoutId={summary.id}
      head={detail.revision}
      boardName={board.name}
      boardRevisions={board.revisions}
      boardSync={sync.live ? boardSync : undefined}
      autoSync={autoSync}
      onChanged={onChanged}
      onAskAboutBuild={(build) => setBuildQuestion({ id: crypto.randomUUID(), buildId: build.id, request: buildQuestion({ boardName: board.name, error: build.error, logTail: build.logTail }) })}
    >
      {page}
    </ReleaseHost>
  );
}

// A board with no Build and flash ignores a request to open it; nothing on its page offers one.
const noRelease = (): void => undefined;

// Each check names the mismatch in plain words. Drawing a layer whose bindings don't line
// up with the keys would put labels on the wrong keys without any visible sign.
function findProblem({ document: layout, board, geometry }: LayoutDetail): string | null {
  if (board.keyCount !== geometry.keys.length) {
    return `${board.name} declares ${board.keyCount} keys, but its drawing has ${geometry.keys.length}, so keyloom can't place the keys.`;
  }
  const mismatch = layout.layers.find((layer) => layer.bindings.length !== geometry.keys.length);
  if (mismatch !== undefined) {
    return `Layer "${mismatch.name}" has ${mismatch.bindings.length} bindings, but ${board.name} has ${geometry.keys.length} keys.`;
  }
  return null;
}

/**
 * A layout keyloom can't draw on its board (R1-20). Trying again can't change that. When an earlier revision fits, the way back is one
 * button: History lives in the editor, which can't draw this layout, so the page offers that revision itself (D-502). Otherwise it
 * offers another layout, from the wall or the board switcher in the header, or archiving this one, which keeps its history.
 */
function MismatchState({ token, sync, summary, kanata, problem, fixable, onHome, onReload }: { token: string; sync: SyncApi; summary: LayoutSummary; kanata: boolean; problem: string; fixable: boolean; onHome?: (() => void) | undefined; onReload?: ((selectId?: string) => void) | undefined }) {
  const [busy, setBusy] = useState(false);
  // A put-on to a MacBook whose kanata isn't running is refused (R4 residual 1). While the sync engine reads kanata as not running, the
  // dialog shows kanata's setup in place of the confirm. A refusal the page hadn't seen coming shows the setup too, but keeps the confirm:
  // kanata may have started again before the page heard it stopped, and the confirm then works (#290 review).
  const kanataBoard = kanata ? sync.boards.find((b) => b.boardId === summary.boardId) : undefined;
  // Off a Mac kanata can't run here at all (D-673), so the confirm stays off whatever the sync line last read.
  const kanataDown = kanataBoard !== undefined && (kanataBoard.state.kind === "not_connected" || kanataBoard.needsMac === true);
  const [kanataRefused, setKanataRefused] = useState(false);
  useEffect(() => {
    if (!kanataDown) setKanataRefused(false);
  }, [kanataDown]);
  const showSetup = kanataDown || kanataRefused;
  // The config on its keyboard can't be archived (R3-06): the page hides Archive, says why, and offers to put another config on first.
  // A list that failed to load is empty, which keeps Archive; the server refuses it with its reason if it is on the keyboard after all.
  const configs = useConfigs(token, summary.boardId, `${summary.id}:${summary.revisionId}`);
  const archive = archiveChoice(configs.live, summary.id);
  const [putting, setPutting] = useState(false);
  // Kept whole, so a failure no screen planned for offers Restart keyloom beside it (R9-05).
  const [refused, setRefused] = useState<PageFailure | null>(null);
  // Which button the refusal answered (R10-05): one whose request would fail the same way again goes off, and Restart keyloom leads.
  const [refusedBy, setRefusedBy] = useState<MismatchAction | null>(null);
  const [fitting, setFitting] = useState<FittingRevision>(null);
  // A lookup that failed is not "none fits": the page says so and offers to look again.
  const [lookupFailed, setLookupFailed] = useState<PageFailure | null>(null);
  const [lookups, setLookups] = useState(0);
  // Set when the server refused Go back; the button then reloads the layout or goes, with the reason beside it (D-506).
  const [goBackRefused, setGoBackRefused] = useState<GoBackRefusal | null>(null);
  useEffect(() => {
    setGoBackRefused(null);
    setRefused(null);
  }, [summary.revisionId]);
  useEffect(() => {
    if (!fixable) return;
    const controller = new AbortController();
    // The answer belongs to the head it was asked for: a new head clears the old one's target until its own answer comes.
    setFitting(null);
    setLookupFailed(null);
    fetchFittingRevision(token, summary.id, controller.signal)
      .then((found) => {
        if (!controller.signal.aborted) setFitting(found);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setLookupFailed(pageFailure(error, "keyloom couldn't look for an earlier revision that matched."));
      });
    return () => controller.abort();
  }, [token, summary.id, summary.revisionId, fixable, lookups]);
  // Going back keeps this layout on screen; an archived one leaves it, so the reload selects nothing.
  const act = async (run: () => Promise<unknown>, failed: string, stay: boolean, by: MismatchAction) => {
    setBusy(true);
    setRefused(null);
    try {
      await run();
      if (stay) onReload?.(summary.id);
      else onReload?.();
    } catch (error) {
      setRefused(pageFailure(error, failed));
      setRefusedBy(by);
      setBusy(false);
    }
  };
  const goBack = (to: string) =>
    act(async () => {
      try {
        await undoChange(token, summary.id, { revisionId: summary.revisionId, to });
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) setGoBackRefused(goBackRefusal(error.code, error.message));
        throw error;
      }
    }, "keyloom couldn't go back to that revision.", true, "go_back");
  const archiveIt = () => act(() => archiveConfig(token, summary.id), "keyloom couldn't archive it.", false, "archive");
  const goBackOff = mismatchActionOff(refused, refusedBy, "go_back");
  const archiveOff = mismatchActionOff(refused, refusedBy, "archive");
  const onKeyboard = archive.kind === "on_keyboard" ? archive : null;
  const other = onKeyboard?.putOn ?? null;
  const unexpected = mismatchUnexpected(refused, lookupFailed);
  return (
    <>
    <ErrorState
      level={1}
      title="This layout doesn't match its board"
      actions={
        <>
          {fitting === null ? null : goBackRefused === null ? (
            <button type="button" className={goBackOff ? "button" : "button button-primary"} disabled={busy || goBackOff} onClick={() => void goBack(fitting.id)}>
              Go back to the last revision that matched
            </button>
          ) : goBackRefused.next === "reload" && onReload !== undefined ? (
            <button type="button" className="button button-primary" disabled={busy} onClick={() => onReload(summary.id)}>
              Reload this layout
            </button>
          ) : null}
          {lookupFailed !== null && !failsAgain(lookupFailed) ? (
            <button type="button" className="button button-primary" disabled={busy} onClick={() => setLookups((n) => n + 1)}>
              Look again
            </button>
          ) : null}
          {onHome === undefined ? null : <button type="button" className={fitting === null && lookupFailed === null && (unexpected === null || !failsAgain(unexpected)) ? "button button-primary" : "button"} onClick={onHome}>Show your other layouts</button>}
          {archive.kind === "archive" ? <button type="button" className="button" disabled={busy || archiveOff} onClick={() => void archiveIt()}>Archive this config</button> : null}
          {other === null ? null : <button type="button" className="button" disabled={busy} onClick={() => setPutting(true)}>Put {other.name} on it…</button>}
          {unexpected === null ? null : <UnexpectedWayOut token={token} failure={unexpected} primary={failsAgain(unexpected)} />}
        </>
      }
    >
      {problem}{" "}
      {lookupFailed !== null
        ? lookupFailedWords(lookupFailed)
        : fitting === null
        ? "Pick another layout, or archive this one; it keeps its history."
        : <>The last revision that matched is “{headline(fitting.summary)}”. Going back adds a new revision, so this one stays in History.</>}
      {onKeyboard === null ? null : <> {onKeyboard.reason}</>}
      {refused === null ? null : <span className="state-refused" role="alert"> {goBackRefused?.text ?? refused.message}</span>}
    </ErrorState>
    {putting && other !== null && onKeyboard !== null ? (
      <ConfirmDialog
        token={token}
        title={`Put ${other.name} on your ${onKeyboard.boardName}?`}
        lines={[
          kanata
            ? `keyloom loads ${other.name} into kanata. From then on ${other.name} is the config your MacBook keyboard types.`
            : `keyloom builds ${other.name} and puts it on the keyboard. From then on ${other.name} is the config that syncs.`,
          `${summary.name} comes off the keyboard. It stays here with its history, and then you can archive it.`,
        ]}
        confirmLabel="Put it on"
        onConfirm={async () => {
          await useConfig(token, other.id);
          configs.reload();
        }}
        blocked={kanataDown}
        extra={showSetup ? <PutOnKanataSetup sync={sync} boardId={summary.boardId} configName={other.name} waitsForKanata={kanataDown} /> : null}
        // This page has none of the refusals' fixes, so their button opens the config being put on, whose page has Build and flash and
        // Replace it. Not keyboard status: a config that isn't on the keyboard opens that on the keyboard's config, which is this page.
        // kanata not running is fixed here, by the setup above.
        problemFor={(error) => {
          if (!(error instanceof ApiError)) return null;
          const kanataOff = error.code === "kanata_not_running";
          if (kanataOff) setKanataRefused(true);
          const refusal = refusalProblem(error, {}, (action) => (action === "open_status" || onReload === undefined ? undefined : { name: other.name, open: () => onReload(other.id) }));
          // Only kanata's own refusal is answered by the setup checklist; busy or not_connected keep their detail beside it (#293 review).
          return refusal !== null && kanataOff ? { ...refusal, extraFixes: true } : refusal;
        }}
        onClose={() => setPutting(false)}
      />
    ) : null}
    </>
  );
}

type FittingRevision = FittingRevisionResponse["revision"];

export type HeaderMenu = { layouts: readonly LayoutSummary[]; selectedId: string; onSelect: (id: string) => void; onImport: (boardId?: string | null) => void; onReload?: (selectId?: string) => void; boardChoices?: readonly BoardChoice[]; onManageKeyboards?: () => void; onAddKeyboard?: () => void };

// `fill` is the layout page, which is exactly the window tall so the board and its panel never scroll the page. A `bare` page draws its
// own top bar (the layout page's has the sync line, undo and the menu).
function Shell({
  menu,
  bare = false,
  fill = false,
  children,
}: {
  menu?: HeaderMenu;
  bare?: boolean;
  fill?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="app" data-fill={fill}>
      {bare ? null : <Header {...(menu ?? {})} />}
      <main className="app-main">{children}</main>
    </div>
  );
}

// A rejected token won't be accepted on a retry; the person has to open keyloom's link again.
function describe(error: unknown): Failure {
  if (error instanceof ApiError && error.status === 401) return { message: TOKEN_REJECTED, retryable: false, kind: "token" };
  if (error instanceof ApiError && error.code === "not_found") return { message: error.message, retryable: false, kind: "gone", code: error.code };
  // Try again can work once keyloom is back; the banner's own reconnect also reads it again by itself.
  if (error instanceof ApiError && error.code === "unreachable") return { message: error.message, retryable: true, kind: "waiting" };
  // An answer this page can't read comes back the same until keyloom and the page match, so only Restart keyloom is offered (R7-09).
  if (error instanceof ApiError && error.code === "unreadable") return { message: error.message, retryable: false, code: error.code };
  if (error instanceof ApiError && error.code !== undefined) return { message: error.message, retryable: true, code: error.code };
  if (error instanceof Error) return { message: error.message, retryable: true };
  return { message: "Something went wrong loading the layout.", retryable: true };
}
