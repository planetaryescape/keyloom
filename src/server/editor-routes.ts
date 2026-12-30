// The rung 2 write routes (src/api/http.ts lists them). The caller has already passed the Host and
// token checks, so this module only decides method, body and the backend call.
import { z } from "zod";
import { ReviewActivitiesSchema } from "../api/review.ts";
import {
  ApplyPayloadSchema,
  ApplyResponseSchema,
  BoardListResponseSchema,
  BuildRequestSchema,
  BuildSchema,
  CheckRequestSchema,
  CheckResponseSchema,
  FittingRevisionResponseSchema,
  FlashCheckResponseSchema,
  FlashSchema,
  ImportResponseSchema,
  LayoutExportDocumentSchema,
  ParseBindingRequestSchema,
  ParseBindingResponseSchema,
  RevisionListResponseSchema,
  UndoRequestSchema,
  UndoResponseSchema,
  UpgradeResponseSchema,
  IMPORT_TOO_LARGE,
  type ApiErrorBody,
} from "../api/http.ts";
import { EditorError, type EditorBackend } from "./editor-backend.ts";

// The most any request body may carry. Change sets are small; this stops a runaway client
// before the body is read into memory.
export const MAX_BODY_BYTES = 1_000_000;

// An uploaded export is a zip of a few hundred kB at most; the cap only stops a runaway upload.
export const MAX_IMPORT_BYTES = 8_000_000;

const EmptyBody = z.object({}).strict();

type Method = "GET" | "POST";
type Route = {
  method: Method;
  run: (backend: EditorBackend, id: string, request: Request) => Promise<Response>;
};

// Route patterns over the path segments after /api. The one `:` segment is captured, URL-decoded.
const ROUTES: readonly (readonly [pattern: string, route: Route])[] = [
  ["layouts/:/check", { method: "POST", run: (b, ref, r) => check(b, ref, r) }],
  ["layouts/:/parse-binding", { method: "POST", run: (b, ref, r) => parseBinding(b, ref, r) }],
  ["layouts/:/apply", { method: "POST", run: (b, ref, r) => apply(b, ref, r) }],
  ["change-sets/:/apply", { method: "POST", run: (b, id, r) => applyChangeSet(b, id, r) }],
  ["layouts/:/undo", { method: "POST", run: (b, ref, r) => undo(b, ref, r) }],
  ["layouts/:/upgrade", { method: "POST", run: (b, ref, r) => upgrade(b, ref, r) }],
  ["layouts/:/opened", { method: "POST", run: async (b, ref) => { await b.markOpened(ref); return Response.json({}); } }],
  ["layouts/:/revisions", { method: "GET", run: async (b, ref) => Response.json(RevisionListResponseSchema.parse({ revisions: await b.revisions(ref) })) }],
  ["layouts/:/export", { method: "GET", run: async (b, ref, r) => Response.json(LayoutExportDocumentSchema.parse(await b.exportLayout(ref, revisionQuery(r)))) }],
  ["boards", { method: "GET", run: async (b) => Response.json(BoardListResponseSchema.parse({ boards: await b.boards() })) }],
  ["import", { method: "POST", run: (b, _id, r) => importUpload(b, r) }],
  ["layouts/:/builds", { method: "POST", run: (b, ref, r) => startBuild(b, ref, r) }],
  ["builds/:", { method: "GET", run: (b, id) => found(b.getBuild(id), BuildSchema, "build") }],
  ["builds/:/flashes", { method: "POST", run: (b, id, r) => startFlash(b, id, r) }],
  ["flashes/:", { method: "GET", run: (b, id) => found(b.getFlash(id), FlashSchema, "flash") }],
  ["builds/:/layout", { method: "GET", run: async (b, code) => Response.json(LayoutExportDocumentSchema.parse(await b.exportBuildLayout(code))) }],
  ["builds/:/artifact", { method: "GET", run: (b, id) => artifact(b, id) }],
  ["builds/:/reveal", { method: "POST", run: (b, id, r) => reveal(b, id, r) }],
  ["flashes/:/cancel", { method: "POST", run: (b, id, r) => cancelFlash(b, id, r) }],
  ["flashes/:/check", { method: "POST", run: (b, id, r) => checkFlash(b, id, r) }],
  ["layouts/:/fitting-revision", { method: "GET", run: (b, ref) => fittingRevision(b, ref) }],
  ["builds/:/cancel", { method: "POST", run: (b, id, r) => cancelBuild(b, id, r) }],
];

/** True for paths only the editor serves, so a server without a backend can answer 404 for them. */
export function isEditorPath(pathname: string): boolean {
  return matchRoute(pathname) !== null;
}

/**
 * Handles a request for an editor route, or returns null when the path is not one.
 * A known path with the wrong method is 405, so the browser can tell a typo from a missing feature.
 */
