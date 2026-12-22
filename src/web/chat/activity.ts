// The quiet line under a streaming reply, from the agent tool that is running (docs/blueprint/03-agent.md#tools).
const LABELS: Readonly<Record<string, string>> = {
  open_view: "Opening the view…",
  list_layouts: "Finding your configs…",
  get_layout: "Looking at your layout…",
  find_function: "Looking at your layout…",
  get_review: "Reading the board review…",
  get_typing_findings: "Reading your typing results…",
  retarget_layer_hold: "Checking a layer hold…",
  mirror_keys: "Matching keys on the other hand…",
  map_keys: "Matching keys across keyboards…",
  put_config: "Preparing a copy of your config…",
  create_config: "Creating a config…",
  ask_user: "Preparing a question…",
  analyse_change: "Checking a change…",
  propose_changes: "Preparing your options…",
  record_priority: "Noting what matters to you…",
  update_decision_outcome: "Updating your notes…",
};

export const toolActivity = (name: string): string => Object.hasOwn(LABELS, name) ? LABELS[name]! : "Working…";
