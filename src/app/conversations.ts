// Use cases for talking to the agent: send a message, list and show conversations (03, 10).
import { conversationCopyContext, copyHandoff } from "./copy-context.ts";
import type { AgentView, ViewResult } from "../agent/open-view.ts";
import type { RunFailure, ViewIntent } from "../persistence/chat-presentations.ts";
import type { CopyHandoff, PutInput, PutResult } from "../agent/ports.ts";
import { type AgentModel, type ContentBlock, type ModelMessage } from "../agent/model.ts";
import { neutralBlock } from "../agent/blocks.ts";
import type { ProviderId } from "../agent/provider.ts";
import { type AskedQuestion, StoredQuestionSchema, ASK_USER } from "../agent/tools/ask-user.ts";
import { type TurnOutcome, type TurnStatus, runAgentTurn } from "../agent/run-turn.ts";
import { type Draft, typedText, userMessageText } from "../agent/prompt.ts";
import type { DecisionDraft } from "../layout/change.ts";
import type { Usage } from "../agent/model.ts";
import {
  type ConversationRow, type MessageRow, type Selection, findConversation, insertConversation, insertMessage, listConversations, listMessages, updateConversationModel,
} from "../persistence/conversations.ts";
import { type ChangeSetRow, listConversationChangeSets } from "../persistence/change-sets.ts";
import { type DecisionRow, type Subject, listConversationPriorities } from "../persistence/decisions.ts";
import { appendLog } from "../persistence/log.ts";
import { transact } from "../persistence/transaction.ts";
import type { ValidationResult } from "../validation/result.ts";
import { ValidationResultSchema } from "../validation/result.ts";
import { createAgentPorts } from "./agent-ports.ts";
import { answerResult } from "./answer-after-move.ts";
import { appliedProposalIds, closingResult, isClosedAnswer, isSkippedAnswer, openQuestion } from "./question-skip.ts";
import type { TransferReport } from "./copy-report.ts";

export { openQuestion };
import { type ProposalCard, toCard } from "./proposal-card.ts";
import { defaultAgentModel } from "./chat-model.ts";
import type { App } from "./context.ts";
import { BusyError, ModelError, NotFoundError, UsageError } from "./errors.ts";
import { getLayout } from "./layouts.ts";
import { selectLayers } from "./render.ts";
import { chatPresentation, unobservedPresentation, resolvePresentedQuestion, type Presentation } from "./chat-presentation.ts";
import { listPresentations } from "../persistence/chat-presentations.ts";
import { conversationAccounting, conversationPreparations, conversationRun } from "../persistence/agent-runs.ts";

export type { ProposalCard } from "./proposal-card.ts";

/** A priority BK stated, as the chat shows it: a chip with a remove button. */
export type PriorityCard = {
  id: string;
  priorityKind: NonNullable<DecisionRow["priorityKind"]>;
  statement: string;
  reason: string;
  subject: Subject;
  /** BK's messages it came from (08), so a reopened conversation can show the chip under the right reply. */
  sourceMessageIds: string[];
  createdAt: number;
};

export type ChatEvent =
  | { type: "presentation"; presentation: Presentation }
  | { type: "start"; conversationId: string; messageId: string }
  | { type: "text"; delta: string }
  | { type: "tool"; name: string }
  | { type: "proposal"; proposal: ProposalCard }
  | { type: "priority"; priority: PriorityCard }
  | { type: "done"; outcome: ChatOutcome };

/** A question the agent asked BK, as the chat shows it: the options as buttons; `answer` is null while it is open (D-381). */
export type QuestionCard = {
  toolUseId: string;
  kind?: AskedQuestion["kind"];
  question: string;
  options: { id?: string; label: string; description?: string; recommended?: boolean }[];
  /** What matters for this choice (D-452); absent on a question stored before it. */
  considerations?: string[];
  /** Where this question sits in the run; absent on a question stored before D-452. The card shows "Question n of m" when `of` is 2 or more. */
  step?: { n: number; of: number };
  /** BK applied the proposal this question refines instead of answering it (D-452). */
  skipped?: boolean;
  /** BK applied another proposal of the conversation instead of answering, so the question was closed (D-452). */
  closed?: boolean;
  /** The change set this question refines; applying that one skips it, and applying any other closes it. Absent when it refines nothing. */
  refines?: string;
  placeholder?: string;
  targetBoard?: string;
  targetLayer?: string;
  allowedPositions?: number[];
  allowedLayers?: string[];
  allowedKeyboards?: string[];
  allowOther: boolean;
  answer: string | null;
};

