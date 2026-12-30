import { CircleAlert, CircleCheck, Hammer, History, KeyboardOff, LoaderCircle, Pause, Play, RefreshCw, Settings, ShieldCheck, TriangleAlert, Undo2, Unplug, Zap } from "lucide-react";
import { useState } from "react";
import type { BoardSync } from "../../api/http.ts";
import type { SettingsPaneName } from "../../api/system-remapper.ts";
import { ConfirmDialog } from "../configs/ConfigDialogs.tsx";
import { Menu } from "../shell/Menu.tsx";
import { RemapperSetup } from "./RemapperSetup.tsx";
import type { SyncApi } from "./useSync.ts";
import { autoPaused, autoSyncLine, settingsOpenFailure, syncLine, type SyncAction, type SyncLine, type SyncTone } from "./words.ts";
import "./sync.css";

const ICON = {
  success: CircleCheck, busy: LoaderCircle, neutral: RefreshCw, warning: TriangleAlert, error: CircleAlert,
} satisfies Record<SyncTone, typeof CircleCheck>;

function icon(board: BoardSync, line: SyncLine) {
  if (line.recovered) return History;
  if (board.state.kind === "not_connected") return Unplug;
  if (board.state.kind === "behind" && board.state.why === "remapping_off") return KeyboardOff;
  if (board.state.kind === "needs_hand") return Zap;
  return ICON[line.tone];
}

interface PillProps {
  board: BoardSync;
  line: SyncLine;
  selected: boolean;
  sync: SyncApi;
  /** The layout on screen, which "Sync now" puts on the keyboard. */
  layoutId: string;
  layoutName: string;
  /** Opens Build and flash, on the sync's failed build when `buildId` names one (R8-01). */
  onOpenRelease: (buildId?: string) => void;
  /** Opens the put-on confirm for a config (D-300), the same one the config menu uses. */
  onPutOn: (target: { id: string; name: string }) => void;
  /** Undoes the change kanata refused, one step from the layout kanata runs (R10-01). */
  onUndo: () => void;
  /** Opens History, which marks the version kanata runs, when going back takes more than one step (R10-01). */
  onOpenHistory: () => void;
}

