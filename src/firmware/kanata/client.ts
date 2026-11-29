// kanata's TCP server (21): newline-terminated JSON on a loopback port, started by the daemon with `-p 127.0.0.1:<port>`.
// keyloom asks it to reload a file and waits for the answer, then reads back the layer names and virtual keys. The port is
// plaintext and unauthenticated, which is acceptable on a single-user laptop because it is bound to loopback.

export class KanataConnectionError extends Error {
  override name = "KanataConnectionError";
  /**
   * The port refused the connection: nothing listens there, which is the one answer that shows kanata has stopped. A timeout or a
   * dropped connection says only that keyloom couldn't read it.
   */
  readonly refused: boolean;
  constructor(message: string, opts: { refused?: boolean } = {}) {
    super(message);
    this.refused = opts.refused ?? false;
  }
}

const refusedError = (err: Error): boolean => (err as Error & { code?: unknown }).code === "ECONNREFUSED";
export class KanataProtocolError extends Error {
  override name = "KanataProtocolError";
}

export type KanataEndpoint = { port: number; host?: string };

type Json = Record<string, unknown>;

type Waiter = { reply: string; resolve(m: Json): void; reject(err: Error): void };

/** One open TCP connection to kanata. It answers one request at a time; `KanataChannel` decides which. */
class KanataConnection {
  private socket: { end(): void; write(data: string): number; unref(): void } | undefined;
  private waiter: Waiter | undefined;
  private buffer = "";
  closed = false;
  /** How many requests this connection has answered: a drop before the first answer is not a stale reused connection. */
  answered = 0;

  private constructor(private readonly port: number) {}

  static open(endpoint: KanataEndpoint): Promise<KanataConnection> {
    const c = new KanataConnection(endpoint.port);
    const notListening = (err: Error) => new KanataConnectionError(`kanata isn't listening on port ${endpoint.port} (${err.message})`, { refused: refusedError(err) });
    return new Promise<KanataConnection>((resolve, reject) => {
      Bun.connect({
        hostname: endpoint.host ?? "127.0.0.1",
        port: endpoint.port,
        socket: {
          open: (s) => {
            c.socket = s;
            // An idle connection must not keep a CLI command running after its work is done.
            s.unref();
            resolve(c);
          },
          data: (_s, chunk) => c.read(Buffer.from(chunk).toString("utf8")),
          error: (_s, err) => c.drop(new KanataConnectionError(`couldn't talk to kanata on port ${c.port}: ${err.message}`)),
          close: () => c.drop(undefined),
          connectError: (_s, err) => reject(notListening(err)),
        },
      }).catch((err: Error) => reject(notListening(err)));
    });
  }

  /** Writes the command and settles with the first message that carries `reply`, or kanata's `Error`, or the connection's end. */
  ask(command: Json, reply: string): Promise<Json> {
    return new Promise<Json>((resolve, reject) => {
      if (this.closed) return reject(new KanataConnectionError(`kanata closed the connection before answering ${reply}`));
      this.waiter = { reply, resolve, reject };
      this.socket?.write(`${JSON.stringify(command)}\n`);
    });
  }

  /** kanata also pushes events (`LayerChange`, `ConfigFileReload`) to every client, so lines that are not the answer are skipped. */
  private read(text: string): void {
    this.buffer += text;
    let nl = this.buffer.indexOf("\n");
    while (nl >= 0) {
      const line = this.buffer.slice(0, nl).trim();
      this.buffer = this.buffer.slice(nl + 1);
      nl = this.buffer.indexOf("\n");
      if (line === "") continue;
      let message: unknown;
      try {
        message = JSON.parse(line);
      } catch {
        continue;
      }
      if (typeof message !== "object" || message === null) continue;
      const m = message as Json;
      const w = this.waiter;
      if (!w) continue;
      if (w.reply in m) {
        this.waiter = undefined;
        this.answered++;
        w.resolve((m[w.reply] ?? {}) as Json);
      } else if ("Error" in m) {
        this.waiter = undefined;
        this.answered++;
        w.reject(new KanataProtocolError(`kanata said: ${JSON.stringify(m.Error)}`));
      }
    }
  }

  /** Ends the connection. A waiting request gets `err`, or "closed before answering"; `silent` leaves it unsettled for a timeout to answer. */
  drop(err: KanataConnectionError | undefined, silent = false): void {
    if (this.closed) return;
    this.closed = true;
    try {
      this.socket?.end();
    } catch {
      // already closed
    }
    const w = this.waiter;
    this.waiter = undefined;
    if (w && !silent) w.reject(err ?? new KanataConnectionError(`kanata closed the connection before answering ${w.reply}`));
  }
}

