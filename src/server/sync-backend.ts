import type { BoardSync, LayoutUpdatedEvent, SyncNowResponse } from "../api/http.ts";
export type { LayoutUpdatedEvent };
import type { ConnectedBoard, DetectedKeyboard } from "../api/detected-keyboards.ts";
import type { ReviewEvent } from "../api/review.ts";

// The server's keyboard sync interface (rung 13). Like the other backends, the CLI injects the app-backed
// implementation, so the server knows nothing about USB, builds or the database.
export interface SyncBackend {
  /** Every board that has a layout, with its state, from a fresh look at USB. */
  status(): Promise<BoardSync[]>;
  /** Sync now for a layout; returns as soon as the sync has started. */
  syncNow(layoutId: string): Promise<SyncNowResponse>;
  setAutoSync(boardId: string, enabled: boolean): Promise<BoardSync[]>;
  setPaused(boardId: string, paused: boolean): Promise<BoardSync[]>;
  /** "Disable remapping": loads the identity map on a software-remapper board, with no sudo (21). */
  disableRemapping(boardId: string): Promise<BoardSync[]>;
  /** "Replace it": applies the config's head over a kanata config keyloom didn't write, keeping a copy (R1-17). */
  replaceForeignRemapperConfig(layoutId: string): Promise<BoardSync[]>;
  /** The person held kanata's exit chord and saw it stop; refused while kanata still answers (R1-18). */
  confirmExitChord(boardId: string): Promise<BoardSync[]>;
  subscribe(listener: (boards: BoardSync[], newKeyboards: DetectedKeyboard[], setupBoards: DetectedKeyboard[], connectedBoards: ConnectedBoard[]) => void): () => void;
  /** The keyboards on USB keyloom has no board for, as of the engine's last read (D-336). */
  newKeyboards(): DetectedKeyboard[];
  /** Known boards on USB with no config yet, as of the engine's last read (D-336). */
  setupBoards(): DetectedKeyboard[];
  connectedBoards(): ConnectedBoard[];
  /** Calls `listener` whenever a board review is made or its agent part changes (D-340), so the events stream carries it beside the sync state. */
  subscribeReviews?(listener: (event: ReviewEvent) => void): () => void;
  /** Calls `listener` whenever a layout's head revision changes (e.g. via CLI write detected by data_version polling). */
  subscribeLayoutUpdated?(listener: (event: LayoutUpdatedEvent) => void): () => void;
}

/** A failure the browser should see as-is. */
export class SyncError extends Error {
  constructor(
    readonly status: 400 | 404,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "SyncError";
  }
}
