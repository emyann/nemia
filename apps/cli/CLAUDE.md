# apps/cli — `nemia` (`wf`, its alias), a client of the api

`nemia` and `wf` as a person types them. Every store verb is a moved command: its words are `objects`' (`COMMAND_WORDS`, the names
`MOVED_COMMANDS`), and it is parsed, helped, run and printed here through the api under every context. Its reads (`READ_VERBS` in
`src/verbs.ts`: `doctor` and `daemon`) and its own verbs (`CLIENT_VERBS`: `get`, `apply`, `delete`, `label`, `copy`, `explain`, over every kind the api serves,
`propose` and `proposals`, `decide`, `channel` and `server`) ask the api serving the store over HTTP. A verb about this machine (`MACHINE_VERBS`) and a help
of one run on the orchestrator's own CLI, spawned with the same words (`src/local.ts`), whatever the context. Nothing is forwarded: a
word typed under a remote context that the client does not answer and this machine does not own is refused, exit 2, naming `nemia
--help` and `NEMIA_CONTEXT=local`. `--local` is refused, exit 2 (`routeOf`'s `refused`), naming the command typed without it: `local` is
this machine's daemon, reached through its api. It sits beside the board, above the api: the order is
`web, cli → api → orchestrator → runtime` (`docs/architecture.md`, *The layers*). Which way a command goes is `routeOf`
(`src/route.ts`), a pure decision proved by its contract, each verb list spelled once (`src/verbs.ts`, `objects`) and read by the code and the contract (`npm run contracts` proves it, `apps/cli/src` being one of the roots `tools/contracts/legs.ts` names).

- **It imports the objects by their entry, and no other package of ours.** Its source and its bins import no
  `agent-orchestrator`, no `agent-runtime`, no harness SDK and no path into `packages/`; `objects` by its entry alone, never
  `objects/...`; nothing of the api, not even a type, so an answer's shape is the objects' and the client holds no copy of it. A value the client needs is asked of the api over HTTP. Held by
  `apps/cli/test/structure.test.ts` and the cli's block of `.oxlintrc.json` (proven by
  `packages/agent-orchestrator/test/imports.boundary.test.ts`). A bin imports `../src/` and nothing else.
