// The new-keyboard routes (22, D-336; src/api/keyboards.ts lists them). startServer calls `handleKeyboardRoute` for every /api request
// after its Host check, and serves the Response when one comes back.
import type { z } from "zod";
import type { ApiErrorBody } from "../api/http.ts";
import {
  AddRequestSchema, AddResponseSchema, DetectResponseSchema, LocalFileAddRequestSchema, LocalFilePreviewRequestSchema, LocalFilePreviewResponseSchema, PreviewRequestSchema, PreviewResponseSchema, PutPreviewResponseSchema, PutRequestSchema, PutResponseSchema,
  KeyboardReadEventSchema, type KeyboardReadRequest, KeyboardReadRequestSchema, KeyboardReadResponseSchema, SaveKeyboardReadSchema, SavedKeyboardReadSchema, CollectionResponseSchema, CollectionActionSchema, CollectionKeyboardSchema,
} from "../api/keyboards.ts";
import { zipSync, strToU8 } from "fflate";
import { checkToken } from "./guard.ts";
import { KeyboardsError, type KeyboardsBackend } from "./keyboards-backend.ts";

const MAX_BODY_BYTES = 10_000;
const MAX_LOCAL_FILE_BYTES = 512_000;

const errorResponse = (status: number, code: string, message: string, board?: string, boardName?: string): Response =>
  Response.json({ error: { code, message, ...(board === undefined ? {} : { board }), ...(boardName === undefined ? {} : { boardName }) } } satisfies ApiErrorBody, { status });

type Action = "saveRead" | "read" | "detect" | "preview" | "add" | "localFilePreview" | "localFileAdd" | "putPreview" | "put" | "collection" | "remove" | "restore" | "contribute";
type Route = { method: "GET" | "POST"; action: Action };
const ROUTES = new Map<string, Route>(Object.entries({
  "/api/keyboards/read/save": { method: "POST", action: "saveRead" },
  "/api/keyboards/read": { method: "POST", action: "read" },
  "/api/keyboards/collection": { method: "GET", action: "collection" },
  "/api/keyboards/remove": { method: "POST", action: "remove" },
  "/api/keyboards/restore": { method: "POST", action: "restore" },
  "/api/keyboards/contribute": { method: "POST", action: "contribute" },
  "/api/keyboards/detect": { method: "GET", action: "detect" },
  "/api/keyboards/preview": { method: "POST", action: "preview" },
  "/api/keyboards/add": { method: "POST", action: "add" },
  "/api/keyboards/local-file/preview": { method: "POST", action: "localFilePreview" },
  "/api/keyboards/local-file/add": { method: "POST", action: "localFileAdd" },
  "/api/keyboards/put/preview": { method: "POST", action: "putPreview" },
  "/api/keyboards/put": { method: "POST", action: "put" },
} satisfies Record<string, Route>));

async function readBody<T>(request: Request, schema: z.ZodType<T>, maxBytes: number = MAX_BODY_BYTES): Promise<T | Response> {
  const type = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (type !== "application/json") return errorResponse(415, "content_type", "Send this request as application/json.");
  const text = await request.text();
  if (text.length > maxBytes) return errorResponse(413, "too_large", "The request body is too large.");
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return errorResponse(400, "schema", "The request body is not valid JSON.");
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return errorResponse(400, "schema", `The request body is not valid${first && first.path.length > 0 ? ` at ${first.path.join(".")}` : ""}: ${first?.message ?? "unknown problem"}.`);
  }
  return parsed.data;
}

function streamRead(read: NonNullable<KeyboardsBackend["read"]>, body: KeyboardReadRequest, signal: AbortSignal) {
  const encoder = new TextEncoder();
  const cancel = new AbortController();
  const combined = AbortSignal.any([signal, cancel.signal]);
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: z.infer<typeof KeyboardReadEventSchema>) => {
        if (!combined.aborted) controller.enqueue(encoder.encode("data: " + JSON.stringify(KeyboardReadEventSchema.parse(event)) + "\n\n"));
      };
      void read(body, combined, send).then(send).catch(error => {
        send({ state: "failed", message: error instanceof KeyboardsError ? error.message : "Keyloom could not read the Corne." });
      }).finally(() => { if (!cancel.signal.aborted) controller.close(); });
    },
    cancel() { cancel.abort(); },
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream", "cache-control": "no-store" } });
}