export type ChatOutcome = {
  handoff?: CopyHandoff;
  conversationId: string;
  /** The IDs of the messages stored for this turn, BK's first. */
  messageIds: string[];
  status: TurnStatus;
  text: string;
  proposals: ProposalCard[];
  priorities: PriorityCard[];
  /** Set with the status `awaiting_answer`. */
  question?: QuestionCard;
  provider: ProviderId;
  model: string;
  effort: string;
  usage: Usage;
  /** What the provider charged, when it reports a figure. */
  costUsd?: number;
  iterations: number;
};

export type SendMessageInput = {
  openView?: (view: AgentView, publish: (intent: ViewIntent) => void) => Promise<ViewResult>;
  presentationVersion?: 1;
  /** BK's words. Exactly one of this and `answer`. */
  message?: string;
  /** The answer to the question the conversation is waiting on; it becomes that tool call's result (D-382). */
  answer?: { toolUseId: string; text: string };
  conversationId?: string;
  /** `layer` is an ID, index or name, as for `layout show --layer`. */
  selection?: { layer: string; positions: number[] };
  /** Key changes drafted on the board and not applied (D-317); the agent is told of them with the message. */
  drafts?: Draft[];
  model?: AgentModel;
  /** `--provider`: which provider answers when `model` isn't given. */
  provider?: ProviderId;
  maxIterations?: number;
  onEvent?: (event: ChatEvent) => void;
  signal?: AbortSignal;
};

const TITLE_LENGTH = 60;

