# 27: Board review

Source update, 2026-12-30. A full review stays on the chosen provider unless the user selects a [backup for limits](19-model-providers.md#moving-to-another-provider) (D-759).

Source update, 2026-12-21. Local checks also report missing letters and essential keys (D-737), and give three ergonomic hints from estimated letter frequencies: a shortcut that needs one finger twice, pinkies at 22% or more, and same-finger letter pairs at 9% or more (D-738).

Source update, 2026-12-20. A layer without a direct return key can still have a [two-key way back](#return-to-base-with-two-keys). Ask and Review use the same check (D-733).

Source update, 2026-12-20. A home-row warning can offer a [local preview and save](#keep-quick-rolls-as-letters). Review contract 3 rechecks which ZMK profiles decide a hold on press (D-727).

Source update, 2026-12-15. Local checks cover the saved layout when the full review is missing or stale. Dismissals carry across windows. Blank imports wait for a copy (D-726).

Source update, 2026-12-13. The marker names a current finding. A person can edit an affected key or prepare a repair request with the chosen model (D-703).

Status update, 2026-11-13 round 11 (D-562): the review's "couldn't read this config's proposals" keeps its code, so a read that fails the same way offers Restart keyloom, not Try again, and a config deleted elsewhere offers the other layouts.

Status update, 2026-11-12 (D-535): after a usage limit, a provider status keyloom couldn't read says so with **Check again**, and the words name the button shown (Switch to {model}, or Set up another model). Status update, 2026-11-12 (D-527): a Codex usage limit ends the review `unavailable` with code `usage_limit` and its reset time, and offers **Switch to** another ready model (never Codex itself) or **Set up another model**, then **Try again**; once keyloom has moved off Codex, Try again runs on the provider in use and says so. Every running look has a Stop: **Stop testing** while its tests run, **Stop the review** otherwise. A finding's repair request that went out of date offers **Dismiss and run a fresh review**; while the review is busy or being read again it says it is checking and only holds Send.

Status update, 2026-11-11 (D-524): every failed review request shows its words and a button: **Try again** repeats it, and a refused one offers **Read the review again**. That holds before the first review too. **Stop testing** ends a look with activity tests, through `POST /review/stop`. Their container goes with the run's signal.

Status update, 2026-11-11 (D-518): an account the provider refuses ends the review `unavailable` with its code (`ai.code`), **Set up a model** and **Try again**, and **Add credits** when it ran out. An Apply that changed nothing says why beside it, with **Run a fresh review** for a suggestion that no longer fits.

Status: engine and screens built (D-340), with scoped repair requests (D-479) and activity tests (D-473). Grounded automatic proposals, affected-behavior checks, review-contract migration and reconnect invalidation shipped in v0.68.1 (D-474), 2026-11-01. Published CLI and installed desktop-sidecar verification passed on synthetic scratch data; [grounded-review evidence](../research/grounded-board-review.md) records the checks and limits. No real config was applied or keyboard flashed; hardware acceptance is separate.

Follow-up shipped in v0.68.2, 2026-11-02: outdated connected reviews refresh without a button, and unfinished reviews withhold result controls (D-475). The desktop and CLI on PATH were updated and verified; [the receipt](../research/automatic-review-release-v0.68.2.json) records the signed-sidecar CLI source and standalone-asset signature limitation. The app was closed and remained closed.

Rung 1 proposal comparisons shipped in v0.68.4 (D-477): linked proposals show concrete Current/Proposed source values, including semantic binding effects. Incomplete comparisons disable preview and Apply. The v0.68.4 desktop and its signed CLI sidecar were installed and verified at that release closeout; the standalone arm64 CLI asset failed strict signature validation and was not used. The released-frontend browser journey passed all six viewport/theme states, read-only preview and Enter-to-Apply on synthetic data. A separate native-app capture shows the comparison, but its accessibility driver timed out; there is no native Apply claim. The host now runs v0.70.0, whose installed CLI/sidecar passed a separate synthetic human/JSON smoke; that does not establish v0.68.4 CLI rendering. [Release and smoke receipt](../research/ui-audit/review-clarity/rung-1/release-v0.68.4.json) and [review-clarity evidence](../research/ui-audit/review-clarity/rung-1/README.md) record the evidence and limits. No physical keyboard or typing outcome was tested.

BK: "when I connect a keyboard, the ai immediately analyses that board and stores a state of the board with all the warnings and hints and suggestions … and I can just see them somewhere without me needing to ask for them or dig into some menus … it would be nice if it's proactive."

## What it is

A board review is what keyloom found in a saved config under a particular set of constraints and board inputs. Read it from `GET /api/layouts/:ref/review`. Storage retains one row per config/revision, but a fresh analysis replaces its contents when inputs change or the keyboard reconnects. An unchanged revision alone does not make recommendations current.

The checks are stored at once and need no provider. The agent's part arrives after, on whichever model provider is set up, and the page hears about it on the events stream. The panel shows a loading state until the run finishes, then reveals its results. If there is no provider, or the run fails, the review says so in words and shows the source checks.

## The review and its items

```ts
type BoardReview = {
  id; layoutId; revisionId;
  trigger: "connect" | "apply" | "import" | "manual";
  checkedAt;
  checks: { status: "done"; summary: { layers; keys; combos } };
  ai: { status: "pending" | "running" | "done" | "unavailable" | "failed"; reason: string | null; model: string | null };
  workload?: ReviewWorkload;
  freshness?: { current: boolean; reason: string | null };
  behavior?: (BehaviorEvidence & { proposalId: string })[];
  items: ReviewItem[];   // hidden ones included, with dismissedAt
  fixed: FixedItem[];    // the previous review's items this revision no longer produces
};
type ReviewItem = {
  id; source: "check" | "agent"; kind: "problem" | "hint" | "suggestion";
  severity: "error" | "warning" | "info"; code; title; body;
  keys: { layerId; position }[]; layers: string[];
  proposalId: string | null;   // a suggestion's change set
  fixes: string[];             // ids of the problems or hints a suggestion fixes
  dismissedAt: number | null;
};
```

- `id` is `${source}:${code}:${layerIds}:${slots}`, derived from what the finding is about and never from its words. A finding about different keys is a different finding, so hiding "9 keys do nothing" does not hide "8 keys do nothing". A very long list of keys is shortened to a count and a hash.
- `title` and `body` carry markers for the screen to draw: `{key:<layerId>:<position>}` as a cap and `{layer:<layerId>}` as a chip. The agent's markers are checked against the layout, and one that names a layer or key that is not there is written as plain words.
- Problems are `error` (the layout can't be built or saved as it is) or `warning`. Hints and suggestions are `info`.
- `source` is `agent` where the comps said `ai`, so the word matches the code (`source: "agent"`, D-343).

## The checks

`reviewChecks` (`src/validation/review-checks.ts`, pure) turns `standingIssues` into items: every rule the validator applies to a change, read against the layout alone. `layer_unreachable` and `layer_trap` mark the layer. The advice-shaped findings (`homerow_same_hand_mods`, `doubled_letter_tapdance`, `tap_dance_same_action`) are hints, and the rest are problems. The one check the validator had no rule for is `keys_do_nothing`: keys that are empty or transparent on the base layer, as one hint.

## Return to Base with two keys

The Glove80 example has two Space keys. Only the left one opens Nav. With just Magic active over Base and all keys up, hold the left thumb Space key for over 200 ms. Keep holding it, tap 3, then let go. Magic lets the press reach the Nav key that switches to Base.

`layerReturn` checks the saved ZMK bindings in priority order. It looks for a transparent position over a momentary hold or a built-in layer tap. The held layer must put a direct switch to Base on a letter or number key the user can identify. A higher layer can block that switch. The check skips ambiguous timing, a hold shared with a combo and configurations with conditional layers.

Ask can answer “How do I get back from Magic?” locally when one layer matches a current, visible warning and the check finds a route. Review can play the steps on the keyboard. The CLI gives the same sequence in words. All three describe the saved layout. They cannot tell which layers are active on the device.

## The agent's part

One run per current snapshot, using `get_layout`, `retarget_layer_hold`, `find_function`, `analyse_change`, `get_typing_findings` and `propose_changes`, plus `submit_review`. No tool asks BK a question or applies a change.

`get_layout` includes custom behavior definitions and their macro dependencies, modeled macro/tap-dance/combo actions, and separate firmware indices and display numbers. These are source facts, not runtime observations. A legend does not establish intent, and an empty native `tapSteps` array does not establish a no-op.

Automatic proposals must preserve existing functions and each custom or compound key's actions. A model-written `dropFunction` reason is not permission to discard a tap, hold, macro or tap dance. Existing combos, encoder actions, conditional layers and unmodeled firmware source/settings stay unchanged. Pins and tried-and-helpful decisions are hard constraints. Explicit editor/chat choices retain ordinary validation.

Timing changes to modeled hold-tap profiles and tap dances are allowed; preservation protects their actions rather than freezing every timing value. A timing-only candidate still needs separate runtime and workload evidence before any improvement can be claimed.

For an understood native hold-layer key, `retarget_layer_hold` prepares a narrowly checked layer-argument edit while retaining its tap, source definition and other arguments. It saves nothing; the complete proposal must still preserve access to the old target's functions.

The app generates the saved proposal's effects and tradeoffs from the actual ops. Automatic proposals carry no decision draft: applying one must not replace the user's saved reasons with a generic model hypothesis. It also regenerates the displayed suggestion and recomputes which source checks it fixes. Unsupported standalone model diagnoses are not published. With no supported improvement, an empty review is valid.

The suggestion panel derives its comparison from the linked proposal ops and current layout, not the saved review body's prose. It shows Current/Proposed values for changed profile settings, layers, combos, macros, tap dances, conditional layers and firmware settings. Changed bindings show both the key legend and its effect; a recognized native hold-layer binding includes its tap action and named hold target. Unknown native source stays verbatim and unverified. If a changed effect cannot be compared completely, the panel says so and disables preview and Apply; missing or invalid proposals also withhold their stored body and source-check claim. Runtime and typing outcomes remain separate evidence. [Review-clarity evidence](../research/ui-audit/review-clarity/rung-1/README.md) records the browser states and its limits.

- A suggestion is a real change set saved by `propose_changes` outside any conversation, validated against the head (D-014). It shows in the config's open proposals (D-336). A suggestion whose `proposalId` the run didn't save is dropped. Nothing is ever applied.
- The budget is 10 requests and 14 tool calls. A model past its tool calls is told to submit. The run takes the review first (`claimAi`), so the server and `keyloom review --run` never both pay for one.
- A run that stops at its limit after saving a fix is `done`, with that fix attached and a reason saying so; with nothing usable saved it is `failed`.
- A run that finds the layout has moved on fails with that reason and withdraws its proposals; the new revision gets its own review.
- No provider is `unavailable`, not a failure. So is a provider that refuses the account (a rejected key, no credits, no access), with the provider's words, the model and the error kind (`ai.code`) recorded. The page offers the model setup for both, and for a refused account also Try again, and Add credits when the code is `no_credits` (D-518). A refused, cut-off or erroring run is otherwise `failed` with the provider's own words. A later `POST …/review/run` retries either; `force: true` runs a finished one again.

## Triggers

The review engine (`src/app/review-engine.ts`) is level-triggered, like the sync engine. Every second it checks for missing or outdated reviews and eligible triggers:

- **connect/reconnect:** every genuine connection, even at the same config head, and changes to observed firmware identity or attached halves. An active connected config with an outdated review also refreshes automatically, including after a review-contract upgrade. Stable polling reuses a current review;
- **apply** and **import:** a head made since the server started, once the quiet time (3 s, as the sync engine's) has passed with no further change, so a burst of Applies is one review of the last of them.

A config whose keyboard stays away is not automatically reanalyzed just because its saved constraints changed. Its old recommendations are withdrawn; use `POST …/review/run`, `keyloom review --run`, or reconnect the keyboard. Each genuine reconnect can call the chosen model provider under its normal billing or subscription terms.

Disconnect or observed device change immediately withdraws the old recommendations and revokes the active writer's lease. A superseded run cannot save or publish proposals over its replacement. Saved config, board, constraints and activity-profile changes also invalidate freshness. Apply independently checks the automatic proposal's snapshot and completed run; an old proposal ID cannot bypass the panel's disabled button.

A genuine reconnect requests a new model review even when the saved config is identical. The first observation after upgrade establishes a persisted device baseline; an outdated review refreshes if its keyboard is connected, without requiring a disconnect or button press. Later restarts compare that identity: unchanged devices reuse fresh reviews, while changed firmware markers or halves request reanalysis even when the change happened while keyloom was closed. Stable polling makes no new request. A changed kanata loaded-revision marker also requests a fresh review, including after keyloom's own reload. If the Apply review started before that reload, it is revoked and replaced; this can make a second provider request. This deliberately favors reanalysis of observed device changes over reusing the saved-head review.

Migration 0016 withdraws legacy model recommendations, including unpublished standalone agent proposals, and marks their review contract outdated without calling a provider or changing configs. Legacy attribution cannot distinguish other standalone agent proposals, so those are conservatively withdrawn too; chat and editor proposals remain. The running review engine refreshes the active config automatically when its keyboard is connected and the quiet time has passed. For an absent keyboard, you can still choose **Run a fresh review** or use `keyloom review my-layout --run`. The sync identity is not a full firmware/keymap readback: changes the device does not expose cannot be verified by this review.

## Test suggestions against your activities

```sh
keyloom review my-layout --run --activities prose,shortcuts
keyloom review my-layout --json
keyloom review my-layout --run --activities none
```

Choose activities before dropping a layout on the import screen, while copying a config to a new board, or under **Activity tests** in its review. The CLI also accepts `import --activities prose,shortcuts` and `keyboard put … --activities prose,shortcuts`; omitting the flag or passing `none` starts the new config without tests. Supported IDs are `prose`, `typescript`, `python`, `json`, `shell` and `shortcuts`; selection is explicit and starts empty. Choosing activities permits the selected tests to run on later automatic reviews of this config. Disable them with **Turn off tests** or `review my-layout --run --activities none`. You cannot change the profile in the middle of an active review.

Tests need Docker and can download pinned firmware sources and images. They run before the model, so baseline results still arrive when no provider is configured. Suggestions still need a provider. Neither path applies a change or accesses the keyboard. Windows and Kanata retain the review's ordinary checks while workload replay reports unavailable.

A new-board copy starts as an empty config with its mapping waiting for Apply. Automatic activity review waits for that mapping to be applied instead of reviewing the temporary blank. An explicitly requested manual review can still test the current head before Apply.

The model sees aggregated costs and physical-key use, never sample text or traces. It can propose at most two visible changes for independent testing. The app reuses one in-memory baseline, validates each actual saved patch and refuses pin changes before candidate replay. Results are stored under the review's optional `workload` field:

- `activities`, `status`, `reason` and `identity` describe the selected tests and their snapshot/evaluator inputs.
- `baseline` contains each task's status, requested output count, verified physical keydowns, peak simultaneous keys, layer/modifier entries and bounded physical-key-use counts. Unknown costs are null, not zero.
- `comparisons` ties a proposal ID and patch hash to its candidate task results, deltas and verdict. `verified-improvement` needs complete verified evidence for every selected task, an improvement in keydowns or peak simultaneous keys, and no worsening in either. Other outcomes are `equivalent`, `regression`, `tradeoff`, `inconclusive` and `not-tested`.

Open **Baseline results** or a suggestion's **Test results · current → suggested** to see the numbers and coverage gaps. A missing route only means the bounded planner did not find one in its supported subset. An unverified baseline blocks an improvement claim even when the candidate gains a verified route. The eight-minute review deadline can leave tests incomplete; reduce the selected activities and rerun rather than treating incomplete evidence as success.

These short US-ANSI transcription and HID samples do not measure editor behavior, typing speed or comfort. A measured suggestion is still a preview. Apply revalidates against the current head; an old review's evidence never approves a later change.

### Check affected behavior separately

Selected activity tests also enable bounded affected-behavior checks on the actual saved candidate. The app asserts modeled modifier hold-taps' tap, sustained chord, rolling tap and release behavior through the production firmware emulator. A supported base-layer hold retarget gets a distinct target-layer witness followed by a base-layer release witness. Assertions come from the declared actions, not model claims or emulator-rendered text.

Open **Affected behavior** on the suggestion, or read `review.behavior` in CLI/API JSON. Each case is `verified`, `failed` or `unsupported`; the overall result can also be `not-tested` or `partial`. A failed affected-behavior check withdraws the proposal. Missing context, unsupported warnings, non-HID custom taps and case limits remain explicit gaps. With no activities selected, no new firmware replay starts and the result is `not-tested`.

Passing these cases does not establish all timing interactions, lighting effects, physical keyboard behavior or human comfort. Workload improvement, source preservation and affected-behavior coverage are separate results.

## Fixed, hidden and replaced

- A review of a revision lists, in `fixed`, the previous review's problems and hints that the new revision no longer produces, each with `fixedSince: <previous review id>`. A finding still about some of its keys has changed, not gone. A finding BK had hidden is not ticked off. The agent's findings count only when the agent finished in both reviews.
- Hiding is `review_dismissals`, keyed by config and item id. It follows the finding to later revisions and is lifted by restore.
- A new review rejects the change sets the previous review's suggestions left open, so the open-proposals list does not fill up with proposals for revisions that are gone.

## Fixing what it found

### Keep quick rolls as letters

Open **Board review** and choose **Preview fix** on the home-row hint. The example shows how two quick taps with the same hand would type both letters. Use **Replay** to see the keys move again. With reduced motion you see the result immediately. If the key pair could mean something else, such as a combo, keyloom skips that example.

Check the highlighted keys and the hold time for one-handed shortcuts. On ZMK and Kanata, the fix gives those letters their own timing profile and keeps the existing tap and hold times. On QMK, chordal hold affects every tap-hold, including keys you hold to reach another layer. Expand **Key names and positions** under each layer to check the full list.

Choose **Save for 7 keys** on the [sample Corne](../research/ui-audit/roll-repair/corne-l390-preview.webp). The number changes with the layout. **Undo** reverses the whole change. Saving follows your usual sync settings. **Saved here** means the change is in the config. Check the keyboard status to see whether it reached your device.

The preview and save work without a chat provider. They use the visible hint on the saved revision, including a local check when a full review is missing or old. A hidden hint, an unfinished review or a custom rule keyloom cannot safely change gets no local fix. If the save reply goes missing, the page can still pick up the new revision. If it cannot confirm what happened, choose **Check saved layout** before trying again.

For an API client, check the operations with `POST /api/layouts/:ref/check`. To save the preview, send a single `rollPreview` object containing `rollFindingId`, `baseRevisionId`, `ops` and `summary` to `POST /api/layouts/:ref/apply`. Use `keyloom live apply <layout> --schema` for the full request shape. The wrapper ensures older servers refuse the request. Keep it intact when retrying.

In the save transaction keyloom checks the revision and regenerates the operations from the visible hint. A mismatch returns HTTP 409 (`stale_base`). Open a fresh preview before saving again.

### Ask for a different repair

Choose **Plan a repair** on one current problem or hint to open an editable request in Chat. Opening it starts no run and makes no config change. Review the finding and its named key/layer scope, then explicitly choose **Send request**; keyloom starts a separate conversation when chat is idle. This request asks the agent to focus on that finding but does not enforce tool scope. Review the normal proposal on the board, preview it, and explicitly Apply it (D-479).

- The action is offered on visible problems and hints. Hidden findings remain the person's choice; suggestions are already proposals. Stale, refreshing, hidden or missing findings cannot be used to send the request. A stale request remains visible with an explanation until it is canceled or replaced by a current finding.
- The request is separate from the ordinary composer, so opening it leaves typed text, an open question and active work alone. Its single **Send request** action starts a new conversation only while chat is idle and the ordinary composer and board drafts are empty. An explicit provider refusal keeps the editable repair request; an uncertain accepted request stays marked sent and is not replayed. The request draft and edits survive Home navigation only for the same config; they are not saved to disk or carried to other configs. Cancel explicitly discards that request context.
- [`keyloom review rolls`](10-cli.md#stop-a-quick-pair-of-letters-from-turning-into-a-shortcut) previews a local fix. `keyloom review fix [layout] --finding <id>` asks for a proposal for one visible problem or hint. Add `--draft` to read the request before sending it. Omitting `--finding` keeps the original broad request.
- `get_review` returns the non-hidden items with their plain words (the markers written as key and layer names, as `reviewWords` writes them), the keys by position, and a suggestion's `proposalId` and validated `ops` while its change set is still `proposed`; one that was applied, superseded or rejected is named with that status and no ops. Hidden findings are counted and left out, because hiding is BK's decision (D-340).
- A scoped GUI request names one finding; the agent prompt says not to expand it into a fix-all task. This wording does not technically confine tools. The legacy no-flag CLI request still asks for one change covering visible findings, because applying a proposal moves the head under the next. Where two findings cannot both be fixed, the agent asks one question that refines the proposal (D-452).
- A review of an earlier revision is a pointer: the tool says `current: false` with both revision ids, and the agent uses the findings while the validator decides against the current head (D-458). Nothing is applied without BK.
- The run's proposal, questions and Apply are the chat's ordinary cards; the panel has no proposal of its own, and it closes when the chat opens.

## API, events and CLI

- `GET /api/layouts/:ref/review` returns `layoutId`, `headRevisionId` and the latest `review`, or `null` in that field if there is none. A review is stale when revisions differ or `review.freshness.current` is false. The response can include `workloadActivities` and a `local` check with its own `revisionId`, `summary` and `items`. Local checks cover the saved revision and contain no proposals. Stale recommendations and their measurements stay hidden.
- `keyloom review rolls [layout] [--finding <id>] [--json]` previews eligible fixes. Use [the printed save command](10-cli.md#stop-a-quick-pair-of-letters-from-turning-into-a-shortcut) to apply one.
- `POST /api/layouts/:ref/review/run` (202) stores the head's checks and answers with them; measurement and the agent's part continue. Body `{ force?: boolean, activities?: ("prose"|"typescript"|"python"|"json"|"shell"|"shortcuts")[] }`. Supplying activities remembers the profile and reruns the same revision; `[]` disables tests. Unknown/duplicate IDs fail schema validation before writes. The response's optional `workloadActivities` names the current profile, while `review.workload.activities` names the profile that produced that evidence.
- `POST /api/layouts/:ref/review/stop` `{}` stops the run going on the config, activity tests included, and answers once it has stopped, or after 5 s while it is still ending (D-524). The review ends `failed`, saying the person stopped it. With nothing running it answers with the review as it is.
- `POST /api/layouts/:ref/review/items/:id/dismiss` and `…/restore` (`:id` URL-encoded). 404 for an id the latest review doesn't have.
- `GET /api/events` carries `event: review` frames (`{ type: "review", layoutId, revisionId, reviewId, aiStatus }`) when a review is made and each time its agent part moves. The frame holds no review; the page reads it again.
- `keyloom review [layout] [--run] [--force] [--activities <ids|none>] [--json]` prints the review in plain words, or the JSON with `schema_version`. `--run` makes the head's review now and waits for the agent; `--activities` requires `--run`.
- `keyloom review fix [layout] --finding <id> [--draft] [--json]` requests or prints a scoped finding-repair message; `--draft` requires `--finding`. Unknown, hidden, stale or non-fixable findings fail before an agent run. `keyloom review fix [layout]` without the flag keeps its legacy global behavior.

## The screens

Built in `src/web/review/`: `useReview` reads `GET …/review` on open, on every new head and on each `event: review` frame for the config; `ReviewMarker` sits in the caption; `ReviewPanel` is the side column (a sheet on a phone). The caps and the strip are marked from `keys` and `layers` of the items that show. D-340 has the states.

Long source-derived settings wrap inside the panel instead of increasing its minimum width beyond the sidebar. The full-App browser regression checks text/control bounds and internal scrolling at desktop, short-window and phone sizes; [overflow evidence](../research/ui-audit/review-overflow/README.md) records the source repair and its verification boundary.

While loading or rerunning, the panel and marker say **Looking over…**. Previous findings, suggestions, counts and Show/Hide/Fix/Apply controls are withheld until the current run finishes; Close remains available. Stale findings outside a run are read-only. Board marks are withheld for stale or unfinished reviews too. A review event locks the old results before its GET returns, and older responses cannot overwrite a newer snapshot or another config. Other configs' events cannot unlock a failed refresh. If loading fails, the panel and openable marker say **Review unavailable** without a running spinner; **Try loading again** repeats only the read, not the model call. Hiding or restoring a finding keeps the results and unsaved activity choices mounted while the request completes.

## What the screens need

If an automatic review starts while a home-row preview is open, remember the finding ID and revision. Hide the result and controls during the review. On completion, reopen only a matching visible fix on the same revision and check it again before enabling Save. Closing review during the wait cancels that return.

The marker by the config name, the cap and tab marks, the panel, the "looking over your change" state and the tick are the designer's half. They read `GET …/review`, listen for `event: review`, and mark keys from `keys` and tabs from `layers`. The web events parser takes an `onReview` callback and ignores review frames when it has none.
