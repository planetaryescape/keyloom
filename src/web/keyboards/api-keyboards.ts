// The new-keyboard calls (src/api/keyboards.ts, D-336), and the config page's open proposals (src/api/configs.ts).
import { EventSourceParserStream } from "eventsource-parser/stream";
import { ProposalsResponseSchema } from "../../api/configs.ts";
import {
  CollectionKeyboardSchema, type CollectionKeyboard,
  SavedKeyboardReadSchema, type SaveKeyboardRead, KeyboardReadEventSchema, KeyboardReadResponseSchema, type KeyboardReadProgress, type KeyboardReadRequest, type KeyboardReadResponse,
  AddResponseSchema, DetectResponseSchema, LocalFilePreviewResponseSchema, PreviewResponseSchema, PutPreviewResponseSchema, PutResponseSchema, type AddRequest, type AddResponse, type DetectResponse,
  type LocalFileAddRequest, type LocalFilePreviewRequest, type LocalFilePreviewResponse,
  type PreviewRequest, type PreviewResponse, type PutPreviewResponse, type PutRequest, type PutResponse,
} from "../../api/keyboards.ts";
import type { ProposalCard } from "../../api/http.ts";
import { failure, request } from "../api-write.ts";
import { ApiError, UNREACHABLE, unreadableError } from "../api.ts";

export async function readKeyboard(token: string, body: KeyboardReadRequest, signal: AbortSignal, progress: (event: KeyboardReadProgress) => void): Promise<KeyboardReadResponse> {
  const response = await fetch("/api/keyboards/read", {
    method: "POST", headers: { "x-keyloom-token": token, "content-type": "application/json", accept: "text/event-stream" },
    body: JSON.stringify(body), signal,
  }).catch(() => { throw new ApiError(0, UNREACHABLE); });
  if (!response.ok) throw await failure(response);
  if (response.headers.get("content-type")?.startsWith("application/json")) {
    const parsed = KeyboardReadResponseSchema.safeParse(await response.json().catch(() => null));
    if (!parsed.success) throw unreadableError(response.status);
    return parsed.data;
  }
  if (!response.body) throw unreadableError(response.status);
  const reader = response.body.pipeThrough(new TextDecoderStream()).pipeThrough(new EventSourceParserStream()).getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) throw new ApiError(0, "Keyloom lost the connection before the read finished.");
      const event = KeyboardReadEventSchema.parse(JSON.parse(value.data));
      if (event.state === "failed") throw new ApiError(400, event.message);
      if (event.state !== "reading" && event.state !== "checking") return event;
      if (!signal.aborted) progress(event);
    }
  } catch (error) {
    if (error instanceof ApiError || signal.aborted) throw error;
    throw unreadableError(response.status);
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export const saveKeyboardRead = (token: string, body: SaveKeyboardRead) =>
  request("POST", "/api/keyboards/read/save", token, SavedKeyboardReadSchema, undefined, body);

export const searchKeyboards = (token: string, text: string, signal?: AbortSignal): Promise<DetectResponse> =>
  request("GET", `/api/keyboards/detect?search=${encodeURIComponent(text)}`, token, DetectResponseSchema, signal);
export const previewKeyboard = (token: string, body: PreviewRequest, signal?: AbortSignal): Promise<PreviewResponse> =>
  request("POST", "/api/keyboards/preview", token, PreviewResponseSchema, signal, body);
export const addKeyboard = (token: string, body: AddRequest): Promise<AddResponse> => request("POST", "/api/keyboards/add", token, AddResponseSchema, undefined, body);
export const previewLocalBoardFile = (token: string, body: LocalFilePreviewRequest, signal?: AbortSignal): Promise<LocalFilePreviewResponse> =>
  request("POST", "/api/keyboards/local-file/preview", token, LocalFilePreviewResponseSchema, signal, body);
export const addLocalBoardFile = (token: string, body: LocalFileAddRequest): Promise<AddResponse> =>
  request("POST", "/api/keyboards/local-file/add", token, AddResponseSchema, undefined, body);
export const previewPut = (token: string, body: PutRequest, signal?: AbortSignal): Promise<PutPreviewResponse> =>
  request("POST", "/api/keyboards/put/preview", token, PutPreviewResponseSchema, signal, body);
export const putConfig = (token: string, body: PutRequest): Promise<PutResponse> => request("POST", "/api/keyboards/put", token, PutResponseSchema, undefined, body);
export const fetchOpenProposals = async (token: string, ref: string, signal?: AbortSignal): Promise<ProposalCard[]> =>
  (await request("GET", `/api/configs/${encodeURIComponent(ref)}/proposals`, token, ProposalsResponseSchema, signal)).proposals;
/** Your keyboards' Restore, for a refusal that names a removed keyboard (R6-08). Syncing stays paused (D-476). */
export const restoreKeyboard = (token: string, board: string): Promise<CollectionKeyboard> =>
  request("POST", "/api/keyboards/restore", token, CollectionKeyboardSchema, undefined, { board });