/** The first words of the first message, cut at a word, never mid-word (P3 review). */
export function conversationTitle(message: string): string {
  const text = message.trim().replace(/\s+/g, " ");
  if (text.length <= TITLE_LENGTH) return text;
  const cut = text.slice(0, TITLE_LENGTH + 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > TITLE_LENGTH / 2 ? cut.slice(0, space) : text.slice(0, TITLE_LENGTH)).replace(/[,;:.–-]+$/, "")}…`;
}

// Reserve the conversation before storing input, then identify the one message owning live work.
// A null reservation still excludes a second request, but cannot make an older projection live.
const answering = new Map<string, string | null>();


/**
 * The options in the order BK sees them: the recommended one first and the only one marked, whatever order the model sent (D-452). The
 * stored call keeps the model's order, because a provider replays it exactly; this is applied each time the question is shown, so a question
 * stored before D-452 reads the same way. With none marked, the first is the recommendation unless it says it is not.
 */
export function recommendedFirst<T extends { recommended?: boolean | undefined }>(options: readonly T[]): T[] {
  const marked = options.findIndex((o) => o.recommended === true);
  const at = marked >= 0 ? marked : options.findIndex((o) => o.recommended !== false);
  if (at < 0) return [...options];
  const unmarked = options.filter((_, i) => i !== at).map(({ recommended: _dropped, ...rest }) => rest as unknown as T);
  return [{ ...options[at], recommended: true } as T, ...unmarked];
}

const cardOf = (q: AskedQuestion, toolUseId: string, answer: string | null, refines?: string): QuestionCard => {
  const card: QuestionCard = {
    toolUseId,
    question: q.question,
    options: recommendedFirst(q.options ?? []).map((opt) => {
      const o: { id?: string; label: string; description?: string; recommended?: boolean } = { label: opt.label };
      if (opt.id) o.id = opt.id;
      if (opt.description) o.description = opt.description;
      if (opt.recommended === true) o.recommended = true;
      return o;
    }),
    allowOther: q.allowOther === true,
    answer,
  };
  if (isSkippedAnswer(answer)) card.skipped = true;
  if (isClosedAnswer(answer)) card.closed = true;
  if (refines !== undefined) card.refines = refines;
  if (q.kind) card.kind = q.kind;
  if (q.considerations) card.considerations = q.considerations;
  if (q.step) card.step = q.step;
  if (q.placeholder) card.placeholder = q.placeholder;
  if (q.targetBoard) card.targetBoard = q.targetBoard;
  if (q.targetLayer) card.targetLayer = q.targetLayer;
  if (q.allowedPositions) card.allowedPositions = q.allowedPositions;
  if (q.allowedLayers) card.allowedLayers = q.allowedLayers;
  if (q.allowedKeyboards) card.allowedKeyboards = q.allowedKeyboards;
  return card;
};

const toPriorityCard = (row: DecisionRow): PriorityCard => ({
  id: row.id,
  priorityKind: row.priorityKind ?? "pinned",
  statement: row.goal,
  reason: row.reason,
  subject: row.subject,
  sourceMessageIds: row.sourceMessageIds,
  createdAt: row.createdAt,
});

function resolveSelection(app: App, ref: string, input: SendMessageInput["selection"]): Selection | undefined {
  if (!input) return undefined;
  const view = getLayout(app, ref);
  const [layer] = selectLayers(view, input.layer);
  if (!layer) throw new NotFoundError(`no layer "${input.layer}"`);
  const positions = [...new Set(input.positions)].sort((a, b) => a - b);
  const bad = positions.find((p) => !Number.isInteger(p) || p < 0 || p >= view.board.definition.keyCount);
  if (bad !== undefined) throw new UsageError(`position ${bad} is not on ${view.board.definition.id} (0-${view.board.definition.keyCount - 1})`);
  if (positions.length === 0) throw new UsageError("a selection needs at least one position");
  return { layerId: layer.id, positions };
}

/** Drafts on keys that exist; a draft for a layer or position this layout doesn't have is a usage error, as a selection's is. */
function checkedDrafts(view: ReturnType<typeof getLayout>, drafts: SendMessageInput["drafts"]): Draft[] {
  for (const d of drafts ?? []) {
    if (!view.document.layers.some((l) => l.id === d.layerId)) throw new NotFoundError(`no layer "${d.layerId}"`);
    if (d.position >= view.board.definition.keyCount) throw new UsageError(`position ${d.position} is not on ${view.board.definition.id} (0-${view.board.definition.keyCount - 1})`);
  }
  return drafts ?? [];
}

function logTurn(app: App, base: Record<string, unknown>, started: number, extra: Record<string, unknown>): void {
  // IDs and numbers only: message text is already in the database (11#logs).
  appendLog(app.dataDir, { event: "agent_turn", ...base, durationMs: Date.now() - started, ...extra });
}

export async function messageModel(app: App, ref: string, input: SendMessageInput): Promise<AgentModel> {
  if ((input.message === undefined) === (input.answer === undefined)) throw new UsageError("send either a message or an answer to the open question");
  if (input.message !== undefined && !input.message.trim()) throw new UsageError("the message must not be empty");
  if (input.answer !== undefined && !input.answer.text.trim()) throw new UsageError("the answer must not be empty");
  if (input.answer !== undefined && input.conversationId === undefined) throw new UsageError("an answer belongs to a conversation");
  const view = getLayout(app, ref);
  // A conversation stays on the provider and model that started it (D-111); only a new one takes the flag or config.
  let existing: ConversationRow | undefined;
  if (input.conversationId !== undefined) {
    existing = findConversation(app.db, input.conversationId);
    if (!existing) throw new NotFoundError(`no conversation "${input.conversationId}"`);
    if (existing.layoutId !== view.layout.id) throw new UsageError(`conversation ${existing.id} belongs to another layout`);
    const wanted = input.model?.provider ?? input.provider;
    if (wanted !== undefined && wanted !== existing.provider) {
      throw new UsageError(`conversation ${existing.id} was started on ${existing.provider}, so it stays there; start a new conversation to use ${wanted}`);
    }
  }
  // Before anything is stored, so a missing key doesn't leave an empty conversation behind.
  return input.model ?? await defaultAgentModel(app.dataDir, existing ? { provider: existing.provider, ...(existing.endpoint ? { endpoint: existing.endpoint } : {}), ...(existing.model ? { model: existing.model } : {}) } : input.provider ? { provider: input.provider } : {});
}

/** Called inside the acceptance transaction, including question matching and conversation creation. */
export function storeMessage(app: App, ref: string, input: SendMessageInput, model: AgentModel) {
  const view = getLayout(app, ref);
  const selection = resolveSelection(app, ref, input.selection);
  const existing = input.conversationId === undefined ? undefined : findConversation(app.db, input.conversationId);
  if (input.conversationId !== undefined && (!existing || existing.layoutId !== view.layout.id)) throw new UsageError("conversation does not belong to this layout");
  const conversation = existing ?? insertConversation(app.db, { layoutId: view.layout.id, title: conversationTitle(input.message ?? ""), provider: model.provider, model: model.model, ...(model.endpoint ? { endpoint: model.endpoint } : {}) });
  const waiting = conversationRun(app.db, conversation.id);
  if (answering.has(conversation.id) || waiting?.status === "running") throw new BusyError(`conversation ${conversation.id} is still answering the last message`);
  const open = openQuestion(listMessages(app.db, conversation.id));
  if (input.answer !== undefined && open?.toolUseId !== input.answer.toolUseId) throw new UsageError("that question is not open any more");
  // The layout head may have moved since the run that asked was accepted: the answer is still taken, behind a note that says so, because the
  // model's earlier readings of the layout are out of date. The validator still decides every revision against the head (D-014, D-458). With no
  // run waiting (a question asked over the legacy route has none) there is no earlier head, so nothing is said to have moved.
  const askedAt = waiting?.status === "waiting_user" ? waiting.revision_id : view.revision.id;
  // Typing instead of pressing an option still answers it: the API needs a result for every call before the next message.
  const results: ContentBlock[] = input.answer !== undefined
    ? [answerResult(app, view.layout.id, input.answer.toolUseId, askedAt, view.revision.id, input.answer.text)]
    : open === undefined ? [] : [{ type: "tool_result", tool_use_id: open.toolUseId, content: "The user did not pick an option; they wrote their own message instead." }];
  const text = input.message === undefined ? undefined : userMessageText(input.message, selection, view.document, view.board, checkedDrafts(view, input.drafts));
  const userMessage = insertMessage(app.db, {
    conversationId: conversation.id, role: "user", content: [...results, ...(text === undefined ? [] : [{ type: "text" as const, text }])], ...(selection ? { selection } : {}),
  });
  const resolvedQuestions = open === undefined ? [] : resolvePresentedQuestion(app, conversation.id, open.toolUseId);
  if (open !== undefined) app.db.query("UPDATE agent_runs SET status = 'completed', seq = seq + 1 WHERE conversation_id = ? AND status = 'waiting_user'").run(conversation.id);
  return { view, selection, conversation, userMessage, resolvedQuestions, model };
}

export type PreparedMessage = ReturnType<typeof storeMessage>;


export async function runPreparedMessage(app: App, prepared: PreparedMessage, input: SendMessageInput, runId?: string, copy?: (input: PutInput) => PutResult & { report?: TransferReport }): Promise<ChatOutcome> {
  const { view, selection, conversation, userMessage, resolvedQuestions, model } = prepared;
  answering.set(conversation.id, userMessage.id);
  // What BK had applied when this turn began, so a question it pauses on can be closed if he applies something while it runs (D-452).
  const appliedAtStart = appliedProposalIds(app, conversation.id);
  const started = Date.now();
  const startedWith = { provider: model.provider, model: model.model, endpoint: model.endpoint };
  const logBase = () => ({ conversationId: conversation.id, provider: model.provider, model: model.model, effort: model.effort });
  try {
    input.onEvent?.({ type: "start", conversationId: conversation.id, messageId: userMessage.id });
    if (input.presentationVersion === 1) for (const resolved of resolvedQuestions) input.onEvent?.({ type: "presentation", presentation: resolved });
    const presentation = chatPresentation(app, conversation.id, userMessage.id, input.presentationVersion === 1 ? (value) => input.onEvent?.({ type: "presentation", presentation: value }) : undefined);

    const history: ModelMessage[] = listMessages(app.db, conversation.id).map((m) => ({ role: m.role, content: m.content.map(neutralBlock) }));
    let outcome: TurnOutcome;
    let handoff: CopyHandoff | undefined;
    const copyContext = conversationCopyContext(app, conversation.id, resolvedQuestions.flatMap((question) => question.questionRefines === undefined ? [] : [question.questionRefines]));
    // The copy's first reply in the new config carries the same card the request that made it showed (D-467). A later reply in that
    // conversation does not: the card belongs to the copy's own message, so it can be shown once and stay with the facts it describes.
    if (copyContext?.report !== undefined && copyContext.copyMessageId === userMessage.id) presentation.artifacts([copyContext.report]);
    const ports = createAgentPorts(app, view.layout.id, conversation.id, [...new Set([...(copyContext?.active ? copyContext.sourceMessageIds : []), userMessage.id])], selection, runId, undefined, copy === undefined ? undefined : (value) => {
      const result = copy(value);
      handoff = result.handoff;
      if (result.report !== undefined) presentation.artifacts([result.report]);
      return result;
    }, copyContext?.blocksCopy === true);
    const openView = input.openView;
    if (openView !== undefined) ports.openView = (destination) => openView(destination, presentation.viewIntent);
    try {
      outcome = await runAgentTurn({
        model,
        ports,
        ...(copyContext === undefined ? {} : { copyContext: copyContext.prompt }),
        history,
        ...(input.maxIterations === undefined ? {} : { maxIterations: input.maxIterations }),
        ...(input.signal ? { signal: input.signal } : {}),
        callbacks: {
          onObservation: (event) => {
            handoff = runId === undefined ? handoff : copyHandoff(app, runId);
            if (handoff) presentation.handoff(handoff);
            presentation.observe(event);
          },
          onText: (delta) => input.onEvent?.({ type: "text", delta }),
          onToolCall: (name) => input.onEvent?.({ type: "tool", name }),
          onProposal: (p) => {
            if (p.changeSetId === null) return;
            const row = listConversationChangeSets(app.db, conversation.id).find((c) => c.id === p.changeSetId);
            if (row) input.onEvent?.({ type: "proposal", proposal: toCard(row) });
          },
          onPriority: (p) => {
            const row = listConversationPriorities(app.db, conversation.id).find((d) => d.id === p.id);
            if (row) input.onEvent?.({ type: "priority", priority: toPriorityCard(row) });
          },
        },
      });
    } catch (err) {
      const known = model.classifyError(err);
      // The reason is kept with the run, so a page that watches the saved run, or reopens it later, shows the same way out as a live stream (D-517).
      if (input.signal?.aborted) presentation.finish("cancelled");
      else presentation.finish("failed", undefined, undefined, undefined, undefined, undefined, runFailure(known));
      logTurn(app, { ...logBase(), messageIds: [userMessage.id] }, started, {
        status: "error", error: known?.kind ?? (err instanceof Error ? err.name : "unknown"),
      });
      if (known) throw new ModelError(known.kind, known.message);
      throw err;
    }

    if ((handoff !== undefined || input.openView !== undefined) && (input.signal?.aborted || conversationRun(app.db, conversation.id)?.cancel_requested)) {
      presentation.finish("cancelled");
      throw new DOMException("Agent stopped; saved preparation remains", "AbortError");
    }
    return transact(app.db, () => {
      if (model.provider !== startedWith.provider || model.model !== startedWith.model || model.endpoint !== startedWith.endpoint) {
        updateConversationModel(app.db, conversation.id, {
          provider: model.provider,
          model: model.model,
          ...(model.endpoint ? { endpoint: model.endpoint } : {}),
        });
      }
      const stored = outcome.messages.map((m) => insertMessage(app.db, { conversationId: conversation.id, role: m.role, content: m.content }));
      // A question refines the last proposal saved before it, in the order the model made its calls; one asked before anything was proposed
      // refines nothing, and a proposal from a call after it is not what it refines. The turn works that out where the order is known; it is
      // recorded here, with the question, and read back from the record, never worked out later from which proposal is newest.
      const refines = outcome.question?.refines;
      // BK applied an agent proposal of this conversation while the turn was still running. He decided by acting, so this question is stored
      // as ended now, as it would have been had the apply come after, rather than left open.
      const closing = outcome.question === undefined ? undefined : closingResult(app, conversation.id, appliedAtStart, refines);
      const waiting = outcome.status === "awaiting_answer" && closing === undefined;
      if (outcome.question !== undefined && closing !== undefined) {
        insertMessage(app.db, { conversationId: conversation.id, role: "user", content: [{ type: "tool_result", tool_use_id: outcome.question.toolUseId, content: closing }] });
      }
      presentation.finish(waiting ? "waiting_user" : outcome.status === "complete" || outcome.status === "awaiting_answer" ? "completed" : "incomplete", outcome.messages, stored, outcome.question?.toolUseId, {
        provider: model.provider, model: model.model, usage: outcome.usage,
        ...(outcome.costUsd === undefined ? {} : { costUsd: outcome.costUsd }),
      }, refines);
      const messageIds = [userMessage.id, ...stored.map((m) => m.id)];
      const ids = new Set(outcome.proposals.flatMap((p) => (p.changeSetId ? [p.changeSetId] : [])));
      const proposals = listConversationChangeSets(app.db, conversation.id).filter((c) => ids.has(c.id)).map(toCard);
      const priorityIds = new Set(outcome.priorities.map((p) => p.id));
      const priorities = listConversationPriorities(app.db, conversation.id).filter((d) => priorityIds.has(d.id)).map(toPriorityCard);

      logTurn(app, { ...logBase(), messageIds }, started, {
        usage: outcome.usage,
        ...(outcome.costUsd === undefined ? {} : { costUsd: outcome.costUsd }),
        status: outcome.status,
        stopReason: outcome.stopReason,
        iterations: outcome.iterations,
        toolCalls: outcome.toolCalls,
        validationFailures: outcome.validationFailures,
        proposals: proposals.map((p) => p.changeSetId),
        priorities: priorities.map((p) => p.id),
      });

      const result: ChatOutcome = {
        ...(handoff === undefined ? {} : { handoff }),
        conversationId: conversation.id, messageIds, status: waiting || outcome.status !== "awaiting_answer" ? outcome.status : "complete", text: outcome.text, proposals, priorities,
        provider: model.provider, model: model.model, effort: model.effort, usage: outcome.usage, iterations: outcome.iterations,
        ...(outcome.question === undefined ? {} : { question: cardOf(outcome.question, outcome.question.toolUseId, closing ?? null, refines) }),
        ...(outcome.costUsd === undefined ? {} : { costUsd: outcome.costUsd }),
      };
      if (runId !== undefined) app.db.query("UPDATE agent_runs SET status = ?, outcome_json = ?, finished_at = ?, seq = seq + 1 WHERE id = ?")
        .run(waiting ? "waiting_user" : result.status === "complete" ? "completed" : "failed", JSON.stringify(result), Date.now(), runId);
      input.onEvent?.({ type: "done", outcome: result });
      return result;
    });
  } finally {
    answering.delete(conversation.id);
  }
}

/**
 * The code a failed turn is shown with: the same `model_<kind>` (or `missing_api_key`) the chat route sends for a refusal, so the page has one
 * map from code to button. A failure that is not the model's is a keyloom bug; its text is not shown, so no internal detail leaks into the page.
 */
export function runFailure(known: { kind: string; message: string } | null): RunFailure {
  if (known === null) return { code: "agent_error", message: "keyloom hit an unexpected problem while working on this reply." };
  return { code: known.kind === "missing_key" ? "missing_api_key" : `model_${known.kind}`, message: known.message };
}

/** What came of a conversation, so the list can tell two about the same thing apart: the change applied, options left open, or talk. */
export type ConversationOutcome = { kind: "applied"; title: string } | { kind: "options"; count: number } | { kind: "talk" };

export function listConversationSummaries(app: App, ref: string): (ConversationRow & { outcome: ConversationOutcome })[] {
  return listConversations(app.db, getLayout(app, ref).layout.id).map((conversation) => {
    const sets = listConversationChangeSets(app.db, conversation.id);
    const applied = sets.findLast((cs) => cs.status === "applied");
    const open = sets.filter((cs) => cs.status === "proposed").length;
    const outcome: ConversationOutcome = applied !== undefined ? { kind: "applied", title: applied.title ?? "a change" } : open > 0 ? { kind: "options", count: open } : { kind: "talk" };
    return { ...conversation, outcome };
  });
}

export type DisplayMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  /** Names of the tools an assistant message called. */
  toolCalls: string[];
  selection: Selection | null;
  createdAt: number;
  /** The question this reply asked, open or answered. */
  question?: QuestionCard;
};

export type ConversationView = { conversation: ConversationRow; messages: DisplayMessage[]; proposals: ProposalCard[]; priorities: PriorityCard[]; presentations: Presentation[]; preparationReceipts: ReturnType<typeof conversationPreparations> };

/** The conversation as the chat panel shows it: tool results are plumbing, so a message that is only results is left out. */
export function showConversation(app: App, id: string): ConversationView {
  const conversation = findConversation(app.db, id);
  if (!conversation) throw new NotFoundError(`no conversation "${id}"`);
  const messages: DisplayMessage[] = [];
  const stored = listMessages(app.db, id);
  const answers = new Map(stored.flatMap((m) => m.content.map(neutralBlock).flatMap((b) => (b.type === "tool_result" ? [[b.tool_use_id, b.words ?? b.content] as const] : []))));
  // A call that got an error result was refused (invalid input, or "Not run" beside the question that paused the turn), so it is not the question.
  const refused = new Set(stored.flatMap((m) => m.content.map(neutralBlock).flatMap((b) => (b.type === "tool_result" && b.is_error === true ? [b.tool_use_id] : []))));
  const refines = new Map(listPresentations(app.db, id).flatMap((p) => (p.questionToolUseId !== undefined && p.questionRefines !== undefined ? [[p.questionToolUseId, p.questionRefines] as const] : [])));
  for (const m of stored) {
    const typed = m.content.flatMap((b) => (b.type === "text" && typeof b.text === "string" ? [b.text] : [])).join("");
    // The selection travels beside the message, so the bubble shows what BK typed, not the header the model was given.
    // A header is only stripped where one was put: a selection, or drafts (D-317); otherwise BK's own text could lose its first lines.
    const text = m.role === "user" && (m.selection || typed.startsWith("Unapplied draft on ")) ? typedText(typed) : typed;
    const toolCalls = m.content.flatMap((b) => (b.type === "tool_use" && typeof b.name === "string" ? [b.name] : []));
    if (text === "" && toolCalls.length === 0) continue;
    const asked = m.content.map(neutralBlock).find((b) => b.type === "tool_use" && b.name === ASK_USER && !refused.has(b.id));
    const parsed = asked?.type === "tool_use" ? StoredQuestionSchema.safeParse(asked.input) : undefined;
    const question = asked?.type === "tool_use" && parsed?.success ? cardOf(parsed.data, asked.id, answers.get(asked.id) ?? null, refines.get(asked.id)) : undefined;
    messages.push({ id: m.id, role: m.role, text, toolCalls, selection: m.selection, createdAt: m.createdAt, ...(question === undefined ? {} : { question }) });
  }
  const run = conversationRun(app.db, id);
  const accounting = conversationAccounting(app.db, id);
  return {
    conversation, messages, proposals: listConversationChangeSets(app.db, id).map(toCard),
    preparationReceipts: conversationPreparations(app.db, id),
    priorities: listConversationPriorities(app.db, id).map(toPriorityCard),
    presentations: listPresentations(app.db, id).map((presentation) => {
      const recorded = presentation.accounting ?? accounting.get(presentation.userMessageId);
      const metered = recorded === undefined ? presentation : { ...presentation, accounting: recorded };
      return metered.status === "running" && answering.get(id) !== metered.userMessageId && !(run?.user_message_id === metered.userMessageId && run.status === "running") ? unobservedPresentation(metered) : metered;
    }),
  };
}
