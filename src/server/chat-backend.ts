import type { ProviderModelsRequest, ObservedChatEvent, ChatProviderChoice, ChatProviderKey, ChatProviderKeySaved, ChatProviderStatus, ChatProviderStatusInput, ChatRequest, ConversationDetail, ConversationSummary } from "../api/http.ts";
import type { AgentRunRequest, AgentRunSnapshot, AgentRequestCancellation } from "../api/agent-runs.ts";
import type { ViewAck, ViewResult } from "../api/open-view.ts";

// The server's chat interface (rung 3). Like EditorBackend, the CLI injects the app-backed
// implementation, so the server knows nothing about the model, the SDK or the database.
export interface ChatBackend {
  runs?: {
    acknowledgeView?(id: string, ack: ViewAck): Promise<ViewResult>;
    start(request: AgentRunRequest): Promise<AgentRunSnapshot>;
    get(id: string): Promise<AgentRunSnapshot>;
    latest(conversationId: string): Promise<AgentRunSnapshot | null>;
    answer(id: string, requestId: string, answer: { toolUseId: string; text: string }): Promise<AgentRunSnapshot>;
    cancel(id: string): Promise<AgentRunSnapshot>;
    cancelRequest?(requestId: string): Promise<AgentRequestCancellation>;
    drain(): Promise<void>;
  };
  /**
   * Runs one agent turn, calling `emit` as it goes. The first event is `start`, once the message is
   * validated and stored; a failure before that rejects with a ChatError, and one after it rejects
   * and is reported to the browser as an `error` event. `signal` aborts when the browser goes away.
   */
  send(ref: string, request: ChatRequest, emit: (event: ObservedChatEvent) => void, signal: AbortSignal): Promise<void>;
  /** Which provider the next new conversation uses, and what each still needs. */
  provider(): Promise<ChatProviderStatusInput>;
  models?(query: ProviderModelsRequest, signal: AbortSignal): Promise<string[]>;
  /** Saves the provider and model the next new conversation starts on; a conversation already going keeps its own (D-111). */
  chooseProvider(choice: ChatProviderChoice): Promise<ChatProviderStatusInput>;
  /** Checks a pasted key, saves it in the system key store and uses it from the next message (D-496). Absent on a fake. */
  saveKey?(request: ChatProviderKey): Promise<ChatProviderKeySaved>;
  forgetKey?(provider: ChatProviderKey["provider"]): Promise<ChatProviderStatus>;
  /** Starts or stops a `codex login` the server waits on. */
  codexSignIn?(action: "start" | "cancel"): Promise<ChatProviderStatus>;
  list(ref: string): Promise<ConversationSummary[] | null>;
  get(id: string): Promise<ConversationDetail | null>;
  /** Retires a priority from its chip; false when there is no such priority. */
  retirePriority(id: string): Promise<boolean>;
}

/** A failure the browser should see as-is: the status and code go into ApiErrorBody (or an `error` event). */
export class ChatError extends Error {
  constructor(
    readonly status: 400 | 402 | 404 | 409 | 429 | 502 | 503,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ChatError";
  }
}
