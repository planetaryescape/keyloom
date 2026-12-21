import { RetryOrRestart } from "../shell/UnexpectedWayOut.tsx";
import { Activity, ArrowRight, ArrowRightLeft, ClipboardCheck, Cpu, Ellipsis, Flame, History, Library, Lightbulb, SlidersHorizontal, Spline, Keyboard, MessageSquare, MessagesSquare, Plus, ScrollText, SquarePen, X } from "lucide-react";
import { Menu } from "../shell/Menu.tsx";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import type { ApplyResponse, ChatPresentation, ChatSelection, ProposalCard } from "../../api/http.ts";
import type { Slot } from "../../layout/change.ts";
import type { BoardDefinition, Geometry } from "../../boards/schema.ts";
import type { Layout } from "../../layout/schema.ts";
import { applyChangeSet } from "../api-write.ts";
import { fetchLayout } from "../api.ts";
import { fetchOpenProposals } from "../keyboards/api-keyboards.ts";
import { DecisionsView } from "../decisions/DecisionsView.tsx";
import { OutcomeQuestions } from "../decisions/OutcomeQuestions.tsx";
import { useDecisions, useOutcomeQuestions } from "../decisions/useDecisions.ts";
import { holdMove, moveBetween, movePath, tapMove, type KeyMove, type MovePath, type PickKey } from "./key-move.ts";
import { keySearch } from "./key-search.ts";
import { focusChoice, KeyChoices } from "./KeyChoices.tsx";
import { DraftKeys, KeyShortcuts } from "./KeyShortcuts.tsx";
import { KeyExamples } from "./KeyExamples.tsx";
import { KeyMovePreview } from "./KeyMovePreview.tsx";
import { MoveKeys } from "./MoveKeys.tsx";
import type { ReviewItem } from "../../validation/review-item.ts";
import { rollExample } from "../../validation/roll-repair.ts";
import { KeyExample, rollRisk } from "../review/RollPreview.tsx";
import { defaultCommandIndex, isWatchTypingRequest, TYPING_LAB, type Command } from "./commands.ts";
import { ChatStopButton, Composer, type SelectedKeys } from "./Composer.tsx";
import { AgentMotionToggle } from "./AgentWorking.tsx";
import { ConversationList } from "./ConversationList.tsx";
import { EmptyChat, MissingKey, ProblemNotice, SwitchFailed } from "./ChatStates.tsx";
import { ModelSetup } from "./ModelSetup.tsx";
import { CREDITS_PAGES, PROVIDER_NAMES, providerName } from "./setup-words.ts";
import { ProviderPicker } from "./ProviderPicker.tsx";
import { chooseProvider, fetchConversation } from "./api-chat.ts";

import { keyLabel, layerName } from "./proposal-facts.ts";
import { ProposalCard as ProposalCardView } from "./ProposalCard.tsx";
import { type RecheckGone, recheckFailure, recheckGone, repairWords } from "./repair-words.ts";
import { AssistantMessage, UserMessage } from "./Turns.tsx";
import { madeConfigs } from "../configs/agent-made-configs.ts";
import { useConfigCards } from "../configs/useConfigCards.ts";
import type { ConfigCards } from "./ConfigCards.tsx";
import { useChat, type ChatDrafts, type OpenRequestedView } from "./useChat.ts";
import type { ViewResult } from "../../api/open-view.ts";
import { CarriedThreadView, type CarriedThread } from "./CarriedThread.tsx";
import { referableProposals, referenceView, type ReferenceContext } from "./reference-view.ts";
import type { Reference } from "../../layout/references.ts";
import { openProposalsOnBoard, questionOpen, withoutRepeats, type Turn } from "./transcript.ts";
import type { FindingRepairDraft } from "../../api/review.ts";
import { declinedProposalCodes, refusalReasons, type RecoveryContext, type RecoverySource } from "../../validation/proposal-recovery.ts";
import { owningRequest, proposalContext } from "./recovery-context.ts";
import { useProviderStatus } from "./useProviderStatus.ts";
import { activeProviderReady, offersPicker } from "./provider-ready.ts";
import { type PageFailure, failsAgain, failureError, pageFailure } from "../shell/unexpected.ts";
import { UnexpectedWayOut } from "../shell/UnexpectedWayOut.tsx";
import "./chat.css";
import "./command-bar.css";

interface Props {
  beginViewRequest?: () => OpenRequestedView;
  /** "bar" is the command bar at the stage's foot (P3); "panel" the bottom sheet on a narrow screen. */
  variant?: "bar" | "panel";
  /** Closes the bar (Esc does too). */
  onClose?: () => void;
  /** A short window: the bar folds to one line, the option and Apply, or the input (bar-fit.ts). */
  collapsed?: boolean;
  /**
   * Told where the conversation should be read (D-310): "bar" for a quick ask and its short answer, or the folded line; "panel" once a
   * reply runs past a line or two, so it reads top to bottom at full height beside the board.
   */
  onPresentation?: (presentation: "bar" | "panel") => void;
  /** On a phone the chat is the bottom sheet: the conversation panel's design, always (P5). */
  sheet?: boolean;
  token: string;
  layoutRef: string;
  /** Human-facing config name when supplied by the shell; old callers retain the config reference. */
  configName?: string;
  /** Keep a reachable Stop in the shell when this still-mounted conversation is hidden. */
  onActivity?: (activity: { stop: () => void } | null) => void;
  layout: Layout;
  board: BoardDefinition;
  /** The head the page shows; a new one means a change was applied and the decisions may have changed. */
  revisionId: string;
  /** Lights the keys of the decision being pointed at in the decisions view. */
  onHighlightDecision: (slots: Slot[] | null) => void;
  /** The keys the person clicked on the board, sent with the next message (D-012). */
  selection: ChatSelection | null;
  onRemoveKey: (position: number) => void;
  /** Opens a chip's key in the key panel. */
  onOpenCombo?: (id: string, layerId: string) => void;
  onOpenKey?: (position: number, layerId?: string) => void;
  onClearSelection: () => void;
  /** Puts a selection back after a message was refused, so pointing at keys isn't lost with it. */
  onRestoreSelection: (selection: ChatSelection) => void;
  pinnedId: string | null;
  onPreview: (proposal: ProposalCard | null) => void;
  onPin: (proposal: ProposalCard) => void;
  /** Called once the server has applied a proposal, to refresh the board; resolves when it has. */
  onApplied: (proposal: ProposalCard, result: ApplyResponse) => Promise<void>;
  onOpenRelease: () => void;
  /** The thread on screen before a board or config switch (D-317), shown read-only above this layout's own. */
  initialConversation?: string | undefined;
  continueCopy?: boolean | undefined;
  repairDraft?: FindingRepairDraft | null;
  repairCurrent?: boolean;
  /** The review is busy or being read again, so whether the finding is still current is not known yet: Send waits, nothing is dismissed. */
  repairChecking?: boolean;
  /** Runs a fresh board review and shows it, for a finding's repair request that went out of date (R6-23). */
  onFreshReview?: () => void;
  onRepairDraftChange?: (id: string, request: string) => void;
  onRepairSentStateChange?: (id: string, sent: boolean) => void;
  onRepairSent?: (id: string) => void;
  onPlanRecovery?: (source: RecoverySource, context: RecoveryContext) => void;
  onContinueCopy?: (handoff: NonNullable<ChatPresentation["handoff"]>) => void;
  carried?: CarriedThread | null;
  /** Explicit New discards the read-only thread carried from another board, not its saved history. */
  onClearCarried?: () => void;
  /** Told of every change to the thread, so a switch can carry it (D-317). */
  onTurns?: (turns: readonly Turn[]) => void;
  /** A reply this chat sent and watched complete (never one replayed from history, a reload or another config's thread), with the thread as it now reads. */
  onReplyCompleted?: (presentation: ChatPresentation, turns: readonly Turn[]) => void;
  /** Opens a config from its card in a reply, carrying this thread along (D-317). */
  onOpenConfig?: (id: string) => void;
  /** Shows the proposals waiting on this config, from a config card's "Review". */
  onReviewProposals?: () => void;
  /** Shows a layer a reply named (D-468), keeping an open key's draft as the layer strip does. */
  onShowLayer?: (layerId: string) => void;
  /** Pulses one key a reply named (D-468), so it can be found on the board. */
  onFoundKey?: (position: number) => void;
  /** The names of the configs this page can open, so a reply's `{config:…}` marker draws the name it already knows. */
  configNames?: ReadonlyMap<string, string>;
  /** Key changes kept on the board and not applied (D-317); sent with each message so the agent knows them. */
  drafts?: ChatDrafts;
  /** ⌘K commands (D-315): what the typed text can just do, offered above "Ask keyloom". */
  commands?: { find: (text: string) => Command[]; run: (command: Command, drops?: readonly string[]) => boolean | void; showMove?: (move: MovePath | null) => void; pickKey?: RefObject<PickKey | null>; reviewDetail?: string | undefined; reviewItem?: ReviewItem | undefined; layerId?: string | undefined; geometry?: Geometry; draftSlots?: readonly Slot[] };
}

