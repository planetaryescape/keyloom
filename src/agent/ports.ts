// What the agent needs from keyloom, as an interface (01#modules: agent may not import app or
// persistence). src/app implements it over the real use cases for one layout.
import type { Board } from "../boards/load.ts";
import type { ChangeOp, DecisionDraft } from "../layout/change.ts";
import type { Layout } from "../layout/schema.ts";
import type { PriorityKind, Subject } from "../memory/priorities.ts";
import type { ReviewItem } from "../validation/review-item.ts";
import type { ValidationResult } from "../validation/result.ts";
import type { AgentView, ViewResult } from "./open-view.ts";

/** The head of the layout at the moment of the call; tools read it fresh so an edit mid-conversation is seen. */
export type LayoutSnapshot = {
  layoutId: string;
  layoutName: string;
  revisionId: string;
  document: Layout;
  board: Board;
  /** This layout (a config, 25) is the one on its board's keyboard: the one the sync engine keeps there (D-300). */
  onKeyboard: boolean;
  archived: boolean;
};

export type Proposal = {
  title: string;
  ops: ChangeOp[];
  explanation: string;
  tradeoffs: { gains: string[]; costs: string[] };
  /** Written from the conversation; becomes a `choice` decision when BK applies it (08). */
  decisionDraft: DecisionDraft;
};

/** `changeSetId` is null when the alternative was invalid and so was not stored. */
export type ProposalResult = { title: string; changeSetId: string | null; validation: ValidationResult };

/** What a priority is about: a place, a thing, or both (08). */
export type PrioritySubject = Subject;

/** A priority BK has stated and keyloom remembers, as the agent reads it. `statement` is BK's own words. */
export type PriorityFact = { id: string; priorityKind: PriorityKind; statement: string; reason: string; subject: PrioritySubject };

export type PriorityInput = { priorityKind: PriorityKind; statement: string; reason?: string; subject: PrioritySubject };

/** `alreadyKnown` is true when an active priority said the same, so nothing new was stored. */
export type RecordedPriority = PriorityFact & { alreadyKnown: boolean };

/** A choice keyloom made earlier and remembers, as the agent reads it. */
export type ChoiceFact = {
  id: string;
  status: "hypothesis" | "tried_helpful" | "tried_unhelpful";
  goal: string;
  choice: string;
  reason: string;
  scope: { apps: string[]; habits: string[] };
  subject: Subject;
  /** BK's own words about how it turned out, once he has said. */
  outcomeNote: string | null;
};

export type OutcomeInput = { decisionId: string; status: "tried_helpful" | "tried_unhelpful"; note: string };

export type DueOutcomeFact = {
  decisionId: string;
  goal: string;
  choice: string;
  flashedAt: number;
};

export type TypingComparison = {
  previousSessionId: string;
  previousRecordedAt: number;
  revisionChanged: boolean;
  misfiresBefore: number;
  misfiresAfter: number;
  errorsBefore: number;
  errorsAfter: number;
  verdict: "improved" | "unchanged" | "regressed";
};

/**
 * What the typing lab found, aggregated and anonymised (D-280, 24-typing-lab.md#privacy): counts, per-finger numbers, the findings in words and
 * the suggestions with their evidence. A key is named by the key it is; the passage, the typed text and the trace never appear here.
 */
export type TypingFindings = {
  sessions: number;
  analysed: number;
  comparison?: TypingComparison;
  latest?: {
    sessionId: string;
    recordedAt: number;
    seconds: number;
    presses: number;
    counts: { misfireHold: number; misfireTap: number; typo: number; missed: number; double: number };
    findings: Array<{ kind: string; sentence: string }>;
    fingers: Array<{ finger: string; keys: number; errors: number; medianMsBetweenKeys: number }>;
    sameFinger?: Array<{ finger: string; from: number; to: number; medianGapMs: number }>;
    rolls?: Array<{ fromFinger: string; toFinger: string; from: number; to: number; rolls: number; n: number; medianOverlapMs: number }>;
    holds?: Array<{ position: number; tapsMedianMs: number; holdsMedianMs: number; termMs?: number; nearTerm: number }>;
    suggestions: Array<{
      title: string;
      /** The proposal to show BK; null when it could not be stored (the layout changed since). */
      changeSetId: string | null;
      before: number;
      after: number;
      removed: number;
      introduced: number;
      examples: Array<{ kind: string; keys: string[]; heldMs: number; overlapMs: number }>;
    }>;
    notes: string[];
  };
};

/**
 * A suggestion's change set, as the agent reads it. While it is still the proposal on the board it carries its checked ops, ready to
 * reuse inside one combined change; once it is applied, superseded or rejected (or gone) it carries why instead of them.
 */
export type ReviewFindingProposal =
  | { id: string; title: string | null; status: null; ops: ChangeOp[] }
  | { id: string; title: string | null; status: "applied" | "superseded" | "rejected" | "missing"; ops: null };

/**
 * One finding of the newest board review, for the agent (D-340, D-461). `title` and `body` are the server's plain words: the markers
 * the screen draws are already written as key and layer names, so the model never parses them. `keys` stays structured because ops
 * take positions.
 */
export type ReviewFinding = {
  /** Stable while the finding is about the same keys (`itemId`): BK's hiding follows it. */
  id: string;
  source: ReviewItem["source"];
  kind: ReviewItem["kind"];
  severity: ReviewItem["severity"];
  title: string;
  body: string;
  keys: ReviewItem["keys"];
  layers: string[];
  /** The ids of the findings a suggestion fixes, so a combined change covers them. */
  fixes: string[];
  /** A suggestion's proposal, or null for a finding that is not a suggestion. */
  proposal: ReviewFindingProposal | null;
};