/** Null when the request is not a keyboards route, so startServer carries on with its own. */
export async function handleKeyboardRoute(request: Request, pathname: string, backend: KeyboardsBackend, token: string): Promise<Response | null> {
  if (!pathname.startsWith("/api/keyboards")) return null;
  const route = ROUTES.get(pathname);
  if (route === undefined) return null;
  const denied = checkToken(request, token);
  if (denied) return denied;
  if (request.method !== route.method) return new Response("method not allowed", { status: 405 });
  try {
    if (route.action === "read") {
      if (!backend.read) return errorResponse(404, "not_found", "This version cannot read the keyboard.");
      const body = await readBody(request, KeyboardReadRequestSchema);
      if (body instanceof Response) return body;
      if (request.signal.aborted) return errorResponse(400, "cancelled", "Read cancelled.");
      if (request.headers.get("accept") === "text/event-stream") return streamRead(backend.read, body, request.signal);
      return Response.json(KeyboardReadResponseSchema.parse(await backend.read(body, request.signal)), { headers: { "cache-control": "no-store" } });
    }
    if (route.action === "saveRead") {
      if (!backend.saveRead) return errorResponse(404, "not_found", "This version cannot save a keyboard read.");
      const body = await readBody(request, SaveKeyboardReadSchema);
      if (body instanceof Response) return body;
      return Response.json(SavedKeyboardReadSchema.parse(await backend.saveRead(body)));
    }
    if (route.action === "collection") {
      if (!backend.collection) return errorResponse(404, "not_found", "Keyboard collection management is unavailable in this server.");
      return Response.json(CollectionResponseSchema.parse({ keyboards: await backend.collection() }));
    }
    if (route.action === "remove" || route.action === "restore" || route.action === "contribute") {
      const body = await readBody(request, CollectionActionSchema);
      if (body instanceof Response) return body;
      if (route.action === "contribute") {
        if (!backend.contribution) return errorResponse(404, "not_found", "Contribution export is unavailable.");
        const files = await backend.contribution(body.board);
        const bytes = zipSync(Object.fromEntries(Object.entries(files).map(([path, text]) => [path, strToU8(text)])));
        return new Response(bytes, { headers: { "content-type": "application/zip", "content-disposition": 'attachment; filename="keyloom-board-contribution.zip"' } });
      }
      const action = route.action === "remove" ? backend.remove : backend.restore;
      if (!action) return errorResponse(404, "not_found", "Keyboard collection management is unavailable.");
      return Response.json(CollectionKeyboardSchema.parse(await action(body.board)));
    }
    if (route.action === "detect") {
      const search = new URL(request.url).searchParams.get("search");
      return Response.json(DetectResponseSchema.parse(await backend.detect(search === null || search.trim() === "" ? null : search.trim())));
    }
    if (route.action === "preview") {
      const body = await readBody(request, PreviewRequestSchema);
      if (body instanceof Response) return body;
      return Response.json(PreviewResponseSchema.parse(await backend.preview(body)));
    }
    if (route.action === "add") {
      const body = await readBody(request, AddRequestSchema);
      if (body instanceof Response) return body;
      return Response.json(AddResponseSchema.parse(await backend.add(body)), { status: 201 });
    }
    if (route.action === "localFilePreview") {
      if (!backend.previewLocalFile) return errorResponse(404, "not_found", "Custom layout file preview is unavailable in this server.");
      const body = await readBody(request, LocalFilePreviewRequestSchema, MAX_LOCAL_FILE_BYTES);
      if (body instanceof Response) return body;
      return Response.json(LocalFilePreviewResponseSchema.parse(await backend.previewLocalFile(body)));
    }
    if (route.action === "localFileAdd") {
      if (!backend.addLocalFile) return errorResponse(404, "not_found", "Custom layout file import is unavailable in this server.");
      const body = await readBody(request, LocalFileAddRequestSchema, MAX_LOCAL_FILE_BYTES);
      if (body instanceof Response) return body;
      return Response.json(AddResponseSchema.parse(await backend.addLocalFile(body)), { status: 201 });
    }
    const body = await readBody(request, PutRequestSchema);
    if (body instanceof Response) return body;
    if (route.action === "putPreview") return Response.json(PutPreviewResponseSchema.parse(await backend.previewPut(body)));
    return Response.json(PutResponseSchema.parse(await backend.put(body)), { status: 201 });
  } catch (err) {
    if (err instanceof KeyboardsError) return errorResponse(err.status, err.code, err.message, err.board, err.boardName);
    console.error("keyloom: keyboards request failed", err);
    return errorResponse(500, "internal", "internal error");
  }
}
