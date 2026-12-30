// Numbered SQL migrations (02). The files are imported as text so `bun build --compile`
// embeds them; a migration is added by adding the file and one line here.
import m0001 from "./migrations/0001_layouts_and_revisions.sql" with { type: "text" };
import m0002 from "./migrations/0002_change_sets.sql" with { type: "text" };
import m0003 from "./migrations/0003_builds_and_flashes.sql" with { type: "text" };
import m0004 from "./migrations/0004_conversations_and_messages.sql" with { type: "text" };
import m0005 from "./migrations/0005_decisions.sql" with { type: "text" };
import m0006 from "./migrations/0006_decision_lifecycle.sql" with { type: "text" };
import m0007 from "./migrations/0007_conversation_provider.sql" with { type: "text" };
import m0008 from "./migrations/0008_keyboard_sync.sql" with { type: "text" };
import m0009 from "./migrations/0009_typing_sessions.sql" with { type: "text" };
import m0010 from "./migrations/0010_configs_and_versions.sql" with { type: "text" };
import m0011 from "./migrations/0011_board_reviews.sql" with { type: "text" };
import m0012 from "./migrations/0012_chat_presentations.sql" with { type: "text" };
import m0013 from "./migrations/0013_agent_runs.sql" with { type: "text" };
import m0014 from "./migrations/0014_agent_request_cancellations.sql" with { type: "text" };
import m0015 from "./migrations/0015_review_workloads.sql" with { type: "text" };
import m0016 from "./migrations/0016_review_freshness.sql" with { type: "text" };
import m0017 from "./migrations/0017_keyboard_collection.sql" with { type: "text" };
import m0018 from "./migrations/0018_layout_opened.sql" with { type: "text" };
import m0019 from "./migrations/0019_build_error_code.sql" with { type: "text" };
import m0020 from "./migrations/0020_flash_error_code.sql" with { type: "text" };
import m0021 from "./migrations/0021_kanata_seen.sql" with { type: "text" };
import m0022 from "./migrations/0022_review_ai_code.sql" with { type: "text" };
import m0023 from "./migrations/0023_sync_codes.sql" with { type: "text" };
import m0024 from "./migrations/0024_openai_conversations.sql" with { type: "text" };
import m0025 from "./migrations/0025_keyboard_reads.sql" with { type: "text" };

export const MIGRATIONS: ReadonlyArray<{ version: number; name: string; sql: string }> = [
  { version: 1, name: "0001_layouts_and_revisions", sql: m0001 },
  { version: 2, name: "0002_change_sets", sql: m0002 },
  { version: 3, name: "0003_builds_and_flashes", sql: m0003 },
  { version: 4, name: "0004_conversations_and_messages", sql: m0004 },
  { version: 5, name: "0005_decisions", sql: m0005 },
  { version: 6, name: "0006_decision_lifecycle", sql: m0006 },
  { version: 7, name: "0007_conversation_provider", sql: m0007 },
  { version: 8, name: "0008_keyboard_sync", sql: m0008 },
  { version: 9, name: "0009_typing_sessions", sql: m0009 },
  { version: 10, name: "0010_configs_and_versions", sql: m0010 },
  { version: 11, name: "0011_board_reviews", sql: m0011 },
  { version: 12, name: "0012_chat_presentations", sql: m0012 },
  { version: 13, name: "0013_agent_runs", sql: m0013 },
  { version: 14, name: "0014_agent_request_cancellations", sql: m0014 },
  { version: 15, name: "0015_review_workloads", sql: m0015 },
  { version: 16, name: "0016_review_freshness", sql: m0016 },
  { version: 17, name: "0017_keyboard_collection", sql: m0017 },
  { version: 18, name: "0018_layout_opened", sql: m0018 },
  { version: 19, name: "0019_build_error_code", sql: m0019 },
  { version: 20, name: "0020_flash_error_code", sql: m0020 },
  { version: 21, name: "0021_kanata_seen", sql: m0021 },
  { version: 22, name: "0022_review_ai_code", sql: m0022 },
  { version: 23, name: "0023_sync_codes", sql: m0023 },
  { version: 24, name: "0024_openai_conversations", sql: m0024 },
  { version: 25, name: "0025_keyboard_reads", sql: m0025 },
];