// One keyboard: a pill with its state, and a menu with the reason, what to do about it, and the auto-sync switch (17).
function BoardPill({ board, line, selected, sync, layoutId, layoutName, onOpenRelease, onPutOn, onUndo, onOpenHistory }: PillProps) {
  const Icon = icon(board, line);
  const auto = autoSyncLine(board);
  const readOnly = board.needsMac === true || line.recovered;
  const paused = autoPaused(board);
  // Each action acts on the layout on screen when this is its board, and on the layout the keyboard is tracked against otherwise.
  const target = selected && layoutId !== board.layoutId ? { id: layoutId, name: layoutName } : { id: board.layoutId, name: board.layoutName };
  // System Settings that didn't open says so in the popover, which stays open for it (R9-01). The note belongs to the pane: once the pill
  // no longer offers that pane (the person allowed it by hand and the sync went through, say), it goes (PR #312 review).
  const [paneFailure, setPaneFailure] = useState<{ pane: SettingsPaneName; text: string } | null>(null);
  const offersPane = (a: SyncAction | null | undefined) => a?.id === "open_settings" && a.pane === paneFailure?.pane;
  const paneProblem = paneFailure !== null && (offersPane(line.action) || offersPane(line.second)) ? paneFailure.text : null;
  const openPane = (pane: SettingsPaneName, close: () => void) => {
    setPaneFailure(null);
    const failed = (reason: string) => setPaneFailure({ pane, text: settingsOpenFailure(pane, reason) });
    sync.remapperSetup.openSettings(pane).then((r) => (r.ok ? close() : failed(r.reason)), (e: unknown) => failed(e instanceof Error ? e.message : "System Settings didn't open."));
  };
  const press = (action: SyncAction, close: () => void) => {
    if (action.id === "open_settings" && action.pane !== undefined) return openPane(action.pane, close);
    close();
    act(action);
  };
  const act = ({ id, buildId }: SyncAction) => {
    if (id === "flash_keyloom" || id === "open_release") onOpenRelease(buildId);
    else if (id === "put_on") onPutOn(target);
    else if (id === "replace_foreign") sync.setReplaceAsk(selected ? layoutId : board.layoutId);
    else if (id === "undo_change") onUndo();
    else if (id === "open_history") onOpenHistory();
    else void sync.syncNow(selected ? layoutId : board.layoutId);
  };
  const requesting = sync.requestingLayout === target.id;
  const remapperDown = board.remapper === true && board.state.kind === "not_connected";
  return (
    <div className="sync-pill-group" data-selected={selected}>
      <Menu
        label={`${board.boardName} sync: ${line.label}`}
        align="end"
        popupRole="dialog"
        triggerClassName="sync-pill"
        trigger={
          <span className="sync-pill-body" data-tone={line.tone}>
            <i className="sync-light" data-tone={lightFor(board, line)} aria-hidden="true" />
            <Icon size={14} className="sync-icon" aria-hidden="true" />
            <span className="sync-label">{line.label}</span>
            <span className="sync-short">{line.short}</span>
          </span>
        }
      >
        {(close) => (
          <>
            {/* The sync sheet (P4): the state in words with its light, why, and the one thing to do as the only filled button. */}
            {/* Off a Mac the popover is only words, so they take the focus it opens with, where a screen reader reads them (D-673). */}
            <div className="sync-detail" {...(readOnly ? { tabIndex: -1, "data-menu-focus": true } : {})}>
              <span className="sync-detail-board">{board.boardName}</span>
              <span className="sync-detail-state">
                <i className="sync-light" data-tone={lightFor(board, line)} aria-hidden="true" />
                {line.label}
              </span>
              {line.detail === null ? null : <span className="sync-detail-why">{line.detail}</span>}
              {line.more === undefined ? null : (
                <details className="sync-detail-more">
                  <summary>Details</summary>
                  <span>{line.more}</span>
                </details>
              )}
            </div>
            {line.action === null ? null : <ActionItem action={line.action} requesting={requesting} primary onPress={(a) => press(a, close)} />}
            {line.second === undefined ? null : <ActionItem action={line.second} requesting={requesting} primary={false} onPress={(a) => press(a, close)} />}
            {line.third === undefined ? null : <ActionItem action={line.third} requesting={requesting} primary={false} onPress={(a) => press(a, close)} />}
            {paneProblem === null ? null : <p className="sync-note sync-note-problem" role="alert">{paneProblem}</p>}
            {board.remapper === true && board.needsMac !== true ? <RemapperSetup sync={sync} boardId={board.boardId} mode={remapperDown ? "setup" : "attention"} /> : null}
            {/* Off a Mac the MacBook can't sync at all, so it has no auto-apply to show or explain (D-673). */}
            {readOnly ? null : <>
            {auto.on || paused ? (
              <button type="button" data-menu-item className="menu-item" onClick={() => { close(); void sync.setPaused(board.boardId, !paused); }}>
                {paused ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
                <span className="menu-item-label">{paused ? `Resume ${auto.name.toLowerCase()}` : `Pause ${auto.name.toLowerCase()}`}</span>
              </button>
            ) : null}
            <button
              type="button"
              data-menu-item
              aria-label={`${auto.name} ${auto.on ? "is on. Turn it off" : paused ? "is paused. Turn it off" : "is off. Turn it on"}`}
              className="menu-item"
              disabled={!auto.canTurnOn && !auto.on}
              onClick={() => { close(); void sync.setAuto(board.boardId, !(board.auto.choice ?? board.auto.proven)); }}
            >
              <span className="menu-item-label">{auto.name} {auto.on ? "is on" : paused ? "is paused" : "is off"}</span>
              <span className="sync-switch" data-on={auto.on} aria-hidden="true" />
            </button>
            {auto.note === null ? null : <p className="sync-note">{auto.note}</p>}
            {auto.exitChord ? (
              // Offered only after keyloom saw kanata run its config, and recorded only while kanata isn't answering, so it stands for the
              // chord having worked (R1-18, D-509). The note above says why it isn't there otherwise.
              <button type="button" data-menu-item className="menu-item" onClick={() => { close(); void sync.confirmExitChord(board.boardId); }}>
                <ShieldCheck size={14} aria-hidden="true" />
                <span className="menu-item-label">I held it and kanata stopped</span>
              </button>
            ) : null}
            </>}
            {readOnly ? null : <div className="menu-separator" role="separator" />}
            {readOnly ? null : board.remapper === true ? (
              // Reloads the identity map, so the MacBook types plainly again. Needs no sudo. With kanata stopped the keyboard already types
              // plainly, and the reload would be refused, so it isn't offered.
              (board.state.kind === "behind" && board.state.why === "remapping_off") || board.state.kind === "not_connected" ? null : (
                <button type="button" data-menu-item className="menu-item" onClick={() => { close(); void sync.disableRemapping(board.boardId); }}>
                  <KeyboardOff size={14} aria-hidden="true" />
                  <span className="menu-item-label">Disable remapping</span>
                </button>
              )
            ) : line.action?.id === "open_release" ? null : (
              // The line's own button opens Build and flash when that is the way on, so it isn't listed twice.
              <button type="button" data-menu-item className="menu-item" onClick={() => { close(); onOpenRelease(); }}>
                <Hammer size={14} aria-hidden="true" />
                <span className="menu-item-label">Build and flash…</span>
              </button>
            )}
          </>
        )}
      </Menu>
      {/* The one thing to do is the popover's filled button; the line itself only says the state (P4 review). */}
    </div>
  );
}

function ActionItem({ action, requesting, primary, onPress }: { action: SyncAction; requesting: boolean; primary: boolean; onPress: (action: SyncAction) => void }) {
  const waiting = requesting && action.id === "sync_now";
  const Icon = action.id === "open_release" && !action.verify ? Hammer : action.id === "open_settings" ? Settings : action.id === "undo_change" ? Undo2 : action.id === "open_history" ? History : RefreshCw;
  return (
    <button type="button" disabled={waiting} data-menu-item className={primary ? "menu-item sync-primary" : "menu-item"} onClick={() => onPress(action)}>
      <Icon size={14} aria-hidden="true" />
      <span className="menu-item-label">{waiting ? "Requesting…" : action.label}</span>
    </button>
  );
}

interface Props {
  sync: SyncApi;
  /** The layout on screen and its board. */
  layoutId: string;
  layoutName: string;
  boardId: string;
  revisionId?: string;
  onOpenRelease: (buildId?: string) => void;
  onPutOn: (target: { id: string; name: string }) => void;
  onUndo: () => void;
  onOpenHistory: () => void;
}

/**
 * The keyboard's state as one light (D-263): green when it has the latest change, amber while a change waits or is on its way, red when
 * it needs a hand or the last sync failed, and off when it isn't connected.
 */
export function lightFor(board: BoardSync, line: SyncLine): "ok" | "pending" | "bad" | "off" {
  if (line.recovered) return "off";
  if (line.tone === "error" || line.tone === "warning") return "bad";
  switch (board.state.kind) {
    case "in_sync": return line.tone === "success" ? "ok" : "pending";
    case "syncing":
    case "behind": return "pending";
    // Unplugged with changes waiting is still a change not on the keyboard: amber, not off.
    case "not_connected": return board.state.changes != null && board.state.changes > 0 ? "pending" : "off";
    default: return "bad";
  }
}

/** The light a board shows in the board switcher, or null when its keyboard isn't connected. */
export function boardLight(board: BoardSync | undefined): "ok" | "pending" | "bad" | null {
  if (board === undefined) return null;
  const tone = lightFor(board, syncLine(board, null));
  return tone === "off" ? null : tone;
}

/** Opens the keyboard's status popover, as pressing its pill does: a toast's "Open keyboard status" (R2-14). */
export function openKeyboardStatus(): void {
  const pill = document.querySelector<HTMLButtonElement>(".sync-status .sync-pill");
  if (pill !== null && pill.getAttribute("aria-expanded") !== "true") pill.click();
  pill?.focus();
}

// One quiet line for the keyboard of the layout on screen (23#chrome-recedes). It opens to say why, what to do, and auto-sync.
// Other connected keyboards show their light on their silhouette in the board switcher.
export function SyncStatus({ sync, layoutId, layoutName, boardId, revisionId, onOpenRelease, onPutOn, onUndo, onOpenHistory }: Props) {
  const board = sync.boards.find((candidate) => candidate.boardId === boardId);
  if (board === undefined) return null;
  const line: SyncLine = sync.live === false
    ? { tone: "busy", label: "Reconnecting to keyloom", short: "Reconnecting", detail: "Waiting for the keyboard status.", action: null }
    : syncLine(board, layoutId, revisionId);
  return (
    <div className="sync-status">
      {/* The pill is a button, so the change of state is announced from here. */}
      <p className="sr-only" role="status">
        {board.boardName}: {line.label}
      </p>
      <BoardPill
        key={board.boardId}
        board={board}
        line={line}
        selected
        sync={sync}
        layoutId={layoutId}
        layoutName={layoutName}
        onOpenRelease={onOpenRelease}
        onPutOn={onPutOn}
        onUndo={onUndo}
        onOpenHistory={onOpenHistory}
      />
      <ReplaceForeignHost sync={sync} boardId={boardId} />
    </div>
  );
}

/** The Replace it confirm while one is asked for. A page showing EditingStatus in place of the pill mounts it too, for a refused put-on. */
export function ReplaceForeignHost({ sync, boardId }: { sync: SyncApi; boardId: string }) {
  if (sync.replaceAsk === null) return null;
  return <ReplaceForeignDialog sync={sync} layoutId={sync.replaceAsk} board={sync.boards.find((b) => b.boardId === boardId && b.remapper === true)} />;
}

/**
 * "Replace it" for kanata running a config keyloom didn't write (R1-17). The words follow `applyKanata`: a keyloom.kbd keyloom didn't
 * write is copied to keyloom.kbd.before-keyloom once kanata --check passes (a dated name when an earlier, different copy has that
 * name, so no copy is written over), and a file kanata was started with elsewhere is never touched.
 */
function ReplaceForeignDialog({ sync, layoutId, board }: { sync: SyncApi; layoutId: string; board: BoardSync | undefined }) {
  const name = board === undefined ? "this layout" : board.layoutId === layoutId ? `“${board.layoutName}”` : "this layout";
  return (
    // The token gives a failure no screen planned for Restart keyloom and the log, and turns Replace it off when it would fail the same
    // way again (R10-05, D-551).
    <ConfirmDialog
      token={sync.token}
      title="Replace kanata's config?"
      lines={[
        `keyloom loads ${name} into kanata in place of the config it runs now. Your MacBook keyboard types your layout from then on.`,
        "keyloom keeps a copy: if its own file, keyloom.kbd, was written or edited by someone else, it is saved beside it as keyloom.kbd.before-keyloom, or under a dated name if an earlier copy is already there. A config file kanata was started with elsewhere stays where it is.",
      ]}
      confirmLabel="Replace it"
      onConfirm={() => sync.replaceForeign(layoutId)}
      onClose={() => sync.setReplaceAsk(null)}
    />
  );
}