/** The newest board review of a config, with the findings BK has not hidden. Read-only. */
export type ReviewFindings = {
  layoutId: string;
  local?: { revisionId: string; items: ReviewFinding[]; hidden: number };
  ergonomics?: {
    leftHandPct: number;
    rightHandPct: number;
    pinkyPct: number;
    sameFingerBigramPct: number;
    topPairs: string[];
    awkwardShortcuts: string[];
  };
  /** The config's head now. */
  headRevisionId: string;
  /** Null when this config has never been reviewed. */
  review: {
    id: string;
    revisionId: string;
    trigger: "connect" | "apply" | "import" | "manual";
    checkedAt: number;
    ai: { status: "pending" | "running" | "done" | "unavailable" | "failed"; reason: string | null };
    /** False after any review-input change, not just a new revision. */
    current: boolean;
    freshnessReason?: string | null;
    items: ReviewFinding[];
    /** How many findings BK hid; they are left out (D-340). */
    hidden: number;
  } | null;
};

export type PlacementCandidate = { target: number; name: string; replaces?: string };
export type PlacementProposal = {
  /** Set when no candidate can take the key: the validator would refuse it (a layer it enters needs a direct return key on the new board). */
  blocked?: string;
  /** The key on the source layout and the layer it is on. */
  layerId: string;
  layerName: string;
  source: number;
  sourceName: string;
  /** Free keys on the same hand that could take it, best first. */
  candidates: PlacementCandidate[];
};

export type NotCarried = { layerName: string; source: number; sourceName: string; why: string };

export type LayerReport = { source: string; target: string; carried: number; guessed: number; notCarried: number };

export type PutInput = {
  /** The layout (config) to copy from: its id or name. */
  from: string;
  /** The board to put it on, such as `local/corne`. */
  board: string;
  name?: string;
  /** For a layer key with no counterpart, by its source position: the target key chosen among the candidates. */
  placements?: Record<string, number>;
  /** Source layers to carry, by id or name; omitted, every layer except factory and test ones. */
  layers?: string[];
};

/** A put (22#putting-bks-config-on-it): a new config on the other board and its proposals. Nothing is applied and nothing reaches a keyboard. */
export type CopyHandoff = { layoutId: string; conversationId: string; runId: string; requestId: string };

export type PutResult = {
  handoff?: CopyHandoff;
  config: { id: string; name: string; boardName: string };
  proposals: Array<{ changeSetId: string; title: string; summary: string; warnings: number; changedKeys: number }>;
  placements: PlacementProposal[];
  layers: LayerReport[];
  notCarried: NotCarried[];
  combos: { copied: string[]; skipped: Array<{ id: string; why: string }> };
  notes: string[];
};

export interface AgentPorts {
  openView?: (view: AgentView) => Promise<ViewResult>;
  snapshot(): LayoutSnapshot;
  /** The head of every layout keyloom holds, this conversation's included. Read-only: a proposal can only target `snapshot()` (D-014, D-220). */
  layouts(): LayoutSnapshot[];
  /** The head of another layout by id or name. Throws a readable Error when no layout is called that, or the name is ambiguous. */
  layout(ref: string): LayoutSnapshot;
  /**
   * Maps another layout onto a board that has none of BK's config yet: makes a new config there and stores the mapping as proposals on it
   * (D-372). Nothing is applied, and this conversation's layout is untouched. Throws a readable Error for an unknown layout or board, or a name already taken.
   */
  put(input: PutInput): PutResult;
  /**
   * Makes a new config on this conversation's board: a copy of this one, or the board's blank start. It is never put on the keyboard, and
   * this conversation's layout is untouched. Throws a readable Error for a name already taken.
   */
  newConfig(input: { name: string; from: "this" | "blank" }): Promise<{ id: string; name: string; boardName: string }> | { id: string; name: string; boardName: string };
  /** Validates against the head without saving anything. */
  check(ops: ChangeOp[]): ValidationResult;
  /**
   * Validates each proposal and stores the valid ones as proposed change sets sharing one group. `supersedes` is the declaration D-452 asks
   * for when this conversation has an open proposal: an id replaces that one (set aside in the transaction that saves the new one, and only
   * if the new one is valid), `null` says it stands beside. Throws a readable Error when the declaration is missing or names a proposal that
   * is not open here; nothing is saved then.
   */
  propose(alternatives: Proposal[], options?: { supersedes?: string | null }): ProposalResult[];
  /** The active priorities for the layout, for the prompt (03#what-the-agent-sees). */
  priorities(): PriorityFact[];
  /** Stores a priority BK has just stated (08). */
  recordPriority(input: PriorityInput): RecordedPriority;
  /** The choices still in force for the layout, for the prompt (08). */
  choices(): ChoiceFact[];
  dueOutcomes?: () => DueOutcomeFact[];
  recordOutcome(input: OutcomeInput): ChoiceFact;
  /** What BK's recorded typing sessions on this layout found. Aggregated: no text and no trace. */
  typingFindings(): TypingFindings;
  /**
   * The newest board review of this layout, its findings in plain words and, for a suggestion still on the board, its checked ops
   * (D-461). The findings BK hid are left out. Read-only: nothing here makes a review or changes one.
   */
  reviewFindings(): ReviewFindings;
}
