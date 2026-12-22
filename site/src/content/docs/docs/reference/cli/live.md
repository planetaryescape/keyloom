---
title: "keyloom live"
description: "control the desktop app or keyloom serve in this data directory (JSON or event stream)"
editUrl: false
sidebar:
  label: "live"
---

Control the desktop app or keyloom serve in this data directory (JSON or event stream).

```sh
keyloom live [options] <command>
```

Commands that take `--schema` print the JSON fields they accept. `--input <file>` reads that JSON from a file, or from standard input with `-`. For `import`, `--input` is the layout file itself.

## Every live command

| `keyloom live …` | What it calls | Options |
|---|---|---|
| `actions` | list live server commands and their arguments as JSON |  |
| `board-dev <dir>` | read the board development view from disk |  |
| `windows` | GET /api/windows |  |
| `window <window>` | POST /api/windows/:window | `--schema`<br>`--input <file>` |
| `boards` | GET /api/boards |  |
| `layouts` | GET /api/layouts |  |
| `layout <layout>` | GET /api/layouts/:layout |  |
| `opened <layout>` | POST /api/layouts/:layout/opened |  |
| `revisions <layout>` | GET /api/layouts/:layout/revisions |  |
| `export <layout>` | GET /api/layouts/:layout/export | `--rev <value>` |
| `import` | POST /api/import | `--board <value>`<br>`--filename <value>`<br>`--name <value>`<br>`--activities <value>`<br>`--input <file>` |
| `check <layout>` | POST /api/layouts/:layout/check | `--schema`<br>`--input <file>` |
| `parse-binding <layout>` | POST /api/layouts/:layout/parse-binding | `--schema`<br>`--input <file>` |
| `apply <layout>` | POST /api/layouts/:layout/apply | `--schema`<br>`--input <file>` |
| `apply-proposal <proposal>` | POST /api/change-sets/:proposal/apply |  |
| `undo <layout>` | POST /api/layouts/:layout/undo | `--schema`<br>`--input <file>` |
| `upgrade <layout>` | POST /api/layouts/:layout/upgrade |  |
| `fitting-revision <layout>` | GET /api/layouts/:layout/fitting-revision |  |
| `build <layout>` | POST /api/layouts/:layout/builds | `--schema`<br>`--input <file>` |
| `build-status <build>` | GET /api/builds/:build |  |
| `build-cancel <build>` | POST /api/builds/:build/cancel |  |
| `artifact <build>` | GET /api/builds/:build/artifact | `--out <file>` |
| `reveal <build>` | POST /api/builds/:build/reveal |  |
| `flash <build>` | POST /api/builds/:build/flashes |  |
| `flash-status <flash>` | GET /api/flashes/:flash |  |
| `flash-cancel <flash>` | POST /api/flashes/:flash/cancel |  |
| `flash-check <flash>` | POST /api/flashes/:flash/check |  |
| `configs` | GET /api/configs | `--board <value>`<br>`--archived <value>` |
| `config-new` | POST /api/configs | `--schema`<br>`--input <file>` |
| `config-rename <config>` | POST /api/configs/:config/rename | `--schema`<br>`--input <file>` |
| `config-archive <config>` | POST /api/configs/:config/archive |  |
| `config-restore <config>` | POST /api/configs/:config/restore |  |
| `config-delete <config>` | POST /api/configs/:config/delete | `--schema`<br>`--input <file>` |
| `config-use <config>` | POST /api/configs/:config/use |  |
| `versions <config>` | GET /api/configs/:config/versions |  |
| `version-name <config>` | POST /api/configs/:config/versions/name | `--schema`<br>`--input <file>` |
| `version-restore <config>` | POST /api/configs/:config/versions/restore | `--schema`<br>`--input <file>` |
| `compare <config>` | GET /api/configs/:config/compare | `--to <value>` |
| `proposals <config>` | GET /api/configs/:config/proposals |  |
| `keyboards` | GET /api/keyboards/collection |  |
| `keyboard-remove` | POST /api/keyboards/remove | `--schema`<br>`--input <file>` |
| `keyboard-restore` | POST /api/keyboards/restore | `--schema`<br>`--input <file>` |
| `keyboard-contribute` | POST /api/keyboards/contribute | `--schema`<br>`--input <file>`<br>`--out <file>` |
| `keyboard-detect` | GET /api/keyboards/detect | `--search <value>` |
| `keyboard-preview` | POST /api/keyboards/preview | `--schema`<br>`--input <file>` |
| `keyboard-add` | POST /api/keyboards/add | `--schema`<br>`--input <file>` |
| `put-preview` | POST /api/keyboards/put/preview | `--schema`<br>`--input <file>` |
| `put` | POST /api/keyboards/put | `--schema`<br>`--input <file>` |
| `review <layout>` | GET /api/layouts/:layout/review |  |
| `review-run <layout>` | POST /api/layouts/:layout/review/run | `--schema`<br>`--input <file>` |
| `review-stop <layout>` | POST /api/layouts/:layout/review/stop |  |
| `review-dismiss <layout> <item>` | POST /api/layouts/:layout/review/items/:item/dismiss |  |
| `review-restore <layout> <item>` | POST /api/layouts/:layout/review/items/:item/restore |  |
| `passages <layout>` | GET /api/lab/:layout/passages |  |
| `sessions <layout>` | GET /api/lab/:layout/sessions |  |
| `record-start <layout>` | POST /api/lab/:layout/recording | `--schema`<br>`--input <file>` |
| `record-stop` | POST /api/lab/recording/stop | `--schema`<br>`--input <file>` |
| `record-cancel` | POST /api/lab/recording/cancel |  |
| `session <session>` | GET /api/lab/sessions/:session |  |
| `analyse <session>` | POST /api/lab/sessions/:session/analyse |  |
| `session-delete <session>` | POST /api/lab/sessions/:session/delete |  |
| `sync` | GET /api/sync |  |
| `sync-now` | POST /api/sync | `--schema`<br>`--input <file>` |
| `sync-auto` | POST /api/sync/auto | `--schema`<br>`--input <file>` |
| `sync-pause` | POST /api/sync/pause | `--schema`<br>`--input <file>` |
| `disable-remapping` | POST /api/sync/disable-remapping | `--schema`<br>`--input <file>` |
| `replace-foreign` | POST /api/sync/replace-foreign | `--schema`<br>`--input <file>` |
| `confirm-exit-chord` | POST /api/sync/confirm-exit-chord | `--schema`<br>`--input <file>` |
| `events` | GET /api/events |  |
| `decisions <layout>` | GET /api/layouts/:layout/decisions |  |
| `questions <layout>` | GET /api/layouts/:layout/outcome-questions |  |
| `decision-update <decision>` | PATCH /api/decisions/:decision | `--schema`<br>`--input <file>` |
| `decision-retire <decision>` | DELETE /api/decisions/:decision |  |
| `outcome <decision>` | POST /api/decisions/:decision/outcome | `--schema`<br>`--input <file>` |
| `priority-retire <priority>` | DELETE /api/priorities/:priority |  |
| `conversations <layout>` | GET /api/layouts/:layout/conversations |  |
| `conversation <conversation>` | GET /api/conversations/:conversation |  |
| `chat <layout>` | POST /api/layouts/:layout/chat | `--schema`<br>`--input <file>` |
| `provider` | GET /api/chat/provider |  |
| `provider-select` | POST /api/chat/provider | `--schema`<br>`--input <file>` |
| `provider-key` | POST /api/chat/provider/key | `--schema`<br>`--input <file>` |
| `provider-forget <provider>` | DELETE /api/chat/provider/key/:provider |  |
| `codex-login` | POST /api/chat/provider/codex-login |  |
| `codex-cancel` | DELETE /api/chat/provider/codex-login |  |
| `agent-start` | POST /api/agent/v1/runs | `--schema`<br>`--input <file>` |
| `agent-latest <conversation>` | GET /api/agent/v1/conversations/:conversation/run |  |
| `agent-show <run>` | GET /api/agent/v1/runs/:run |  |
| `agent-events <run>` | GET /api/agent/v1/runs/:run/events | `--after <value>` |
| `agent-answer <run>` | POST /api/agent/v1/runs/:run/answer | `--schema`<br>`--input <file>` |
| `agent-view-ack <run>` | POST /api/agent/v1/runs/:run/view-ack | `--schema`<br>`--input <file>` |
| `agent-cancel <run>` | POST /api/agent/v1/runs/:run/cancel |  |
| `request-cancel <request>` | POST /api/agent/v1/requests/:request/cancel |  |
| `docker` | GET /api/system/docker |  |
| `docker-start` | POST /api/system/docker/start |  |
| `docker-restart` | POST /api/system/docker/restart | `--schema`<br>`--input <file>` |
| `docker-log` | GET /api/system/docker/restart |  |
| `fix-colima-files` | POST /api/system/docker/fix-colima-files |  |
| `prune-build-cache` | POST /api/system/docker/prune-build-cache |  |
| `install` | POST /api/system/install | `--schema`<br>`--input <file>` |
| `install-status` | GET /api/system/install | `--tool <value>` |
| `install-cancel` | DELETE /api/system/install | `--tool <value>` |
| `karabiner` | GET /api/system/karabiner-config |  |
| `remapper` | GET /api/system/remapper | `--board <value>` |
| `kanata-install` | POST /api/system/remapper/install-kanata | `--schema`<br>`--input <file>` |
| `kanata-cancel` | POST /api/system/remapper/install-kanata/cancel |  |
| `kanata-start` | POST /api/system/remapper/start | `--schema`<br>`--input <file>` |
| `kanata-restart` | POST /api/system/remapper/restart | `--schema`<br>`--input <file>` |
| `kanata-log` | POST /api/system/remapper/log |  |
| `open-settings` | POST /api/system/open-settings | `--schema`<br>`--input <file>` |
| `log` | GET /api/log |  |
| `log-show` | POST /api/log/show |  |
| `restart-info` | GET /api/restart |  |
| `restart` | POST /api/restart |  |