// A page that hands in no config names still reads a marker as words: the id it carries.
const NO_NAMES: ReadonlyMap<string, string> = new Map();
// Within this distance of the end, new text keeps the log pinned to the bottom; scrolled further up, it stays put.
const STICK_PX = 48;
const TYPING_UNAVAILABLE = "Keyloom can’t read press and release times here. Review works without recording.";

export function ChatPanel({ beginViewRequest, variant = "panel", onClose, collapsed = false, onPresentation, sheet = false, token, layoutRef, configName, onActivity, layout, board, revisionId, onHighlightDecision, selection, onRemoveKey, onOpenCombo, onOpenKey, onClearSelection, onRestoreSelection, pinnedId, onPreview, onPin, onApplied, onOpenRelease, commands, drafts = [], initialConversation, continueCopy, repairDraft = null, repairCurrent = false, repairChecking = false, onRepairDraftChange, onRepairSentStateChange, onRepairSent, onPlanRecovery, onContinueCopy, carried: carriedIn = null, onClearCarried, onTurns, onReplyCompleted, onOpenConfig, onReviewProposals, onShowLayer, onFoundKey, configNames, onFreshReview }: Props) {
  const beginView = useRef<() => OpenRequestedView>(() => async () => ({ version: 1, status: "unavailable", reason: "unsupported" }));
  const chat = useChat(token, layoutRef, onContinueCopy, initialConversation, beginViewRequest === undefined ? undefined : () => beginView.current());
  const arrived = useRef(false);
  useEffect(() => {
    if (initialConversation === undefined || arrived.current) return;
    arrived.current = true;
    void chat.open(initialConversation).then((error) => {
      if (error === null && continueCopy) void chat.send("Continue adapting the copied setup.", null);
    });
  }, [initialConversation, continueCopy, chat.open, chat.send]);
  const repairSending = useRef(false);
  const repairSent = repairDraft?.sent === true;
  const repairRunId = useRef<string | null>(null);
  const repairSubmitLock = useRef<string | null>(null);
  const provider = useProviderStatus(token);
  const reloadProvider = useCallback(() => void provider.reload(), [provider.reload]);
  // Opened by an account failure ("The key was refused"): the setup, with that provider's key field open over the saved one.
  const [setupOpen, setSetupOpen] = useState<keyof typeof PROVIDER_NAMES | null>(null);
  const [switchFailure, setSwitchFailure] = useState<{ id: keyof typeof PROVIDER_NAMES; failure: PageFailure; again: () => void } | null>(null);
  // A failed switch belongs to the conversation it was pressed in; another conversation drops its Try again.
  useEffect(() => setSwitchFailure(null), [chat.transcript.conversationId]);
  const { transcript, streaming } = chat;
  // Coming back to the config a thread was about, its own conversation is found again here: show each reply once.
  const carried = useMemo(() => {
    if (carriedIn === null) return null;
    const turns = withoutRepeats(carriedIn.turns, transcript.turns);
    return turns.length === 0 ? null : { ...carriedIn, turns };
  }, [carriedIn, transcript.turns]);
  useEffect(() => {
    onActivity?.(streaming ? { stop: chat.stop } : null);
    return () => onActivity?.(null);
  }, [streaming, chat.stop, onActivity]);
  // The config cards under replies that made configs; their data is read once for the whole thread.
  const madeIds = useMemo(
    () => [...(carried?.turns ?? []), ...transcript.turns].flatMap((turn) => (turn.kind === "assistant" ? madeConfigs(turn.presentation).map((made) => made.id) : [])),
    [carried, transcript.turns],
  );
  const cardData = useConfigCards(token, madeIds, `${layoutRef}:${revisionId}`);
  const configCards: ConfigCards | undefined = onOpenConfig === undefined ? undefined : { data: cardData.data, currentId: layoutRef, origin: carried?.from ?? null, onOpen: onOpenConfig, onReview: onReviewProposals ?? (() => {}), onReadAgain: cardData.reload, token };
  // What a reply's own markers can go to (D-468): the configs this page can open, and the proposals of the thread on screen, each
  // through the seam the cards already use. A carried thread's layers, keys and proposals belong to another config, so only a config
  // it names stays live there — unless the thread is about this very config again, when everything it named still exists on the page.
  const carriedForeign = carried === null || carried.from === undefined || carried.from.id !== layoutRef;
  const proposals = useMemo(
    () => referableProposals(transcript.turns, carriedForeign ? null : carried?.turns ?? null),
    [transcript.turns, carried, carriedForeign],
  );
  const referenceContext = useMemo<ReferenceContext>(
    () => ({
      layout, currentId: layoutRef, configNames: configNames ?? NO_NAMES, proposals,
      actions: {
        ...(onOpenConfig === undefined ? {} : { onOpenConfig }),
        onPin,
        ...(onShowLayer === undefined ? {} : { onShowLayer }),
        ...(onFoundKey === undefined ? {} : { onFoundKey }),
      },
    }),
    [layout, layoutRef, configNames, proposals, onOpenConfig, onPin, onShowLayer, onFoundKey],
  );
  const drawReference = useCallback((reference: Reference) => referenceView(reference, referenceContext), [referenceContext]);
  const drawCarriedReference = useCallback(
    (reference: Reference) => referenceView(reference, carriedForeign ? { ...referenceContext, foreign: true } : referenceContext),
    [referenceContext, carriedForeign],
  );
  const [draft, setDraft] = useState("");
  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);
  // A failed recheck before a repair request is sent, kept with its code and the request it was for (R10-11).
  const [recheckProblem, setRecheckProblem] = useState<{ id: string; failure: PageFailure } | null>(null);
  const [invalidRecovery, setInvalidRecovery] = useState<string | null>(null);
  // A request whose conversation or layout the send's recheck found gone, and which one: it can never be sent (#313 review).
  const [goneRecovery, setGoneRecovery] = useState<{ id: string; what: RecheckGone } | null>(null);
  // A request the send found out of date (`invalidRecovery`) gets the out-of-date words and buttons too, not "check before sending" (R7-14).
  const repairView = repairDraft === null ? null : repairWords("source" in repairDraft ? "proposal" : "buildId" in repairDraft ? "build" : "finding", { sent: repairSent, current: repairCurrent && invalidRecovery !== repairDraft.id, checking: repairChecking, replying: streaming, gone: goneRecovery?.id === repairDraft.id ? goneRecovery.what : null });
  const recheck = recheckProblem !== null && recheckProblem.id === repairDraft?.id ? recheckProblem.failure : null;
  const repairGate = useRef<(id: string, request: string) => boolean>(() => false);
  useLayoutEffect(() => {
    repairGate.current = (id, request) => repairDraft?.id === id && repairDraft.request === request && repairDraft.request.length <= 8000 && repairCurrent && !streaming && !repairDraft.sent && !draft.trim() && drafts.length === 0;
    return () => { repairGate.current = () => false; };
  }, [repairDraft, repairCurrent, streaming, draft, drafts]);
  function planRecovery(source: RecoverySource, context: RecoveryContext) {
    if (repairDraft || draft.trim() || drafts.length) { setRecoveryNotice("Finish or dismiss the existing request and composer/key drafts first. They have been kept."); return; }
    setRecoveryNotice(null);
    onPlanRecovery?.(source, context);
  }
  const planProposal = (proposal: ProposalCard, reasons: string[]) => planRecovery({ kind: "proposal", proposalId: proposal.changeSetId, ...(transcript.conversationId ? { conversationId: transcript.conversationId } : {}) }, proposalContext(proposal, reasons, transcript.turns));
  const [motionPaused, setMotionPaused] = useState(false);
  const findCommands = commands?.find;
  const labSupported = board.firmware !== "kanata";
  const [move, setMove] = useState<{ command: KeyMove; revision: string } | null>(null);
  const draftSlots = commands?.draftSlots ?? drafts;
  const moveLayer = draftSlots.length === 0 && !repairDraft && !streaming && pinnedId === null ? commands?.layerId : undefined;
  const search = useMemo(() => keySearch(layout, board), [layout, board]);
  const canSwitch = variant === "bar" && onShowLayer !== undefined;
  const request = useMemo(() => moveLayer ? search(draft, moveLayer, selection, canSwitch) : null, [draft, moveLayer, selection, canSwitch, search]);
  const choice = variant === "bar" && (request?.kind === "choose-key" || request?.kind === "choose-output" || request?.kind === "choose-layer" || request?.kind === "locate") ? request : null;
  const choiceList = useRef<HTMLDivElement>(null);
  const [watchNotice, setWatchNotice] = useState(false);
  const typingRequest = isWatchTypingRequest(draft) || /^(?:open (?:the )?)?typing lab[.!]?$/i.test(draft.trim());
  const offerReview = !labSupported && typingRequest && watchNotice;
  const commandRows = useMemo((): Command[] => {
    if (streaming || findCommands === undefined) return [];
    if (typingRequest) {
      if (labSupported) return findCommands(draft);
      return offerReview
        ? [{ kind: "review", label: "Review saved layout", detail: "Check for problems with your keys" }]
        : [{ ...TYPING_LAB, label: "Typing options", detail: "This keyboard can’t record timing" }];
    }
    if (request) return request.kind === "key-move" || request.kind === "remap" ? [request] : [];
    return selection === null ? findCommands(draft) : [];
  }, [streaming, findCommands, draft, selection, labSupported, request, typingRequest, offerReview]);
  const firstCommand = commandRows[0];
  const reviewCommand = firstCommand?.kind === "review";
  const returnGuide = reviewCommand ? firstCommand.guide : undefined;
  const [commandAt, setCommandAt] = useState(0);
  const commandList = useRef<HTMLUListElement>(null);
  useLayoutEffect(() => setCommandAt(offerReview ? 0 : defaultCommandIndex(draft, commandRows)), [commandRows, draft, offerReview]);
  useLayoutEffect(() => {
    const list = commandList.current;
    if (!list || list.scrollHeight <= list.clientHeight) return;
    const row = list.children[commandAt];
    if (row) row.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [commandAt, commandRows.length]);
  const currentCommand = commandRows[commandAt];
  const route = movePath(move, currentCommand?.kind === "key-move" || currentCommand?.kind === "remap" ? currentCommand : null, revisionId, moveLayer);
  const showMove = commands?.showMove;
  const { layerId, from } = route ?? {};
  const { to, mode } = route?.kind === "key-move" ? route : {};
  useLayoutEffect(() => {
    if (!showMove || collapsed || layerId === undefined || from === undefined) return;
    showMove(to === undefined || mode === undefined ? { kind: "remap", layerId, from } : { kind: "key-move", layerId, from, to, mode });
    return () => showMove(null);
  }, [showMove, collapsed, layerId, from, to, mode]);
  const runCommand = (command: Command) => {
    if (command.kind === "key-move") {
      setMove({ command, revision: revisionId });
      return;
    }
    if (command.kind === "lab" && !labSupported) {
      setWatchNotice(true);
      input.current?.focus();
      return;
    }
    if (commands && commands.run(command) !== false) setDraft("");
  };
  const onCommandKey = (key: string): boolean => {
    if (choice) {
      focusChoice(choiceList.current, key === "ArrowUp");
      return true;
    }
    if (commandRows.length === 0) return false;
    if (key === "ArrowDown") {
      const last = needsModel ? commandRows.length - 1 : commandRows.length;
      setCommandAt((i) => i > last ? 0 : Math.min(last, i + 1));
    } else if (key === "ArrowUp") setCommandAt((i) => Math.max(0, i - 1));
    else {
      const chosen = commandRows[commandAt];
      if (chosen === undefined) return false;
      runCommand(chosen);
    }
    return true;
  };
  const [view, setView] = useState<"chat" | "history" | "decisions">("chat");
  const [decisionRequest, setDecisionRequest] = useState<{ signal: AbortSignal; resolve: (result: ViewResult) => void; already: boolean } | null>(null);
  const viewNow = useRef(view);
  const viewEpoch = useRef(0);
  const draftNow = useRef(draft);
  useLayoutEffect(() => {
    if (viewNow.current !== view) viewEpoch.current++;
    viewNow.current = view;
    draftNow.current = draft;
  }, [view, draft]);
  const composerEpoch = useRef(0);
  useLayoutEffect(() => { beginView.current = () => {
    const shell = beginViewRequest?.();
    let expected = viewEpoch.current;
    const composerAtSend = composerEpoch.current;
    return async (destination, signal) => {
      if (signal.aborted) return { version: 1, status: "unavailable", reason: "cancelled" };
      if (draftNow.current.trim() !== "" || drafts.length > 0 || composerEpoch.current !== composerAtSend) return { version: 1, status: "unavailable", reason: "draft" };
      if (viewEpoch.current !== expected) return { version: 1, status: "unavailable", reason: "moved" };
      const opened = await shell?.(destination, signal) ?? { version: 1, status: "unavailable", reason: "unsupported" };
      if (opened.status === "unavailable" || destination !== "decisions") return opened;
      if (signal.aborted) return { version: 1, status: "unavailable", reason: "cancelled" };
      const result = await new Promise<ViewResult>((resolve) => {
        const abort = () => resolve({ version: 1, status: "unavailable", reason: "cancelled" });
        signal.addEventListener("abort", abort, { once: true });
        setDecisionRequest({ signal, already: opened.status === "already-open" && viewNow.current === "decisions", resolve: (value) => { signal.removeEventListener("abort", abort); resolve(value); } });
        setView("decisions");
      });
      expected = viewEpoch.current;
      return result;
    };
  }; });
  useLayoutEffect(() => {
    if (!decisionRequest) return;
    decisionRequest.resolve(decisionRequest.signal.aborted ? { version: 1, status: "unavailable", reason: "cancelled" } : view === "decisions" ? { version: 1, status: decisionRequest.already ? "already-open" : "opened" } : { version: 1, status: "unavailable", reason: "moved" });
    setDecisionRequest(null);
  }, [decisionRequest, view]);
  useEffect(() => () => decisionRequest?.resolve({ version: 1, status: "unavailable", reason: "cancelled" }), [decisionRequest]);
  const [modelOpener, setModelOpener] = useState<"composer" | "menu" | null>(null);
  // Bumped when the chat moves between the bar and the panel: the log has a new height, so where it rests is worked out again.
  const [placed, setPlaced] = useState(0);
  const decisions = useDecisions(token, layoutRef, revisionId, view === "decisions");
  const outcomes = useOutcomeQuestions(token, layoutRef);
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  // Where the log was last scrolled to put a card in view. Text that arrives after the card (a closing line) pushes the card down, and while
  // the person has not moved the log since, it is put back (D-452: the proposal and its Apply are what the reply is for).
  const placedAt = useRef<number | null>(null);
  const wasStreaming = useRef(false);

  const chips = useMemo<SelectedKeys | null>(
    () =>
      selection === null
        ? null
        : {
            layerName: layerName(layout, selection.layerId),
            keys: selection.positions.map((position) => ({ position, label: keyLabel(layout, { layerId: selection.layerId, position }) })),
          },
    [layout, selection],
  );

  function send(text: string) {
    const message = text.trim();
    if (message === "" || streaming) return;
    stick.current = true;
    setDraft("");
    onClearSelection();
    // A refusal before the reply starts puts the words back, so nothing the person typed is lost.
    void chat.send(message, selection, (restored) => {
      setDraft((current) => (current === "" ? restored : current));
      if (selection !== null) onRestoreSelection(selection);
    }, drafts);
    input.current?.focus();
  }

  // Follows the reply as it streams unless the person has scrolled up to read. Once the newest reply
  // has proposals or an open question, it stops at the first card instead, so the options are read from the top.
  useEffect(() => {
    const element = log.current;
    if (element === null || element.querySelector(".key-examples")) return;
    const ours = placedAt.current !== null && Math.abs(element.scrollTop - placedAt.current) < 2;
    if (!stick.current && !ours && chat.observationFailure === null) return;
    const active = document.activeElement;
    if (active !== null && active.closest(".agent-work-disclosure") !== null && element.contains(active)) return;
    const replies = element.querySelectorAll<HTMLElement>(".msg-assistant");
    const reply = replies[replies.length - 1];
    const attention = element.querySelector<HTMLElement>(".chat-observation-problem") ?? reply?.querySelector<HTMLElement>(".ask-card:not(.ask-card-done), .chat-problem-inline") ?? undefined;
    const firstCard = attention ?? reply?.querySelector<HTMLElement>(".proposal-group");
    if (firstCard) {
      const view = element.getBoundingClientRect();
      const at = (el: HTMLElement) => element.scrollTop + el.getBoundingClientRect().top - view.top - 8;
      const cardTop = at(firstCard);
      if (variant === "bar") {
        // The bar reads as comp d: the person's own message, then the reply with its option. When both don't fit, the option and its
        // Apply win: it scrolls down until the card's foot is in view, but never past the card's top.
        const asked = [...element.querySelectorAll<HTMLElement>(".msg-user")].at(-1);
        const cardBottom = cardTop + firstCard.getBoundingClientRect().height + 16;
        const start = asked === undefined ? cardTop : at(asked);
        element.scrollTop = Math.min(cardTop, Math.max(start, cardBottom - element.clientHeight));
        placedAt.current = element.scrollTop;
      } else {
        // The final answer leads a successful turn; a question or failure still takes priority. When the answer and its proposal don't both
        // fit, the proposal and its Apply win, as in the bar (D-452: the card is what a short reply is for).
        const cardBottom = cardTop + firstCard.getBoundingClientRect().height + 16;
        element.scrollTop = attention !== undefined || reply === undefined ? cardTop : Math.min(cardTop, Math.max(at(reply), cardBottom - element.clientHeight));
        placedAt.current = element.scrollTop;
      }
      stick.current = false;
      return;
    }
    // In the bar, the person's own message stays above the reply when both fit (comp d); otherwise the newest words win.
    const asked = variant === "bar" ? [...element.querySelectorAll<HTMLElement>(".msg-user")].at(-1) : undefined;
    if (asked !== undefined) {
      const top = element.scrollTop + asked.getBoundingClientRect().top - element.getBoundingClientRect().top - 8;
      if (element.scrollHeight - top <= element.clientHeight) {
        element.scrollTop = top;
        return;
      }
    }
    element.scrollTop = element.scrollHeight;
  }, [transcript.turns, chat.problem, chat.observationFailure, view, placed]);

  // Whether the log scrolls: then the sticky foot sits over the reply, and what passes under it fades (command-bar.css).
  useEffect(() => {
    const element = log.current;
    if (element === null) return;
    const mark = () => {
      element.dataset.overflow = String(element.scrollHeight > element.clientHeight + 1);
    };
    mark();
    const observer = new ResizeObserver(mark);
    observer.observe(element);
    for (const child of element.children) observer.observe(child);
    return () => observer.disconnect();
  }, [transcript.turns, view]);

  // The Stop button leaves the page when the reply ends; hand focus back to the box instead of dropping it.
  useEffect(() => {
    if (wasStreaming.current && !streaming) {
      const active = document.activeElement;
      if (active === null || active === document.body) input.current?.focus();
    }
    wasStreaming.current = streaming;
  }, [streaming]);

  // In the bar, a reply with options shows the first one on the board at once; the tabs switch between them (comp d).
  const newest = transcript.turns.at(-1);
  const activeOperation = newest?.kind === "assistant" ? newest.presentation?.operations.findLast((operation) => operation.status === "running") : undefined;
  const announcement = streaming ? activeOperation?.label ?? "keyloom is replying" : newest?.kind === "assistant" && questionOpen(newest) ? "keyloom needs your answer" : "";
  const newestOpen = openProposalsOnBoard(transcript.turns);
  const revised = useMemo(() => new Set(transcript.turns.flatMap((turn) => (turn.kind === "assistant" ? turn.proposals.flatMap((proposal) => (proposal.supersedes ? [proposal.supersedes] : [])) : []))), [transcript.turns]);
  const newestKey = newestOpen.map((proposal) => proposal.changeSetId).join(",");
  useEffect(() => {
    if (variant !== "bar" || newestOpen.length === 0) return;
    if (newestOpen.some((proposal) => proposal.changeSetId === pinnedId)) return;
    const first = newestOpen[0];
    if (first !== undefined) onPin(first);
    // Only when a new set of options arrives; the person's own choice of tab is not overridden.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variant, newestKey]);

  const apply = useCallback(
    async (proposal: ProposalCard) => {
      const result = await applyChangeSet(token, proposal.changeSetId);
      chat.markApplied(proposal.changeSetId);
      // The apply is done; a failed refresh must not read as a failed apply.
      await onApplied(proposal, result).catch(() => {});
    },
    [token, chat.markApplied, onApplied],
  );

  function showHistory() {
    setView("history");
    void chat.loadHistory();
  }

  // The keys of a decision are only lit while its list is open.
  useEffect(() => {
    if (view !== "decisions") onHighlightDecision(null);
  }, [view, onHighlightDecision]);

  const empty = transcript.turns.length === 0;
  const showLocal = empty && !carried && !chat.problem && !chat.observationFailure;
  const showExample = showLocal && !repairDraft && !draftSlots.length && reviewCommand;
  const reviewItem = showExample && !returnGuide ? commands?.reviewItem : undefined;
  const example = useMemo(() => reviewItem ? rollExample(board, layout, reviewItem) : null, [board, layout, reviewItem]);
  const match = variant === "bar" && empty && !carried && !chat.problem && draft.trim() ? route : null;
  // After the render that holds the finished reply, so what the parent carries along is the whole reply, not the one before its last words.
  const liveCompleted = chat.liveCompleted;
  useEffect(() => {
    if (liveCompleted !== null) {
      onReplyCompleted?.(liveCompleted.presentation, transcript.turns);
      if (repairSent && repairDraft && repairRunId.current === repairDraft.id) {
        repairRunId.current = null;
        repairSubmitLock.current = null;
        onRepairSent?.(repairDraft.id);
      }
    }
    // Once per finished reply; the callback and the turns are read as they are at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveCompleted]);

  async function sendRepair() {
    if (repairDraft === null || !repairCurrent || invalidRecovery === repairDraft.id || streaming || repairSent || repairSubmitLock.current === repairDraft.id || draft.trim() !== "" || drafts.length > 0 || repairDraft.request.trim() === "" || repairDraft.request.length > 8000) return;
    repairSubmitLock.current = repairDraft.id;
    // A notice from an earlier try never stays beside a request that goes out (R10-11).
    setRecoveryNotice(null);
    setRecheckProblem(null);
    const unlock = () => { if (repairSubmitLock.current === repairDraft.id) repairSubmitLock.current = null; };
    // The route's own `not_found` means what was being read is gone, so the request is out of date for good: Send goes off, Dismiss stays.
    let reading: RecheckGone = "layout";
    const failed = (error: unknown) => {
      const gone = recheckGone(error, reading);
      if (gone !== null) { setInvalidRecovery(repairDraft.id); setGoneRecovery({ id: repairDraft.id, what: gone }); } else setRecheckProblem({ id: repairDraft.id, failure: recheckFailure(error) });
      unlock();
    };
    if ("source" in repairDraft && repairDraft.source.conversationId) {
      try {
        const source = repairDraft.source;
        reading = "conversation";
        const detail = await fetchConversation(token, source.conversationId!, new AbortController().signal);
        reading = "layout";
        const head = await fetchLayout(token, layoutRef, new AbortController().signal);
        const current = detail.conversation.layoutId === layoutRef && head.revision.id === repairDraft.headRevisionId && (source.kind === "proposal" ? detail.proposals.some((p) => p.changeSetId === source.proposalId && p.status === "proposed") : declinedProposalCodes(detail.presentations?.find((p) => p.userMessageId === source.userMessageId)).length > 0);
        if (!current) { setInvalidRecovery(repairDraft.id); setRecoveryNotice("The layout or the proposal changed, so this request wasn't sent. It is kept below."); unlock(); return; }
      } catch (error) { failed(error); return; }
    } else if ("source" in repairDraft && repairDraft.source.kind === "proposal") {
      try {
        const source = repairDraft.source;
        const [head, proposals] = await Promise.all([fetchLayout(token, layoutRef, new AbortController().signal), fetchOpenProposals(token, layoutRef)]);
        if (head.revision.id !== repairDraft.headRevisionId || !proposals.some((p) => p.changeSetId === source.proposalId && p.status === "proposed")) { setInvalidRecovery(repairDraft.id); setRecoveryNotice("The layout or the proposal changed, so this request wasn't sent. It is kept below."); unlock(); return; }
      } catch (error) { failed(error); return; }
    }
    if (!repairGate.current(repairDraft.id, repairDraft.request)) { unlock(); return; }
    repairRunId.current = repairDraft.id;
    onRepairSentStateChange?.(repairDraft.id, true);
    chat.newConversation();
    void chat.send(repairDraft.request, null, () => {
      if (repairRunId.current !== repairDraft.id) return;
      repairRunId.current = null;
      repairSubmitLock.current = null;
      onRepairSentStateChange?.(repairDraft.id, false);
    });
  }
  useEffect(() => {
    onTurns?.(transcript.turns);
    // The callback is the parent's setter through a ref; only the turns matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transcript.turns]);
  // A new conversation can't start without a credential for the provider it would use, so say so before anything is typed.
  // A conversation already going keeps working on its own provider.
  const status = provider.status;
  const activeReady = activeProviderReady(status);
  const editingRequest = variant === "bar" && view === "chat" && repairDraft !== null && !repairSent && !streaming && !draft.trim() && !drafts.length && chat.problem === null && !chat.observationFailure;
  const requestNeedsModel = editingRequest && status !== null && !activeReady;
  const needsModel = status !== null && transcript.pinned === null && !activeReady;
  const retryDraft = draft.trim() === "" ? undefined : () => send(draft);
  // A conversation keeps its provider, so switching after an account failure starts a new one with the failed message back in the box.
  const usedProvider = transcript.pinned?.provider ?? status?.active?.provider;
  const answering = status?.providers.find((candidate) => candidate.id === usedProvider);
  const modelName = transcript.pinned ? transcript.pinned.model : status?.active?.model;
  const shortcuts = useMemo(() => {
    if (variant !== "bar" || streaming || !empty || draft.trim() || selection || carried !== null || !findCommands || repairDraft) return [];
    const actions: Command[] = [{ kind: "review", label: "Review this config", detail: commands?.reviewDetail ?? "See checks and suggestions" }];
    if (labSupported) actions.push(sheet ? { ...TYPING_LAB, detail: "Read earlier sessions" } : TYPING_LAB);
    return actions;
  }, [variant, streaming, empty, draft, selection, carried, findCommands, commands?.reviewDetail, labSupported, sheet, repairDraft]);
  const readyOthers = (status?.providers ?? []).filter((p) => p.ready && p.id !== usedProvider).map((p) => ({ id: p.id, name: PROVIDER_NAMES[p.id] }));
  const setup = { token, status, reading: provider.reading, onChanged: provider.replace, onReload: reloadProvider };
  // A message refused for a missing key stays in the box; a ready provider takes it in a new conversation, sent when BK is ready.
  // Every switch says when it fails, and can be asked again (R4-18); until it succeeds nothing else changes.
  const choose = (id: keyof typeof PROVIDER_NAMES, then: () => void) => {
    setSwitchFailure(null);
    void chooseProvider(token, { provider: id }).then((next) => {
      provider.replace(next);
      then();
    }, (error: unknown) => setSwitchFailure({ id, failure: pageFailure(error, "The switch didn't go through."), again: () => choose(id, then) }));
  };
  const retry = {
    pinned: transcript.pinned?.provider ?? null,
    onRetry: retryDraft,
    onSwitch: (id: keyof typeof PROVIDER_NAMES) => choose(id, () => {
      chat.newConversation();
      input.current?.focus();
    }),
  };
  const switchProvider = (id: string) => {
    const lastAsked = transcript.turns.findLast((turn) => turn.kind === "user");
    choose(id as keyof typeof PROVIDER_NAMES, () => {
      chat.newConversation();
      setView("chat");
      // A retried switch can land after BK has typed something new: his newer words stay.
      setDraft((current) => current.trim() !== "" ? current : lastAsked?.kind === "user" ? lastAsked.text : "");
      input.current?.focus();
    });
  };

  // Reading the conversation again brings its proposals' statuses up to date, so a card applied or set aside elsewhere says so (R6-06).
  const readProposals = async () => {
    const id = transcript.conversationId;
    if (id === null) return;
    const failed = await chat.open(id);
    // null: shown; undefined: replaced by another open, which says its own outcome.
    // Rejected with its code, so the card's own failure box offers Restart keyloom where reading again can't pass (R8-03).
    if (failed !== null && failed !== undefined) throw failureError(failed);
  };

  // A revised-proposal request that went out of date (R7-14): the proposal's card holds the recovery action, so this drops the request and
  // shows the card, in its conversation or in the open proposals. A conversation that can't be opened keeps the request and says why.
  const showProposal = async (id: string, source: RecoverySource) => {
    if (source.conversationId !== undefined && source.conversationId !== transcript.conversationId) {
      const failed = await chat.open(source.conversationId);
      if (failed === undefined) return;
      if (failed !== null) { setRecoveryNotice(`keyloom couldn't open that proposal's conversation. ${failed.message} Your request is kept.`); return; }
    }
    setRecoveryNotice(null);
    onRepairSent?.(id);
    if (source.conversationId === undefined) onReviewProposals?.();
    else setView("chat");
  };

  const newConversation = () => {
    if (streaming) return;
    chat.newConversation();
    onClearCarried?.();
    setView("chat");
    input.current?.focus();
  };
  // A full or refused conversation sends BK to a new one; the message it couldn't answer goes with him, unless he has typed newer words.
  const startOverWithLastMessage = () => {
    if (streaming) return;
    const lastAsked = transcript.turns.findLast((turn) => turn.kind === "user");
    newConversation();
    setDraft((current) => current.trim() !== "" ? current : lastAsked?.kind === "user" ? lastAsked.text : "");
  };
  const providerForRequest = status?.providers.find((candidate) => candidate.id === status.active?.provider);
  const modelButton = (
    <button type="button" className="chat-model" aria-haspopup="dialog" aria-expanded={modelOpener === "composer"} onClick={() => setModelOpener(modelOpener === "composer" ? null : "composer")}>
      {needsModel ? <SlidersHorizontal size={14} aria-hidden="true" /> : <Cpu size={14} aria-hidden="true" />}
      <span>{editingRequest ? (providerForRequest ? providerName(providerForRequest) : "Chat settings") : needsModel ? "Chat settings" : answering ? providerName(answering) : usedProvider ? PROVIDER_NAMES[usedProvider] : "Chat settings"}</span>
      {editingRequest ? <small>{status?.active?.model}</small> : !needsModel && modelName ? <small title={modelName}>{modelName}</small> : null}
    </button>
  );
  const barMenu =
    variant !== "bar" ? null : (
      <Menu trigger={<Ellipsis size={16} aria-hidden="true" />} label="More" align="end" triggerClassName="bar-more">
        {(close) => (
          <>
            <button type="button" role="menuitem" className="menu-item" disabled={streaming} onClick={() => { close(); newConversation(); }}>
              <SquarePen size={14} aria-hidden="true" />
              <span className="menu-item-label">New conversation</span>
            </button>
            <button type="button" role="menuitem" className="menu-item" onClick={() => { close(); showHistory(); }}>
              <MessagesSquare size={14} aria-hidden="true" />
              <span className="menu-item-label">Conversations</span>
            </button>
            <button type="button" role="menuitem" className="menu-item" onClick={() => { close(); setView("decisions"); }}>
              <ScrollText size={14} aria-hidden="true" />
              <span className="menu-item-label">Decisions</span>
            </button>
            <button type="button" role="menuitem" className="menu-item" onClick={() => { close(); setModelOpener("menu"); }}>
              <Cpu size={14} aria-hidden="true" />
              <span className="menu-item-label">Chat settings…</span>
            </button>
          </>
        )}
      </Menu>
    );
  const escape = () => onClose?.();
  const newestFailed = newest?.kind === "assistant" && newest.failure !== null;
  // Anything that needs reading or a choice opens the bar over the board even in a short window; the folded line is for the common
  // case, an option to apply or a message to type.
  const lineProposal = newestOpen.find((proposal) => proposal.changeSetId === pinnedId) ?? newestOpen[0];
  // ⌘K opens in the side column from the first keystroke (D-318): a bar at the stage's foot covered the layer strip and made a
  // conversation scroll in a few lines while the sides stood empty (BK, 2026-10-16). The phone keeps its bottom sheet.
  const presentation: "bar" | "panel" = sheet || variant === "bar" ? "panel" : "bar";
  // The folded line existed only to keep the foot bar off a short board; the side column doesn't cover the board, so it never folds.
  const folded = presentation === "bar" && collapsed && view === "chat" && !needsModel && chat.problem === null && !newestFailed && !streaming && (lineProposal !== undefined || empty);
  const localStart = variant === "bar" && moveLayer !== undefined && empty && !draft.trim() && !carried && !chat.problem && !folded;
  const pickExample = (text: string) => {
    composerEpoch.current++;
    setDraft(text);
    input.current?.focus();
  };
  function revealOptions(panel: HTMLDetailsElement) {
    const list = log.current;
    if (!panel.open || !list) return;
    const start = panel.getBoundingClientRect().top;
    const end = panel.querySelector("button, input")?.getBoundingClientRect().bottom ?? start;
    list.scrollTop += Math.max(start, end + 8 - list.clientHeight) - list.getBoundingClientRect().top;
  }
  const prompts = empty && !needsModel && !draft.trim() && !chat.problem && !carried && !folded
    ? <EmptyChat selection={chips} promptsOnly={!!localStart && (!selection || selection.positions.length <= 2)} onPick={pickExample} />
    : null;
  useEffect(() => {
    if (variant === "bar" && !sheet) onPresentation?.(presentation);
    // The panel is laid out after this render; rest the log once it has its height.
    const frame = window.requestAnimationFrame(() => {
      stick.current = true;
      setPlaced((count) => count + 1);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [variant, presentation, onPresentation]);

  return (
    <section className="chat" data-streaming={streaming} data-variant={variant} data-presentation={variant === "bar" ? presentation : undefined} data-folded={folded} data-overlap={variant === "bar" && collapsed && !folded && presentation === "bar"} aria-label="Ask keyloom">
      {variant === "bar" ? (
        <ProviderPicker token={token} reading={provider.reading} status={provider.status} pinned={editingRequest ? null : transcript.pinned} onChanged={provider.replace} onReload={reloadProvider} menuOpened={{ open: modelOpener !== null, onClose: () => setModelOpener(null) }} />
      ) : null}
      {/* The bar hides the panel's head, so its states' h3s keep a parent heading for a screen reader. */}
      {variant === "bar" ? <h2 className="sr-only">Ask keyloom</h2> : null}
      <header className="chat-head" hidden={variant === "bar"}>
        <h2>Chat</h2>
        <button
          type="button"
          className="button chat-new"
          disabled={streaming}
          onClick={newConversation}
        >
          <SquarePen size={14} aria-hidden="true" />
          New
        </button>
        <div className="chat-head-actions">
          <button type="button" className="button" aria-pressed={view === "decisions"} onClick={() => setView(view === "decisions" ? "chat" : "decisions")}>
            <ScrollText size={14} aria-hidden="true" />
            Decisions
          </button>
          <button type="button" className="button" aria-pressed={view === "history"} onClick={() => (view === "history" ? setView("chat") : showHistory())}>
            <MessagesSquare size={14} aria-hidden="true" />
            Conversations
          </button>
        </div>
      </header>

      {view === "chat" && variant !== "bar" ? <ProviderPicker token={token} reading={provider.reading} status={provider.status} pinned={transcript.pinned} onChanged={provider.replace} onReload={reloadProvider} /> : null}
      {view !== "chat" ? null : (
        <div className="chat-context">
          <p><strong>{board.name}</strong> · {configName ?? layoutRef}</p>
          {streaming ? <AgentMotionToggle paused={motionPaused} onChange={setMotionPaused} /> : null}
          {variant !== "bar" ? null : (
            <div className="conversation-actions">
              <button type="button" aria-label="Conversations" title="Conversations" onClick={showHistory}><MessagesSquare size={16} aria-hidden="true" /></button>
              <button type="button" aria-label="New conversation" title="New conversation" disabled={streaming} onClick={newConversation}><SquarePen size={16} aria-hidden="true" /></button>
              <button type="button" aria-label="Close (Esc)" title="Close (Esc)" onClick={escape}><X size={17} aria-hidden="true" /></button>
            </div>
          )}
        </div>
      )}

      {view === "decisions" ? (
        <DecisionsView
          token={token}
          state={decisions.state}
          layout={layout}
          onBack={() => setView("chat")}
          onReload={decisions.reload}
          onHighlight={onHighlightDecision}
          onEdit={decisions.edit}
          onRetire={decisions.retire}
          onOpenConversation={async (id) => {
            const error = await chat.open(id);
            if (error === null) setView("chat");
            return error;
          }}
        />
      ) : view === "history" ? (
        <ConversationList
          token={token}
          history={chat.history}
          currentId={transcript.conversationId}
          onBack={() => setView("chat")}
          onReload={() => void chat.loadHistory()}
          onOpen={async (id) => {
            const error = await chat.open(id);
            if (error === null) setView("chat");
            return error;
          }}
        />
      ) : folded && lineProposal !== undefined ? (
        <div className="bar-line">
          <ProposalCardView
            proposal={lineProposal}
            layout={layout}
            board={board}
            pinned={lineProposal.changeSetId === pinnedId}
            onPreview={onPreview}
            onPin={onPin}
            onApply={apply}
            onAskAgain={planProposal}
            onOpenRelease={onOpenRelease}
            onReadAgain={streaming ? undefined : readProposals}
            token={token}
            compact
            line
          />
          {barMenu}
          <button type="button" className="bar-esc" onClick={escape} aria-label="Close (Esc)">esc</button>
        </div>
      ) : (
        <>
          <p className="sr-only" role="status">{announcement}</p>
          {folded || editingRequest ? null : <OutcomeQuestions token={token} questions={outcomes.questions} onAnswer={outcomes.answer} />}
          <div
            hidden={folded || editingRequest || (showLocal && (!!choice || offerReview || !!example || (showExample && !!returnGuide)))}
            ref={log}
            className="chat-log"
            role="log"
            aria-live="polite"
            aria-relevant="additions"
            aria-busy={streaming}
            aria-label="Conversation"
            tabIndex={0}
            onScroll={(event) => {
              const el = event.currentTarget;
              stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < STICK_PX;
              if (placedAt.current !== null && Math.abs(el.scrollTop - placedAt.current) >= 2) placedAt.current = null;
            }}
          >
            {match && <MoveKeys move={match} board={board} geometry={commands?.geometry} layout={layout} compact={sheet} />}
            {localStart && !selection && <KeyExamples layout={layout} layerId={moveLayer} search={search}
              canLocate={canSwitch} compact={sheet} showMove={showMove} onPick={pickExample} />}
            {localStart && selection ? (
              <KeyShortcuts
                board={board} geometry={commands?.geometry} compact={sheet}
                layout={layout} layerId={moveLayer} selection={selection} onEdit={onOpenKey} onPreview={runCommand}
              />
            ) : null}
            {shortcuts.length === 0 || chat.problem !== null ? null : (
              <nav className="chat-local-actions" aria-label="For this config">
                {shortcuts.map((command) => (
                  <button key={command.kind} type="button" onClick={() => runCommand(command)}>
                    <CommandIcon kind={command.kind} />
                    <span><strong>{command.kind === "review" ? <>Review<span> this config</span></> : command.label}</strong><small>{command.detail}</small></span>
                    <ArrowRight size={14} aria-hidden="true" />
                  </button>
                ))}
              </nav>
            )}
            {request?.kind === "no-match" && !chat.problem && <p role="status" className="chat-draft-hint">{request.message}</p>}
            {needsModel && chat.problem === null && variant === "bar" ? (
              <>
              {draft.trim() && !currentCommand && !request ? <p className="chat-draft-hint">{
                draftSlots.length ? (draftSlots.length === 1 ? "Save or discard your unfinished edit first." : "Save or discard your unfinished edits first.")
                  : !moveLayer ? "Finish your current edit before changing another key. You can still open History."
                  : selection?.positions.length === 1 ? "Try “Make this key Escape” or select a second key to swap or copy."
                    : selection ? "Select two keys and type “swap” to preview the change."
                      : "Type “Review” to check this layout, or pick two keys to swap or copy. For other questions, set up chat."
              }</p> : null}
              <details className="chat-model-setup" hidden={!!match} onToggle={(event) => revealOptions(event.currentTarget)}>
                <summary><SlidersHorizontal size={16} aria-hidden="true" />Set up chat</summary>
                {offersPicker(status) ? (
                  <div className="bar-needs-model">
                    <p>{PROVIDER_NAMES[status.active?.provider ?? "anthropic"]} needs setup. Choose a model that is ready, or set this one up.</p>
                    <div className="bar-ready">
                      {status.providers.filter((candidate) => candidate.ready).map((candidate) => (
                        <button key={candidate.id} type="button" className="bar-ready-choice" onClick={() => choose(candidate.id, () => {})}>
                          Use {PROVIDER_NAMES[candidate.id]}
                          <span>{candidate.defaultModel}</span>
                        </button>
                      ))}
                    </div>
                    <ModelSetup {...setup} only={[status.active?.provider ?? "anthropic"]} />
                  </div>
                ) : <ModelSetup {...setup} />}
              </details>
              </>
            ) : needsModel && chat.problem === null ? (
              <MissingKey setup={setup} />
            ) : match ? null : empty && chat.problem === null && carried === null ? (
              draft.trim() ? <p className="chat-draft-hint">{chips ? "Your selected keys go with this message." : "Select keys to include them in your message."} You can review any proposed changes before you apply them.</p>
                : localStart && !selection ? <details className="chat-model-setup" onToggle={(event) => revealOptions(event.currentTarget)}>
                  <summary><Lightbulb size={16} aria-hidden="true" />More ideas</summary>
                  {prompts}
                </details>
                  : prompts
            ) : (
              <>
              {carried === null ? null : <CarriedThreadView thread={carried} boardName={board.name.replace(/ keyboard \(ANSI\)$/, "")} {...(configCards === undefined ? {} : { configCards })} reference={drawCarriedReference} />}
              {transcript.turns.map((turn) =>
                turn.kind === "user" ? (
                  <UserMessage
                    key={turn.id}
                    turn={turn}
                    layout={layout}
                    onSelectKeys={onRestoreSelection}
                  />
                ) : (
                  <AssistantMessage
                    key={turn.id}
                    token={token}
                    turn={turn}
                    layout={layout}
                    board={board}
                    pinnedId={pinnedId}
                    onPreview={onPreview}
                    onPin={onPin}
                    onApply={apply}
                    onRemovePriority={chat.removePriority}
                    onAskAgain={planProposal}
                    {...(() => {
                      const codes = turn.proposals.length ? [] : declinedProposalCodes(turn.presentation);
                      const goal = owningRequest(transcript.turns, turn);
                      const owner = turn.userMessageId ?? turn.presentation?.userMessageId;
                      if (!codes.length || !goal || !owner || !transcript.conversationId || turn.phase === "streaming") return {};
                      const reasons = refusalReasons(codes);
                      return { refusalRecovery: { reasons, onPlan: () => planRecovery({ kind: "refusal", conversationId: transcript.conversationId!, userMessageId: owner }, { title: "Refused proposal", goal, goalBasis: "request", reasons }) } };
                    })()}
                    onOpenRelease={onOpenRelease}
                    onRetry={() => void chat.retry()}
                    onAnswer={(toolUseId, text) => void chat.answer(toolUseId, text)}
                    busy={streaming}
                    switchTo={readyOthers}
                    onSwitch={switchProvider}
                    onSetUpModel={() => setSetupOpen(usedProvider ?? "anthropic")}
                    onSetUpOther={() => setSetupOpen(usedProvider === "anthropic" ? "openrouter" : "anthropic")}
                    onOpenHistory={showHistory}
                    onReadProposals={readProposals}
                    onNewConversation={startOverWithLastMessage}
                    creditsUrl={usedProvider === "anthropic" || usedProvider === "openrouter" ? CREDITS_PAGES[usedProvider] : undefined}
                    compact={variant === "bar"}
                    motionPaused={motionPaused}
                    revised={revised}
                    reference={drawReference}
                    {...(configCards === undefined ? {} : { configCards })}
                  />
                ),
              )}
              </>
            )}
            {setupOpen === null || needsModel ? null : (
              <section className="chat-setup-inline" aria-label="Set up a model">
                <div className="chat-setup-head">
                  <strong>Set up a model</strong>
                  <button type="button" className="icon-button" aria-label="Close model setup" onClick={() => setSetupOpen(null)}>
                    <X size={16} aria-hidden="true" />
                  </button>
                </div>
                <ModelSetup {...setup} replacing={setupOpen} />
              </section>
            )}
            {chat.observationFailure === null ? null : <div className="chat-problem chat-observation-problem" role="alert"><div className="chat-problem-body">
              <strong>Can't read the saved reply</strong>
              <p>{chat.observationFailure.message}</p>
              <p>Resume reading this reply without sending your request again.</p>
              <div className="chat-problem-actions">
                <RetryOrRestart token={token} failure={chat.observationFailure} onRetry={chat.resumeObservation} retryLabel="Resume reply" />
                <button type="button" className="button" onClick={showHistory}>Open history</button>
              </div>
            </div></div>}
            {chat.problem === null ? null : <ProblemNotice problem={chat.problem} setup={setup} retry={retry} onStop={streaming ? chat.stop : undefined} onDismiss={chat.dismissProblem} />}
            {switchFailure === null ? null : <SwitchFailed token={token} to={switchFailure.id} failure={switchFailure.failure} onRetry={switchFailure.again} onDismiss={() => setSwitchFailure(null)} />}
          </div>
          {choice && <KeyChoices
            key={JSON.stringify([draft, choice.layerId, selection?.positions, revisionId])}
            openKey={onOpenKey} openCombo={onOpenCombo}
            choice={choice} list={choiceList} layout={layout} board={board} geometry={commands?.geometry}
            onShowLayer={(id) => { onShowLayer?.(id); input.current?.focus(); }}
            pickKey={move || collapsed ? undefined : commands?.pickKey}
            onPreview={move || collapsed ? undefined : showMove} onChoose={runCommand}
            onEditText={() => input.current?.focus()} onAsk={needsModel ? undefined : () => send(draft)}
          />}
          {example && <KeyExample layout={layout} layerId={example.layerId} first={example.first} second={example.next} action="roll" words={rollRisk(layout, example)} />}
          {showExample && returnGuide && <KeyExample layout={layout} layerId={returnGuide.baseId} first={returnGuide.hold} second={returnGuide.tap}
            waitMs={returnGuide.waitMs} action="hold" words={`Start with all keys up. Keep holding ${keyLabel(layout, { layerId: returnGuide.baseId, position: returnGuide.hold })} until you release ${keyLabel(layout, { layerId: returnGuide.baseId, position: returnGuide.tap })}.`} />}
          {offerReview && commandRows.length > 0 && <p className="chat-local-notice" role="status">{TYPING_UNAVAILABLE}</p>}
          {commandRows.length === 0 ? null : (
            <ul ref={commandList} className="bar-commands" aria-label="Commands" data-review={reviewCommand || undefined} data-pair={commandRows.length === 1 && (commandRows[0]?.kind === "key-move" || commandRows[0]?.kind === "remap")}>
              {commandRows.map((command, i) => (
                <li key={`${command.kind}:${"id" in command ? command.id : ""}`} data-current={commandAt === i}>
                  <button type="button" className="bar-command" aria-current={commandAt === i} onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setCommandAt(i)} onClick={() => runCommand(command)}>
                    <CommandIcon kind={command.kind} />
                    <span className="bar-command-label">{command.label}</span>
                    <span className="bar-command-detail">{command.kind === "review" && !command.guide ? commands?.reviewDetail ?? command.detail : command.detail}</span>
                    {commandAt === i ? <kbd className="bar-command-key">↵</kbd> : null}
                  </button>
                </li>
              ))}
              {!needsModel && <li data-current={commandAt === commandRows.length}>
                <button type="button" className="bar-command" aria-current={commandAt === commandRows.length} onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setCommandAt(commandRows.length)} onClick={() => send(draft)}>
                  <MessageSquare size={14} aria-hidden="true" />
                  <span className="bar-command-label">Ask keyloom</span>
                  <span className="bar-command-detail">“{draft.trim()}”</span>
                  {commandAt === commandRows.length ? <kbd className="bar-command-key">↵</kbd> : null}
                </button>
              </li>}
            </ul>
          )}
          {move && createPortal(<KeyMovePreview
            key={move.command.mode === "copyHold" ? "hold" : move.command.mode === "copy" ? "copy" : "swap"}
            move={move.command} layout={layout} board={board} geometry={commands?.geometry}
            token={token} layoutRef={layoutRef} revisionId={revisionId}
            stale={route === null}
            onPreviewHold={() => {
              if (route?.kind !== "key-move") return;
              const hold = holdMove(layout, route.layerId, route.from, route.to);
              if (hold) runCommand(hold);
            }}
            onPreviewSwap={(tapsOnly) => {
              if (route?.kind !== "key-move") return;
              const swap = tapsOnly ? tapMove(layout, route.layerId, route.from, route.to) : moveBetween(layout, route.layerId, route.from, route.to, false);
              if (swap) runCommand(swap);
            }}
            onConfirm={(drops) => {
              if (commands && commands.run(move.command, drops) !== false) setDraft("");
            }}
            onClose={() => setMove(null)}
          />, document.body)}
          {draftSlots.length > 0 && <DraftKeys layout={layout} slots={draftSlots} drafts={drafts} onEdit={onOpenKey} canSend={!needsModel} />}
          {editingRequest ? (
            <div className="repair-provider">
              {modelButton}
              {requestNeedsModel && <span>Set up a model to send this request.</span>}
            </div>
          ) : <Composer
            onCommandKey={onCommandKey}
            value={draft}
            onChange={(text) => { composerEpoch.current++; setWatchNotice(false); setDraft(text); }}
            onSend={() => send(draft)}
            onStop={chat.stop}
            streaming={streaming}
            selection={chips}
            onRemoveKey={onRemoveKey}
            {...(onOpenKey === undefined ? {} : { onOpenKey })}
            onClearSelection={onClearSelection}
            inputRef={input}
            blockedReason={needsModel ? "Find a key or try a command. Set up chat for other questions." : null}
            {...(variant === "bar" ? { quiet: { model: modelButton, command: choice?.kind === "locate" ? "Review search results" : choice?.kind === "choose-layer" ? "Choose a layer" : choice ? "Choose a key" : commandRows[commandAt]?.label, menu: barMenu, placeholder: empty ? (needsModel ? "Find or change a key" : "Ask or change a key") : "Reply, or ask for something else" } } : {})}
          />}
        </>
      )}
      {view === "chat" || !streaming ? null : <div className="chat-stop-footer"><span>Working on {board.name}</span><ChatStopButton onStop={chat.stop} /></div>}
      {recoveryNotice === null ? null : <p role="status">{recoveryNotice}</p>}
      {repairDraft === null ? null : <section className="repair-request" data-editing={editingRequest} aria-label="Repair request" tabIndex={0}>
        <div className="repair-body">
        <h3 className="repair-request-title">{"source" in repairDraft ? "Revise this proposal" : "buildId" in repairDraft ? "Ask about the failed build" : "Ask about this finding"}</h3>
        {"source" in repairDraft ? <details><summary>{repairDraft.context.goalBasis === "request" ? "Original request" : "Saved intent (not a verbatim request)"}</summary><p>{repairDraft.context.goal}</p></details> : null}
        <p className="repair-request-scope">{repairView?.scope}</p>
        {repairDraft.request.length > 8000 ? <p role="status">This request exceeds 8000 characters. Edit it shorter before sending; the original source has not changed.</p> : null}
        {draft.trim() || drafts.length ? <p>Finish or clear your composer and key drafts before sending this request. They have been kept.</p> : null}
        <label htmlFor="repair-request-text">Request</label>
        <textarea id="repair-request-text" name="repair" autoComplete="off" value={repairDraft.request} onChange={(event) => onRepairDraftChange?.(repairDraft.id, event.currentTarget.value)} disabled={repairSent} rows={5} />
        {recheck === null ? null : (
          <div className="repair-request-problem" role="alert">
            <p>{recheck.message}</p>
            <div className="unexpected-actions"><UnexpectedWayOut token={token} failure={recheck} primary={failsAgain(recheck)} /></div>
          </div>
        )}
        </div>
        <div className="repair-request-actions">
          <button type="button" className="bar-apply" disabled={requestNeedsModel || !repairCurrent || invalidRecovery === repairDraft.id || failsAgain(recheck) || streaming || draft.trim() !== "" || drafts.length > 0 || repairSent || repairDraft.request.trim() === "" || repairDraft.request.length > 8000} onClick={sendRepair}>Send request</button>
          {repairView?.offer === "open_history" ? <button type="button" className="sheet-action" onClick={showHistory}>Open history</button> : null}
          {repairView?.offer === "show_proposal" && "source" in repairDraft ? <button type="button" className="sheet-action" disabled={repairView.offerWaits !== undefined} onClick={() => void showProposal(repairDraft.id, repairDraft.source)}>Dismiss and show the proposal</button> : null}
          {repairView?.offerWaits === undefined ? null : <p className="blocked-reason">{repairView.offerWaits}</p>}
          {repairView?.offer === "fresh_review" && onFreshReview !== undefined ? <button type="button" className="sheet-action" onClick={() => { onRepairSent?.(repairDraft.id); onFreshReview(); }}>Dismiss and run a fresh review</button> : null}
          <button type="button" className="sheet-action" onClick={() => onRepairSent?.(repairDraft.id)}>{repairView?.dismissLabel}</button>
        </div>
      </section>}
    </section>
  );
}

function CommandIcon({ kind }: { kind: Command["kind"] }) {
  const Icon = { "key-move": ArrowRightLeft, remap: SquarePen, review: ClipboardCheck, "sync-status": Keyboard, proposals: ScrollText, lab: Activity, "new-config": Plus, switch: ArrowRightLeft, "put-on": Keyboard, settings: SlidersHorizontal, history: History, library: Library, combos: Spline, heatmap: Flame }[kind];
  return <Icon size={14} aria-hidden="true" />;
}