export async function handleEditorRoute(
  request: Request,
  pathname: string,
  backend: EditorBackend,
): Promise<Response | null> {
  const matched = matchRoute(pathname);
  if (matched === null) return null;
  const { route, id } = matched;
  if (request.method !== route.method) {
    return new Response("method not allowed", { status: 405, headers: { allow: route.method } });
  }
  try {
    return await route.run(backend, id, request);
  } catch (error) {
    if (error instanceof EditorError) return fail(error.status, error.code, error.message, error.validation, error.board);
    throw error;
  }
}

function matchRoute(pathname: string): { route: Route; id: string } | null {
  if (!pathname.startsWith("/api/")) return null;
  const segments = pathname.slice("/api/".length).split("/");
  for (const [pattern, route] of ROUTES) {
    const expected = pattern.split("/");
    if (expected.length !== segments.length) continue;
    let id = "";
    let matches = true;
    for (const [index, part] of expected.entries()) {
      const segment = segments[index] as string;
      if (part === ":") {
        const decoded = decode(segment);
        if (decoded === null) return null;
        id = decoded;
      } else if (part !== segment) {
        matches = false;
        break;
      }
    }
    if (matches) return { route, id };
  }
  return null;
}

// A malformed escape is a 404 for the route, not a 500: the client built the URL from known ids.
function decode(segment: string): string | null {
  try {
    const value = decodeURIComponent(segment);
    return value.length > 0 ? value : null;
  } catch {
    return null;
  }
}

function fail(status: number, code: string, message: string, validation?: ApiErrorBody["validation"], board?: string): Response {
  const body: ApiErrorBody = { error: { code, message, ...(board === undefined ? {} : { board }) }, ...(validation === undefined ? {} : { validation }) };
  return Response.json(body, { status });
}

// A revision named in a read's query; absent or empty means the head.
function revisionQuery(request: Request): string | undefined {
  const rev = new URL(request.url).searchParams.get("rev")?.trim();
  return rev === undefined || rev === "" ? undefined : rev;
}

// Requiring application/json keeps every write a request a plain HTML form can't send, on top of
// the token header (which already forces a CORS preflight that the server never answers).
async function readBody<T>(request: Request, schema: z.ZodType<T>): Promise<T | Response> {
  const type = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (type !== "application/json") {
    return fail(415, "content_type", "Send this request as application/json.");
  }
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) return fail(413, "too_large", "The request body is too large.");
  let json: unknown;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return fail(413, "too_large", "The request body is too large.");
    json = JSON.parse(text);
  } catch {
    return fail(400, "schema", "The request body is not valid JSON.");
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    const where = first === undefined || first.path.length === 0 ? "" : ` at ${first.path.join(".")}`;
    return fail(400, "schema", `The request body is not valid${where}: ${first?.message ?? "unknown problem"}.`);
  }
  return parsed.data;
}

async function check(backend: EditorBackend, ref: string, request: Request): Promise<Response> {
  const body = await readBody(request, CheckRequestSchema);
  if (body instanceof Response) return body;
  const validation = await backend.check(ref, body);
  return Response.json(CheckResponseSchema.parse({ validation }));
}

async function parseBinding(backend: EditorBackend, ref: string, request: Request): Promise<Response> {
  const body = await readBody(request, ParseBindingRequestSchema);
  if (body instanceof Response) return body;
  return Response.json(ParseBindingResponseSchema.parse(await backend.parseBinding(ref, body)));
}

async function apply(backend: EditorBackend, ref: string, request: Request): Promise<Response> {
  const body = await readBody(request, ApplyPayloadSchema);
  if (body instanceof Response) return body;
  return Response.json(ApplyResponseSchema.parse(await backend.apply(ref, body.rollPreview ?? body)));
}

// The body is `{}`, like a flash's: the change set is already stored, so the request carries nothing else.
async function applyChangeSet(backend: EditorBackend, changeSetId: string, request: Request): Promise<Response> {
  const body = await readBody(request, EmptyBody);
  if (body instanceof Response) return body;
  return Response.json(ApplyResponseSchema.parse(await backend.applyChangeSet(changeSetId)));
}

async function upgrade(backend: EditorBackend, ref: string, request: Request): Promise<Response> {
  const body = await readBody(request, EmptyBody);
  if (body instanceof Response) return body;
  return Response.json(UpgradeResponseSchema.parse(await backend.upgrade(ref)));
}

async function undo(backend: EditorBackend, ref: string, request: Request): Promise<Response> {
  const body = await readBody(request, UndoRequestSchema);
  if (body instanceof Response) return body;
  return Response.json(UndoResponseSchema.parse(await backend.undo(ref, body)));
}