- **Every read is asked through `src/objects.ts`**, `objects`' one typed client of its `Api` (`apiClient`) over the daemon's lease
  url, decoded by the Schemas the api encodes with: `nemia record`'s record, `nemia step`'s tries, `nemia decide`'s
  RunDecision, the pause `nemia watch` says, and the runs and cards lists `nemia get runs` and `nemia get cards` ask for their `Table`. **One ask**:
  `served` (`src/daemon.ts`) takes the lease's url where something listens there, else starts the daemon once and waits until `GET
  /api/health` answers, bounded; the read then asks once (`asked`). No read retries after a refused connection. A list read whole
  (`everyPage`) asks a page past the answer bound (the cause `AnswerTooLong`) again at half, by `objects`' `pageJudged`, which the api's
  watch reads its list by too; any other refusal is said at once.
- **`nemia server upgrade [<tag> | --back]` upgrades the server a context names** (`src/server/upgrade.ts`), as the board's Settings and
  the MCP port's `upgrade` tool do: it reads `GET /api/server?include=version,upgrades`, chooses the release (`upgradeTarget`, proved by
  `contracts/server-upgrade.contract.ts`), posts `POST /api/upgrades`, and follows `GET /api/upgrades/:id/output` through the daemon's
  restart: a stream that closes without `ended` is the daemon going down, waited for (`BACK_WITHIN_MS`) and opened again, its resent
  output printed once. It asks through `askedAcross` (`src/objects.ts`), `asked` with the release check left out, since it is the verb
  that repairs a client/daemon mismatch and talks to a newer daemon on purpose after the restart; the decode still guards it. A test
  shortens the bound through its seams, never waiting out the shipped one. `server` is the daemon a context names; `service` is this
  machine's login unit, a machine verb: the usage keeps the two apart.
- **A list is printed as the server prints it** (`src/reads/table.ts`, fc2e, and `objects`' `tableLines`, the one printer of a
  `Table`, which the api's MCP port prints with too): `nemia get runs` and `nemia get cards` ask with `Accept:
  TABLE_ACCEPT` and print the `Table`'s columns of priority 0 (every one with `-o wide`, `Labels` with `--show-labels`, a column per
  `-L <key>` off each row's object), kubectl's way. The client keeps no printer of a list but the lines `nemia get runs` says around
  the runs' Table, from server reads that serve no Table: the pause first, how old where the branches stand is (`Daemon.branchesLine`), a
  line per schedule and the daemon's last (`src/reads/standing.ts`). `nemia get runs <run>`, which no server table prints yet, reads the Run
  `GET /api/runs/:name` answers under every context and prints it a step a line (`src/reads/run-lines.ts`).
- **Which daemon, in `src/context.ts`**: kubectl's contexts, the client's own config (`${XDG_CONFIG_HOME:-~/.config}/nemia/config.yaml`,
  0600) written by `nemia config`, and `NEMIA_CONTEXT` for one command, judged by `contextOf` (`contracts/context.contract.ts`). Under a
  remote context every command asks its server with its token and nothing reads this machine's store or starts a daemon; a word the
  client does not answer and that is no verb of this machine is refused (`routeOf`'s `refused`, `stranded` in `src/main.ts`). A machine
  verb (`MACHINE_VERBS`: `service`, `upgrade`, `up`, `tick`, `version`, `claude-token`, and `template`, `frontmatter`,
  `admit`, which touch this machine's files and no store) runs here whatever the context. `template export --factory`, the one of them
  that holds a store's part, reads the factory, its rules and its instruction through the api of the context in use and hands them to
  the spawned export on stdin, `--factory-parts -` (`src/template-export.ts`).
  `nemia upgrade` upgrades this machine's install under a remote context too, then names `nemia server upgrade` on stderr
  (`serverHint`): the server a context names is upgraded by that verb of the client's own, through its api.
  The api asks a token of every caller, its own machine's included. Under `local` the client presents the token kept for it (`nemia
  config set-context local --token-file <file>`, `local-token` in the file, `chosenToken`), else the person's credential the daemon
  keeps in the store (`<WF_ROOT>/credential`, 0600, a person-held token named `local` that `up` re-mints where it is no kept token:
  `credentialKept` in the orchestrator), read by `storeCredential` (`src/where.ts`), so the person's `nemia` on the store's machine types
  nothing; none where neither is. A test's api started `--no-tick` runs no `up`: `servedStore` (`test/served.ts`) puts the credential
  in place first, and a test that means a client with none removes the file.
  `ambient()` drops `NEMIA_CONTEXT` and `XDG_CONFIG_HOME`, so no test asks the daemon a person's config names.
- **A command whose words the client holds is run under `src/commands/`** (`commanded.ts`, a runner per verb under its group's folder,
  `<group>/runners.ts`): parsed by `objects`' `parseArgv` against
  its `COMMAND_WORDS` spec, its help printed from those words, a `CommandRefused` a `Refused`, exit 2. The person's files are read here
  (`files.ts`: a folder's regular files directly in it, a link refused by name, a subfolder not read), read into the kind's spec by the
  api (`workflows.read`, `agents.read`, `skills.read`, which write nothing: the client never parses a definition's frontmatter), and
  written through `create` or `replace` in `default`, the board's one write path; on `factory`, proposed to `--factory` through the call
  `nemia propose` makes (`proposalMade`), since a factory's own definitions change by a proposal. Each links the endpoint its runner
  calls (`served`), which the api's MCP port makes a tool of; the orchestrator's `commandBreaks` refuses one that links none, a stream
  (`STREAM_COMMANDS`: `watch`) aside.
- **A refusal of the api is said as its Status** (`src/refused.ts`): stderr holds `message (Reason)`, a line `<CauseCode> <field>` for each cause, then each way out under its name with its commands, the refused one made again as it was typed (`refusedAsTyped`), and `-o json|yaml` prints the Status itself there (`get` parses `-o`, `refusedAs`), never on stdout, which holds objects alone; exit codes are the same (1 for a `Conflict`, else 2).
- **A client and a daemon of two releases are refused** (`src/release.ts`, `releaseMet`, proved by `contracts/release.contract.ts`): the
  client's release is its install's `release.json` `tag`, the daemon's `GET /api/health`'s `release`, either null for a checkout;
  `served` refuses one that `differs`, exit 2, naming `nemia version`. One `unsaid` is let through, and the decode guards it: an answer
  that does not decode by its `Api` Schema is refused in `answerOf`, exit 2, naming the verb, both releases as known (`servedWith` hands
  the daemon's on) and `nemia version` (`undecoded`, `src/objects.ts`), never a JavaScript error.
- **No file of `src` imports a value of `contracts/`**: a contract loads the verifier, which an archive does not carry. The verb lists
  live in `src/verbs.ts` and `objects`, and the contract and `src/route.ts` import them (`tools/guards/test/no-contract-values.test.ts`).
- **One store fact, in `src/where.ts`**: the store's root (`WF_ROOT`, else `~/.agent-workflows`) and the `url` its lease holds
  (`daemon.json`), read only under this machine's context. No other file of `src` spells a store path or reads a file of the store: what it shows comes from the api.
- **One process, in `src/local.ts`**: the orchestrator's CLI entries, `agent-orchestrator/bin` and `/bin/wf`, resolved and spawned with
  this process's stdio and environment, never imported (`binBreaches` in `packages/agent-orchestrator/test/contract.test.ts`); no
  other file imports `node:child_process` but `src/browser.ts`, which runs this machine's browser opener for `nemia open` (`openerOf`,
  proved by `contracts/opener.contract.ts`), and `src/home/session.ts`, which starts the person's own Claude Code session in a
  factory's home for `nemia factory home` (`ownSessionOf`, proved by `contracts/own-session.contract.ts`), given the servers the factory records but those that need a Secret
  (`ownServersOf`, proved by `contracts/own-servers.contract.ts`), the home rendered into the
  client's own cache folder (`${XDG_CACHE_HOME:-~/.cache}/nemia/homes/`, `src/home/copy.ts`), beside its config and never in the store. A daemon started on demand (`src/daemon.ts`) starts through it, spawning the old path's
  `daemon --json`, which that CLI keeps for it; `nemia daemon` typed is a read of the client's (`src/reads/daemon.ts`, `GET
  /api/daemon`). `agent-orchestrator` is in `dependencies` for that resolve alone.
- **`inbox add`, `propose`, `apply` and `edit` ask their write's answer without its text** (`MINIMAL` in `src/objects.ts`, `Prefer:
  return=minimal`): the api answers the object as a list serves it, which holds all they print (a card's name, `status.labelsMissing`
  and `status.files`, a proposal's name and phase).
- **The printers are the client's alone**: each moved command prints from the api's decoded answer, its printer typed by the api's
  Schema; no line is printed by the orchestrator for a store verb, and no test compares the two paths' lines.
  A read that prints the api's answer as it is (`objects`' `answerSpec`: `server version`, `server upgrades`,
  `factory commands`, `factory server sign-in`, `workflows keys`, `views catalog`,
  `library <kind> <name>`)
  prints it as YAML, or JSON with `--json`, through `src/commands/answer.ts`, its one printer. `views preview` prints a view filled so
  too, and a view refused as a line a refusal, exit 1.
- **The feed's stream is followed under `src/watch/` alone**: no other file names `/api/feed/stream` or an `EventSource`. `nemia watch`
  prints its lines; a list's watch is followed by `src/watch/list.ts` (`followList`), which `nemia get -w` prints through `src/objects/get-watch.ts` (its table from the rows the watch sends, no list asked again; which row a change prints is `rowPrintedOf`, proved by `contracts/watched-row.contract.ts`), and the channel reads its frames with the same `framesOf`, an ERROR ending either follow with its Status; `nemia channel` (`src/watch/channel.ts`, a verb of `CLIENT_VERBS`) pushes them into a Claude Code session as its
  notifications, a stdio MCP server Claude Code spawns. Its notifications are `objects`' Events, read off the Event list's watch
  (`?watch=true&resourceVersion=`), each by `channelNotice` (proved by `contracts/channel-notice.contract.ts`), and its Claude Code words
  (`claude/channel`, the notification's method, the instructions) stay in that file: no other file of the repository's layers says them
  (`packages/agent-orchestrator/test/words.test.ts`). Its stdout is the MCP connection: it prints nothing there but its help. What it
  says of losing the api and reaching it again is `src/watch/channel-liveness.ts`, pure, each time handed in: only what it observed (a
  stretch its own process did not run, no answer since a time, the `DaemonStarted` lines and those that wait on a person among what
  was written meanwhile), never a cause it cannot see.
- **`nemia decide` is a verb of the client's own** (`src/objects/decide.ts`, the untangle intent's Q14): it prints the screen of the
  api's one decide read model, the fixes of what stops the run and its commands one numbered list, and, at a terminal, runs the pick's acts
  in order as this client runs each, what they leave open asked first (`actBlanks`, `actWith`) and a yes where one is confirmed, never a
  line read back into words; a `git` line it prints and never runs. The client judges nothing: `nemia apply -f`
  (`src/objects/apply.ts`, resource-objects' decision 5), which writes each object a file holds as its kind
  takes it, by the rule the MCP port shares (`objects`' `applyPlanOf`, `packages/objects/src/apply.ts`, proved by its contract) and
  sent through the typed client (`src/objects/writes.ts`), and `nemia propose` (`src/objects/propose.ts`) and `nemia proposals approve|decline`
  (`src/commands/rest/proposals.ts`, their words `objects`' own), which ask the api to make and judge a proposal; the api judges who may. A command's name is the longest of
  `MOVED_COMMANDS` its words open with, else its first word (`nameOf`, after `objects`' `renamedIn`): `inbox add` over `inbox`, and a
  word a command does not take refused by its words (`apps/cli/test/route.test.ts`).
- **The client's own verbs read, delete, label and copy each kind through `KIND_CALLS`** (`src/objects/kinds.ts`), a table total
  over `objects`' `KINDS`, and write one by `objects`' `APPLY_RULES`: a kind added to the package fails the typecheck here until it is mapped. Their words, spec and `--help` are `objects`' (`GET_WORDS` and its
  neighbours, `manual`), read by `typedOf` (`src/objects/typed.ts`) through `parseArgv`: an option is added to the spec, never read by hand. A word names a resource by discovery (`GET /api`,
  `resourceNamed`), and `explain` reads the fields by `objects`' `fieldRowsOf`, off the document the api serves, computed here. YAML is read
  and written with `yaml`.
- **Every request carries the session's token** where `WF_SESSION_TOKEN` is set and not empty, as `Authorization: Bearer <token>`
  (`callerToken` and `sessionHeaders`, `src/client.ts`), on the typed client, the readiness probe and the feed's stream alike; else the
  person's token of the context in use, as *Which daemon* says.
  A 403 `Forbidden` or a 401 `Unauthorized` of the api is its refusal in its words, exit 2, as `Invalid` is; a `Conflict` (a stale
  version) exits 1.
- **A refusal is a `Refused` (`src/refused.ts`)**: its words name the command to type next and its `code` is the exit code, 2 for a
  usage refusal; the bin prints the words and exits with the code. `reason` is the Status's where the api refused, else the client's own
  (`CLIENT_REASONS`: `Timeout`, `Unserved`, `ReleaseDiffers`), else none. A test asserts the class, the exit code and `reason`, and
  where the api refused its causes, never its words.
- **A bin ends through `exited` (`src/exited.ts`)**, which exits with the code once stdout and stderr have drained: a bare
  `process.exit` drops what a pipe has not taken yet, past its 64 KiB (`apps/cli/test/pipe.test.ts`). `nemia watch` stopped by a
  signal answers its code to the bin rather than exiting itself.
- **The source is under `noUncheckedIndexedAccess`, and lint refuses a `!`** there, as in the orchestrator and the api. Tests run from
  this folder: `npx vitest run test/<file>`.
