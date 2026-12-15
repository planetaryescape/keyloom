import type { ServerWebSocket } from "bun";
import { WindowActionSchema } from "../api/window.ts";

const WINDOW_TIMEOUT_MS = 5000;

type Client = ServerWebSocket<{ id: string }>;
type Pending = { id: string; finish: (response: Response) => void };

function failure(status: number, message: string) {
  return Response.json({ error: { code: "window", message } }, { status });
}

export function windowControl() {
  const clients = new Map<string, Client>();
  const pending = new Map<Client, Pending>();
  const websocket = {
    data: { id: "" },
    idleTimeout: 0,
    open(client: Client) {
      clients.set(client.data.id, client);
    },
    close(client: Client) {
      clients.delete(client.data.id);
      pending.get(client)?.finish(failure(409, "Window closed. Check the result before trying again."));
    },
    message(client: Client, message: string | Buffer) {
      const job = pending.get(client);
      if (!job || Buffer.isBuffer(message)) return;
      try {
        const reply = JSON.parse(message);
        if (job.id === reply.id) job.finish(reply.error ? failure(409, reply.error) : Response.json(reply.result));
      } catch {
        job.finish(failure(502, "Unreadable window reply."));
      }
    },
  };
  async function handle(request: Request, pathname: string) {
    if (pathname === "/api/windows" && request.method === "GET") return Response.json({ windows: [...clients.keys()] });
    if (request.method !== "POST" || !request.headers.get("content-type")?.startsWith("application/json")) return failure(400, "Send a JSON action.");
    const action = WindowActionSchema.safeParse(await request.json().catch(() => null));
    if (!action.success) return failure(400, "Invalid window action. See live window <id> --schema.");
    const client = clients.get(pathname.slice("/api/windows/".length));
    if (!client) return failure(404, "Window not found. Run keyloom live windows.");
    if (pending.has(client)) return failure(409, "Window is busy.");
    return new Promise<Response>((resolve) => {
      const id = crypto.randomUUID();
      const expiresAt = Date.now() + WINDOW_TIMEOUT_MS;
      const timeout = setTimeout(() => finish(failure(504, "No reply. Check the window before trying again.")), WINDOW_TIMEOUT_MS);
      const finish = (response: Response) => {
        clearTimeout(timeout);
        pending.delete(client);
        resolve(response);
      };
      pending.set(client, { id, finish });
      if (client.send(JSON.stringify({ id, expiresAt, action: action.data })) === 0) finish(failure(409, "Window disconnected."));
    });
  }
  return { websocket, handle };
}
