import type { TypingComparison, TypingFindings } from "../agent/ports.ts";
import type { Analysis } from "../lab/analyse.ts";
import { keyName } from "../lab/sentences.ts";
import { type TypingSessionRow, findTypingSession, listTypingSessions } from "../persistence/typing-sessions.ts";
import type { App } from "./context.ts";
import { NotFoundError } from "./errors.ts";
import { getLayout } from "./layouts.ts";

export type StoredAnalysis = Analysis & { proposals: Array<{ candidateId: string; changeSetId: string | null; problem?: string }> };

export const hasAnalysis = (row: TypingSessionRow): boolean => (row.analysis as { schemaVersion?: number } | null)?.schemaVersion === 1;

export function sessionRow(app: App, id: string): TypingSessionRow {
  const row = findTypingSession(app.db, id);
  if (!row) throw new NotFoundError(`no typing session "${id}"`);
  return row;
}

const totalMisfires = (c: StoredAnalysis["counts"]) => c.misfireHold + c.misfireTap;
const totalErrors = (c: StoredAnalysis["counts"]) => c.misfireHold + c.misfireTap + c.typo + c.missed + c.double;

export function compareAnalysedSessions(
  current: { revisionId: string; analysis: StoredAnalysis },
  previous: { id: string; startedAt: number; revisionId: string; analysis: StoredAnalysis },
): TypingComparison {
  const misfiresBefore = totalMisfires(previous.analysis.counts);
  const misfiresAfter = totalMisfires(current.analysis.counts);
  const errorsBefore = totalErrors(previous.analysis.counts);
  const errorsAfter = totalErrors(current.analysis.counts);
  const verdict: TypingComparison["verdict"] =
    misfiresAfter < misfiresBefore || (misfiresAfter === misfiresBefore && errorsAfter < errorsBefore)
      ? "improved"
      : misfiresAfter > misfiresBefore || (misfiresAfter === misfiresBefore && errorsAfter > errorsBefore)
        ? "regressed"
        : "unchanged";
  return {
    previousSessionId: previous.id,
    previousRecordedAt: previous.startedAt,
    revisionChanged: previous.revisionId !== current.revisionId,
    misfiresBefore,
    misfiresAfter,
    errorsBefore,
    errorsAfter,
    verdict,
  };
}

export function observedBaseCounts(app: App, layoutId: string): Map<number, number> {
  const counts = new Map<number, number>();
  for (const summary of listTypingSessions(app.db, { layoutId })) {
    const row = findTypingSession(app.db, summary.id);
    if (!row) continue;
    for (const event of row.events) {
      if (event.action === "press") counts.set(event.position, (counts.get(event.position) ?? 0) + 1);
    }
  }
  return counts;
}

export function typingFindings(app: App, layoutId: string): TypingFindings {
  const all = listTypingSessions(app.db, { layoutId });
  const rows = all.filter((s) => s.analysed).map((s) => sessionRow(app, s.id)).filter(hasAnalysis);
  const row = rows[0];
  if (!row) return { sessions: all.length, analysed: 0 };
  const analysed = rows;
  const stored = row.analysis as StoredAnalysis;
  const previous = analysed.slice(1).find((candidate) => candidate.passageId === row.passageId) ?? analysed[1];
  const comparison = previous ? compareAnalysedSessions({ revisionId: row.revisionId, analysis: stored }, { id: previous.id, startedAt: previous.startedAt, revisionId: previous.revisionId, analysis: previous.analysis as StoredAnalysis }) : undefined;
  const view = getLayout(app, layoutId, row.revisionId);
  const byCandidate = new Map(stored.proposals.map((p) => [p.candidateId, p.changeSetId]));
  return {
    sessions: all.length,
    analysed: analysed.length,
    ...(comparison === undefined ? {} : { comparison }),
    latest: {
      sessionId: row.id, recordedAt: row.startedAt, seconds: stored.durationMs / 1000, presses: stored.presses, counts: stored.counts,
      findings: stored.findings.slice(0, 8).map((f) => ({ kind: f.kind, sentence: f.sentence })),
      fingers: stored.stats.fingers.map((f) => ({ finger: f.finger, keys: f.attempts, errors: f.errors, medianMsBetweenKeys: f.interKey.median })),
      sameFinger: stored.stats.sameFinger.map((r) => ({ finger: r.finger, from: r.from, to: r.to, medianGapMs: r.interKey.median })),
      rolls: stored.stats.rolls.map((r) => ({ fromFinger: r.fromFinger, toFinger: r.toFinger, from: r.from, to: r.to, rolls: r.rolls, n: r.n, medianOverlapMs: r.overlap.median })),
      holds: stored.stats.holds.map((h) => ({ position: h.position, tapsMedianMs: h.taps.median, holdsMedianMs: h.holds.median, ...(h.termMs !== undefined ? { termMs: h.termMs } : {}), nearTerm: h.nearTerm })),
      suggestions: stored.suggestions.map((s) => ({
        title: s.candidate.title, changeSetId: byCandidate.get(s.candidate.id) ?? null, before: s.evidence.before, after: s.evidence.after,
        removed: s.evidence.removed, introduced: s.evidence.introduced,
        examples: s.evidence.examples.map((e) => ({
          kind: e.kind, keys: [keyName(view.document, e.position), ...(e.nextPosition === undefined ? [] : [keyName(view.document, e.nextPosition)])], heldMs: e.facts.heldMs, overlapMs: e.facts.overlapMs,
        })),
      })),
      notes: stored.notes,
    },
  };
}
