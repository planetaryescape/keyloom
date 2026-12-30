import type { AddRequest, AddResponse, DetectResponse, LocalFileAddRequest, LocalFilePreviewRequest, LocalFilePreviewResponse, PreviewRequest, PreviewResponse, PutPreviewResponse, PutRequest, PutResponse } from "../api/keyboards.ts";
import type { CollectionKeyboard, SaveKeyboardRead, SavedKeyboardRead, KeyboardReadProgress, KeyboardReadRequest, KeyboardReadResponse } from "../api/keyboards.ts";

// The server's new-keyboard interface (22, D-336). Like the other backends, the CLI injects the app-backed implementation, so the server
// knows nothing about USB, the firmware trees or the database.
export interface KeyboardsBackend {
  read?(request: KeyboardReadRequest, signal: AbortSignal, progress?: (event: KeyboardReadProgress) => void): Promise<KeyboardReadResponse>;
  saveRead?(request: SaveKeyboardRead): Promise<SavedKeyboardRead>;
  collection?(): Promise<CollectionKeyboard[]>;
  remove?(board: string): Promise<CollectionKeyboard>;
  restore?(board: string): Promise<CollectionKeyboard>;
  contribution?(board: string): Promise<Record<string, string>>;
  /** The keyboards on USB keyloom has no board for; with `search`, index entries by name as well. */
  detect(search: string | null): Promise<DetectResponse>;
  preview(request: PreviewRequest): Promise<PreviewResponse>;
  add(request: AddRequest): Promise<AddResponse>;
  previewLocalFile?(request: LocalFilePreviewRequest): Promise<LocalFilePreviewResponse>;
  addLocalFile?(request: LocalFileAddRequest): Promise<AddResponse>;
  previewPut(request: PutRequest): Promise<PutPreviewResponse>;
  put(request: PutRequest): Promise<PutResponse>;
}

/** A failure the browser should see as-is. */
export class KeyboardsError extends Error {
  constructor(
    readonly status: 400 | 404 | 409,
    readonly code: string,
    message: string,
    /** The board the refusal names (R6-07). */
    readonly board?: string,
    /** keyloom's own name for `board`, for the page's words. */
    readonly boardName?: string,
  ) {
    super(message);
    this.name = "KeyboardsError";
  }
}