/**
 * Every request to one port, over one connection kept open between them (D-667). kanata 1.12.0 keeps a file descriptor for each
 * client that disconnects, until a later broadcast to it fails. A connection per request leaked one descriptor per request, and the
 * sync engine's poll ran the daemon out of its 4096 in under three hours, which aborted kanata. Requests go one at a time, because
 * kanata's answers carry no request id. A connection that closes is replaced on the next request.
 */
class KanataChannel {
  private connection: KanataConnection | undefined;
  private opening: Promise<KanataConnection> | undefined;
  private chain: Promise<unknown> = Promise.resolve();

  constructor(private readonly endpoint: KanataEndpoint) {}

  request(command: Json, reply: string, timeoutMs: number): Promise<Json> {
    const run = this.chain.then(() => this.send(command, reply, timeoutMs));
    this.chain = run.catch(() => {});
    return run;
  }

  private async send(command: Json, reply: string, timeoutMs: number): Promise<Json> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let timedOut = false;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        timedOut = true;
        reject(new KanataConnectionError(`kanata did not answer ${reply} within ${timeoutMs} ms`));
        // A late answer would be read as the next request's, so the connection goes with the request that timed out.
        this.connection?.drop(undefined, true);
      }, timeoutMs);
    });
    try {
      return await Promise.race([this.exchange(command, reply, () => timedOut), timeout]);
    } finally {
      clearTimeout(timer);
    }
  }

  private async exchange(command: Json, reply: string, timedOut: () => boolean): Promise<Json> {
    // A request that timed out while its connection opened is never sent: its caller was told it failed, and a late ReloadFile would
    // reload a config the caller thinks wasn't loaded.
    const gone = () => new KanataConnectionError(`kanata did not answer ${reply} in time`);
    const c = await this.live();
    if (timedOut()) throw gone();
    try {
      return await c.ask(command, reply);
    } catch (err) {
      // kanata restarted while the connection sat idle, and its close hadn't arrived yet: one fresh connection, once.
      // A timeout never lands here: it settles `send` and leaves this exchange unanswered.
      if (!(err instanceof KanataConnectionError && c.answered > 0)) throw err;
      const fresh = await this.live();
      if (timedOut()) throw gone();
      return fresh.ask(command, reply);
    }
  }

  /** The open connection, or the one being opened: a request after a timeout waits for that open rather than starting a second one. */
  private live(): Promise<KanataConnection> {
    if (this.connection && !this.connection.closed) return Promise.resolve(this.connection);
    this.connection = undefined;
    this.opening ??= KanataConnection.open(this.endpoint)
      .then((c) => (this.connection = c))
      .finally(() => {
        this.opening = undefined;
      });
    return this.opening;
  }
}

const channels = new Map<string, KanataChannel>();

/** Sends one command and resolves with the first message that carries `reply`, over the port's shared connection. */
export function kanataRequest(endpoint: KanataEndpoint, command: Json, reply: string, timeoutMs: number): Promise<Json> {
  const key = `${endpoint.host ?? "127.0.0.1"}:${endpoint.port}`;
  let channel = channels.get(key);
  if (!channel) {
    channel = new KanataChannel(endpoint);
    channels.set(key, channel);
  }
  return channel.request(command, reply, timeoutMs);
}

export const DEFAULT_TIMEOUT_MS = 3000;

export async function reloadFile(e: KanataEndpoint, path: string, timeoutMs = 5000): Promise<{ ok: boolean }> {
  // `wait` makes kanata answer once the reload finished, so a bad file is an answer and not a silence.
  const r = await kanataRequest(e, { ReloadFile: { path, wait: true, timeout_ms: timeoutMs } }, "ReloadResult", timeoutMs + 1000);
  return { ok: r.ok === true };
}

export async function layerNames(e: KanataEndpoint, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<string[]> {
  const r = await kanataRequest(e, { RequestLayerNames: {} }, "LayerNames", timeoutMs);
  return Array.isArray(r.names) ? r.names.filter((n): n is string => typeof n === "string") : [];
}

export async function fakeKeyNames(e: KanataEndpoint, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<string[]> {
  const r = await kanataRequest(e, { RequestFakeKeyNames: {} }, "FakeKeyNames", timeoutMs);
  return Array.isArray(r.names) ? r.names.filter((n): n is string => typeof n === "string") : [];
}

export async function hello(e: KanataEndpoint, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<{ version: string; protocol: number | null }> {
  const r = await kanataRequest(e, { Hello: {} }, "HelloOk", timeoutMs);
  return { version: typeof r.version === "string" ? r.version : "unknown", protocol: typeof r.protocol === "number" ? r.protocol : null };
}