// The file is the request body, not a form field: application/octet-stream can't be sent by a plain HTML form,
// which keeps this write as closed to other sites as the JSON ones. Everything else rides in the query.
async function importUpload(backend: EditorBackend, request: Request): Promise<Response> {
  const type = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (type !== "application/octet-stream") return fail(415, "content_type", "Send the file as application/octet-stream.");
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_IMPORT_BYTES) return fail(413, "too_large", IMPORT_TOO_LARGE);
  const query = new URL(request.url).searchParams;
  const board = query.get("board");
  const filename = query.get("filename");
  const name = query.get("name")?.trim();
  if (!board || !filename) return fail(400, "schema", "Name the board and the file: ?board=...&filename=...");
  const selection = query.get("activities");
  const activities = selection === null ? undefined : ReviewActivitiesSchema.safeParse(selection.split(",").map((id) => id.trim()));
  if (activities && !activities.success) return fail(400, "schema", "Choose activities from prose, typescript, python, json, shell or shortcuts, without duplicates.");
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > MAX_IMPORT_BYTES) return fail(413, "too_large", IMPORT_TOO_LARGE);
  return Response.json(ImportResponseSchema.parse(await backend.importUpload({ board, filename, bytes, ...(name ? { name } : {}), ...(activities?.data === undefined ? {} : { reviewActivities: activities.data }) })), { status: 201 });
}

async function startBuild(backend: EditorBackend, ref: string, request: Request): Promise<Response> {
  const body = await readBody(request, BuildRequestSchema);
  if (body instanceof Response) return body;
  return Response.json(BuildSchema.parse(await backend.startBuild(ref, body)), { status: 202 });
}

// The body is `{}`; reading it anyway keeps the content-type rule uniform across every POST.
async function startFlash(backend: EditorBackend, buildId: string, request: Request): Promise<Response> {
  const body = await readBody(request, EmptyBody);
  if (body instanceof Response) return body;
  return Response.json(FlashSchema.parse(await backend.startFlash(buildId)), { status: 202 });
}

// The file goes out as a download: the page fetches it with its token and saves the blob, so a link alone can't take it.
async function artifact(backend: EditorBackend, buildId: string): Promise<Response> {
  const file = await backend.buildArtifact(buildId);
  if (file === null) return fail(404, "not_found", "This build has no firmware file. Build it again.");
  return new Response(Bun.file(file.path), {
    headers: {
      "content-type": "application/octet-stream",
      "content-disposition": `attachment; filename="${file.filename.replace(/[^\w.-]/g, "_")}"`,
      "cache-control": "no-store",
    },
  });
}

async function reveal(backend: EditorBackend, buildId: string, request: Request): Promise<Response> {
  const body = await readBody(request, EmptyBody);
  if (body instanceof Response) return body;
  await backend.revealBuild(buildId);
  return Response.json({});
}

async function found<T>(pending: Promise<T | null>, schema: z.ZodType<T>, what: string): Promise<Response> {
  const value = await pending;
  if (value === null) return fail(404, "not_found", `No such ${what}.`);
  return Response.json(schema.parse(value));
}

const unsupported = (): Response => fail(404, "not_found", "This keyloom can't do that.");

async function cancelFlash(backend: EditorBackend, flashId: string, request: Request): Promise<Response> {
  const body = await readBody(request, EmptyBody);
  if (body instanceof Response) return body;
  if (backend.cancelFlash === undefined) return unsupported();
  return Response.json(FlashSchema.parse(await backend.cancelFlash(flashId)));
}

// A POST, though it only reads the keyboard: when the keyboard runs the build, the flash is recorded as verified.
async function checkFlash(backend: EditorBackend, flashId: string, request: Request): Promise<Response> {
  const body = await readBody(request, EmptyBody);
  if (body instanceof Response) return body;
  if (backend.checkFlash === undefined) return unsupported();
  return Response.json(FlashCheckResponseSchema.parse(await backend.checkFlash(flashId)));
}

async function fittingRevision(backend: EditorBackend, ref: string): Promise<Response> {
  if (backend.fittingRevision === undefined) return unsupported();
  return Response.json(FittingRevisionResponseSchema.parse({ revision: await backend.fittingRevision(ref) }));
}

// Answers 202 as soon as the stop is asked for, with the build as it is now; the page's poll sees it end as stopped (R3-10). Waiting here
// for a container to be removed on a busy VM would hold the request open for as long as that takes.
async function cancelBuild(backend: EditorBackend, buildId: string, request: Request): Promise<Response> {
  const body = await readBody(request, EmptyBody);
  if (body instanceof Response) return body;
  if (backend.cancelBuild === undefined) return unsupported();
  return Response.json(BuildSchema.parse(await backend.cancelBuild(buildId)), { status: 202 });
}
