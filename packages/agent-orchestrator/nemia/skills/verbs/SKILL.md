---
name: verbs
description: Every nemia verb you run, by who answers for it — a read, yours unasked, one that prompts the person, one that answers what waits on them — with its usage and help, and where to start.
---
# The verbs

Every verb `nemia` serves you, by who answers for it, with its usage and help as `nemia --help` prints them. `nemia <verb> --help`
says more of one that has a manual. With a shell, run `nemia <verb>`; on the MCP port, call the tool its `on the port` line names,
whose schema says its arguments. A verb said `CLI only` runs at a shell alone, for the reason given. `tools.md`, beside this file,
says each tool's words as the port says them: the endpoint it calls, what it does and what each argument takes.

Generated from the command table, never edited by hand: from the repository's root, `node -e "import('./packages/agent-orchestrator/src/nemia/verbs.verb.ts').then((m) => process.stdout.write(m.verbsSkill()))" > packages/agent-orchestrator/nemia/skills/verbs/SKILL.md && node -e "import('./packages/agent-orchestrator/src/nemia/verbs.verb.ts').then((m) => process.stdout.write(m.toolsReference()))" > packages/agent-orchestrator/nemia/skills/verbs/tools.md`.

## Start here

Nemia runs agent workflows in factories. A workflow is a folder of steps; a run is one pass of it, each step a session of an agent
that signs off with a closeout. A step may wait at a gate for a person to approve it or try it again; ideas wait as cards in an
inbox until one is started as a run. These tools read and act on one Nemia store: its runs and their steps, the gates waiting on
a person, the inbox, factories and the agents, skills and workflows they offer.

Reach for `nemia` when the task is about a run, a step, a gate, a card, a factory or what an agent of a run concluded: what is in
flight, what waits on a person, starting or filing work, approving or retrying a step, reading what a step signed off with.

Start with:
- `nemia get runs` for the state of the runs and their steps; a run's state is one of waiting, inFlight, onParts, finished.
- `nemia get cards` for the cards in play of the inbox.
- `nemia get runs/<runId> -o json` for one run as a whole object, `nemia record <runId>` for its record.
- `nemia decide <runId>` for what a run produced and the choice it leaves a person.
- `nemia approve` to let a step waiting at its gate hand on, `nemia retry` to try it again.
- `nemia inbox add` to file a card, `nemia start <card>` to start a run from one.
- `nemia apply -f` to change an object: `nemia get <resource> <name> -o yaml`, edit it, and apply the file whole.
- `nemia factory search <factory> <pattern>` for the lines of a factory's workflows, agents and skills that match, and `nemia propose`
  with edits to change them: a few lines of a definition are changed without reading or sending it whole.
- `nemia say` to tell a running step's session something.
- `nemia step <runId> <step>` for what a step's try signed off with, `--try <n>` for an earlier one.
- `nemia repo search <factory> <volume> <pattern>` and `nemia repo lines` for the code of a factory's repository, at its base branch,
  `--ref` or `--run`; `nemia get volumes -n <factory>` names its repositories.

How you are told of the feed without polling: inside, while a binding names the agent `nemia`, your subscription to the feed wakes you
with each line that waits on a person, the rest folded into a digest. At a shell, `nemia watch` follows the feed, and
`nemia wait --from <cursor>` waits for its next line, or the next its `-l` takes: the fallback, which polls.

Each verb below names its tool on the port. That tool's section in `tools.md`, beside this file, says the endpoint it calls, what
the endpoint does and what each argument takes. On the port a list answers a page at a time, its last line naming the continue
token of the next. A refusal says what to do next.

## Reads

They write nothing: run them unasked, as often as you need. One that sets with some words prompts the person given them.

```text
  nemia factory words <name> [--rules <path>|- | --clear-rules | --instruction <path>|- | --clear-instruction | --path <path> | --store | --clear-place]
                               a factory's rules and instruction. Bare, prints both. The rules are
                               words told to every agent hired into the factory, after its custom
                               instructions and before the step's own note: --rules writes them (- for
                               stdin), --clear-rules removes them; words only, a frontmatter block is
                               refused, and a run keeps the rules it was started with. The instruction
                               is what Nemia is to know of the factory and no step is told:
                               --instruction writes the text the store keeps for it (- for stdin),
                               --clear-instruction removes that text; --path reads it from a file in
                               the factory's first folder, --store keeps it in the store,
                               --clear-place reads NEMIA.md in the first folder again. One part a call
                               reads bare; prompts the person given --path, --store, --clear-place
                               never type --rules, --clear-rules, --instruction, --clear-instruction: propose the factory's rules or instruction instead (nemia propose)
                               each tool's words: tools.md#factory_words, tools.md#factory_words_put
                               on the port: factory_words, factory_words_put
  nemia template lint <folder|archive> [--template <template>]
                               check a template's or an add-on's folder or archive: every problem at once,
                               each at its file and line
                               CLI only: it reads and writes folders of the machine it is typed on
  nemia check-output <runId> <step> [--try <n>] [--check <name>] [--stderr] [--from <n> | --before <n>] [--limit <n>] [--last <n>] [--match <text>]
                               what a step's try's check printed, its latest try or --try <n>, the check
                               named by --check <name> where the step has several:
                               stdout whole, or --stderr; --from <n> or --before <n> with --limit <n>,
                               or --last <n>: one page; --match <text>: the lines containing it, any
                               case, numbered
                               each tool's words: tools.md#check-output
                               on the port: check-output
  nemia logs <runId> <step> [--tail <n>]
                               a step's session output, its last <n> lines with --tail
                               each tool's words: tools.md#logs
                               on the port: logs
  nemia stats [--view <view>] [--from <day>] [--to <day>] [--by agent|step|factory|workflow|repo] [--tally <key>] [--agent|--step|--factory|--workflow|--repo <v>] [-l <key>=<value>] [--line|--json]
                               what every run in the store adds up to, by UTC day: rounds to
                               acceptance of each loop: step, cost and time per merged run,
                               and each step's
                               tries, time, cost, checks and gate waits; first the range against
                               the same number of days before it. --view: one tab of the Stats
                               page, as JSON, or idle: how long each factory sat idle, and why.
                               A number nothing measured reads —, never 0.
                               --line: one line, for a recap; --json: the whole answer; -l: the
                               runs whose labels it takes, as nemia get runs -l takes them
                               each tool's words: tools.md#stats
                               on the port: stats
  nemia series [--range 24h|7d|30d|all] [--json]
                               the system's series over a range: a pass's time and its phases, its
                               journal reads, the runs in the store, the sessions queued and admitted
                               and the longest wait, the load, and the quota used. --range: 24h (a
                               point a minute, the default), 7d or 30d (an hour), all (a day);
                               --json: the whole answer
                               each tool's words: tools.md#series
                               on the port: series
  nemia agents card <name> [--repo .] [--from repo|user|builtin]
                               an agent in the shape of an A2A Agent Card, JSON on stdout and
                               nothing else — every field the protocol marks REQUIRED but
                               supportedInterfaces, which is left out because nothing here serves an
                               agent over A2A. The card describes; it is not an address
                               each tool's words: tools.md#agents_card
                               on the port: agents_card
  nemia agents sources [--path <folder>]
                               the agent files the store knows of, to copy into the store's library:
                               each repository's, the library's, and those of a --path <folder>
                               each tool's words: tools.md#agents_sources
                               on the port: agents_sources
  nemia agents custom <name> [--file <path>|-] [--clear] [--repo .]
                               your custom instructions for an agent: words you add to it without
                               rewriting it, kept in <store>/custom-instructions/<name>.md and told
                               after its instructions. Bare, prints them; --file writes them (- for
                               stdin); --clear removes them. Words only: a frontmatter block is
                               refused. A run keeps the words it was started with; nemia, the
                               store's own agent, is told them in her open session
                               reads bare; prompts the person given --file, --clear
                               each tool's words: tools.md#agents_custom, tools.md#agents_custom_put
                               on the port: agents_custom, agents_custom_put
  nemia wait [-l <key>=<value>]... [--from <cursor>] [--for <duration>] [--dry-run]
                               wait for the feed's next line -l takes, and print it with the
                               cursor after it: from --from (a cursor a wait or nemia watch printed),
                               else from the feed's end now. It ends on the first lines -l takes, or
                               after --for (4m by default, at most 270s) with none, and prints the
                               cursor either way: wait again from it and no line is lost.
                               -l: as nemia watch -l takes it, given again for another; none takes
                               every line. --dry-run: check these and wait for nothing: a bad one is
                               refused, else the cursor the wait would start from is printed at once.
                               each tool's words: tools.md#wait
                               on the port: wait
  nemia status
                               Nemia, the store's own agent: where she is, how to reach her, and each
                               binding that names her (the factory and the role). A factory she is bound
                               to nothing in is left alone; edit lets her act and asks you what waits on
                               you; admin lets her answer too, under the rules you confirmed
                               (nemia policy <agent>). Her session stops once no binding names her
                               each tool's words: tools.md#status
                               on the port: status
  nemia memory [<fact>]
                               what Nemia keeps of the store: bare, her facts' names; given one, its
                               words. Read only: her session alone writes them
                               each tool's words: tools.md#memory
                               on the port: memory
  nemia policy <agent>
                               the agent's rules at auto: the answers it may give unasked, in force once
                               you confirm them, and what it proposed from your custom instruction,
                               with the words the machinery cannot hold, kept as guidance
                               each tool's words: tools.md#policy
                               on the port: policy
  nemia policy reach <agent> (--factory <name> | --run <runId>)
                               which steps at their gate the agent's rules in force could ever approve
                               unasked, in a factory or a run: why each other rule cannot (a step approved
                               before it runs has done nothing to recommend or check; one with no check
                               never passed one), what keeps a rule from a run now, and the rules that would
                               each tool's words: tools.md#policy_reach
                               on the port: policy_reach
  nemia service status [--name <name>]
                               the login service and the lease: whether it is installed and runs,
                               the checkout it runs, who holds the store, and lingering
                               CLI only: it runs or measures the daemon itself, which a call of the port already goes through
  nemia service addresses [--json]
                               this machine's addresses, loopback first, one a line: the address, its
                               interface and its kind (loopback, private, shared, link-local,
                               unique-local, public), so --bind takes a private one; --json prints
                               {"addresses":[{"address","interface","family","kind"}]}
                               CLI only: it runs or measures the daemon itself, which a call of the port already goes through
  nemia doctor [--json]
                               every piece this server needs before a run: each harness installed and
                               signed in, the service and its linger, the bind, the machine, the git
                               identity, each factory's workflows' and repository's needs, a factory, a
                               newer release — each in place or missing, with the command or fix that
                               puts it there. --json: the whole read
                               each tool's words: tools.md#doctor
                               on the port: doctor
  nemia token ls
                               the tokens, by name: the user each signs in, its roles, who minted it,
                               when it was minted and when it expires. Never a token itself
                               each tool's words: tools.md#token_ls
                               on the port: token_ls
  nemia auth whoami
                               the user you are, as the api knows you: your name and groups
                               CLI only: auth_can-i says it too, in status.userInfo, given an empty list of calls
  nemia audit [--user <name>] [--since <duration>] [--since-time <time>] [--limit <n>]
                               the writes the api recorded, newest first: who made each, when, the
                               endpoint, what it was aimed at, how it was answered and its take-back
                               where one exists. --user keeps one user's writes, --since 12h (s, m,
                               h or d) or --since-time <ISO time> keeps the writes after a time.
                               Reads are not recorded, and nor are the writes of nemia --local.
                               A factory's files changed outside Nemia are listed too, with what
                               changed; --user leaves them out, since nothing says who made them
                               each tool's words: tools.md#audit
                               on the port: audit
  nemia pairings ls
                               the pairings the store keeps, newest first: the client that asked, and
                               whether it waits for your approval, is approved, was claimed or lapsed.
                               Never a code: approve the one the client shows with nemia pairings approve
                               each tool's words: tools.md#pairings_ls
                               on the port: pairings_ls
  nemia claude-token status
                               whether your subscription token is kept, its file and its mode, when it
                               was set and the days left of its year, warned of a month before it ends:
                               never the token
                               CLI only: the token is the person's own, kept on the machine the store is on and read there from the terminal; no caller of the port reads or writes it
  nemia version [--json]
                               this nemia's release, an install's tag or a checkout, and its folder;
                               the release the store's releases/current names; and the release the
                               daemon runs, from its lease, and whether it promises to keep a running
                               session on its files; and the sessions at work by release and harness
                               version, off their records; and a newer release, where the daemon's
                               release check read one. --json: the whole answer
                               CLI only: it reads this machine's install; the server's release is the `server` tool's
  nemia admit [--auto <agent>]
                               a call's admission: the call a session is about to make, on stdin, answered
                               ask where it answers what waits on you;
                               --auto: let through an answer the agent's
                               rules you confirmed allow in the run as it stands (nemia policy <agent>)
                               CLI only: a harness runs it on this machine before each call, to judge the call
  nemia decide <runId> [--sensitive <globs>]
                               what the run produced, and the choice it leaves you (nemia decide --help)
                               each tool's words: tools.md#decide
                               on the port: decide
  nemia get <resource>[/<name>] [<name>] [-n <namespace> | -A] [-l <selector>]... [-o json|yaml|name|wide] [--show-labels] [-L <key>]... [--keys <names>] [--include <part>]
                               the objects of a resource the api serves, or one by its name; runs prints
                               the runs' steps, what waits on you and the daemon, cards the cards in play (nemia get --help)
                               each tool's words: tools.md#get
                               on the port: get
  nemia explain <resource>[.<field>]...
                               what a resource the api serves is, and each of its fields (nemia explain --help)
                               each tool's words: tools.md#explain
                               on the port: explain
  nemia record <runId> [--include <parts>] [--json]
                               a run's record and what is kept beside it, as YAML; --include <parts>,
                               comma-separated: record (the default), lines (the decide and refresh lines,
                               each step's, the card it came from), concluded (what a run started with
                               --from <runId> would be handed of it), timeline (where its time went: each
                               round, the run in total, each step's tries) and changed (the files and lines
                               each branch of its result changed, merged or not); --json: as JSON
                               each tool's words: tools.md#record
                               on the port: record
  nemia step <runId> <step> [--try <n>] [--include <parts>] [--keys <names>] [--fields <names>] [--body-from <n>] [--body-limit <n>] [--files-from <path>] [--files-limit <n>] [--json]
                               what a step's try signed off with: its latest, or --try <n>; --include <parts>,
                               comma-separated: tries (the default), artifacts (the tries, with the files
                               each handed on, counted alone otherwise), files (a page of what its files folder
                               holds, with its totals), told (what the step was told, its brief
                               by layer and its task by part) and path (the path its task walked through the
                               runtime's lifecycle); the other parts as YAML, --json: all as JSON;
                               with either, --fields <names>, comma-separated: the closeout fields to answer,
                               * for all, where a long one is left out otherwise; --body-from <n> and
                               --body-limit <n>: the characters of its body to answer; --files-from <path>
                               and --files-limit <n>: the page of its files, from the next the page before gave;
                               --keys <names>, comma-separated: those keys of the answer alone, as
                               tries.check or tries.closeout.summary, as YAML, or JSON with --json;
                               a name --fields or --keys gives that the answer does not hold is refused,
                               naming those it does, and each try says how much it asks of you (asked)
                               each tool's words: tools.md#step
                               on the port: step
  nemia download <product> [--out <path>]
                               write out a file a step of a run left, by the name nemia get products
                               gives it: to --out, or to a file of its own name where the command is typed;
                               a file that is there already is never written over
                               CLI only: a session reads the file as the resource nemia:///api/namespaces/<factory>/products/<name>/content, which its Product names
  nemia repo files <factory> <volume> [<path>] [--match <glob>] [--ref <ref> | --run <runId>] [--limit <n>] [--continue <token>]
                               the files of a factory's repository: one folder's, the root's by default, or
                               with --match <glob> every file it names (src/**/*.ts); at the base branch, or
                               at --ref <branch, tag or commit> or --run <runId>, a run's branch
                               each tool's words: tools.md#repo_files
                               on the port: repo_files
  nemia repo lines <factory> <volume> <file> [--ref <ref> | --run <runId>] [--from <n>] [--limit <n>]
                               the lines of one file of a factory's repository, at the base branch, --ref or
                               --run; --from <n>: from that line; --limit <n>: that many
                               each tool's words: tools.md#repo_lines
                               on the port: repo_lines
  nemia repo search <factory> <volume> <pattern> [--fixed] [--ignore-case] [--match <glob>] [--ref <ref> | --run <runId>] [--limit <n>] [--continue <token>]
                               the lines of a factory's repository that match <pattern>, as path:line:text, at
                               the base branch, --ref or --run; the pattern is git's extended regular
                               expression (no \d, no lookaround), or with --fixed the text itself;
                               --ignore-case: any case; --match <glob>: only the files it names
                               each tool's words: tools.md#repo_search
                               on the port: repo_search
  nemia repo log <factory> <volume> [<path>] [--ref <ref> | --run <runId>] [--limit <n>] [--continue <token>]
                               the commits of a factory's repository, the latest first, those that touched
                               <path> alone where one is given; back from the base branch, --ref or --run
                               each tool's words: tools.md#repo_log
                               on the port: repo_log
  nemia programs log <factory> <program> [--attempt <n> | --before <position> | --from <position>] [--limit <n>]
                               what a factory's program printed, its last lines by default; --before or --from
                               <position>: the lines before or after a page, as that page says it;
                               --attempt <n>: the last lines of an earlier start; --limit <n>: that many
                               each tool's words: tools.md#programs_log
                               on the port: programs_log
  nemia daemon log [--before <position> | --from <position>] [--limit <n>]
                               the daemon's log, its last lines by default, wherever it is kept; --before or
                               --from <position>: the lines before or after a page, as that page says it;
                               --limit <n>: that many
                               each tool's words: tools.md#daemon_log
                               on the port: daemon_log
  nemia watch [cursor] [--once] [-l <key>=<value>]... [--cursor-file <path>] [--json]
                               the feed's lines, followed as the tick writes them, until ^C, and a
                               daemon down line when nothing ticks the store, daemon up when it does
                               again: a run's status, a step's word as nemia get runs says it, and what a
                               person's word changed. --once: read from the cursor to the feed's end,
                               print cursor: <cursor> and stop; from the start with no cursor. -l: the
                               lines whose keys match, given again for another (key=v, key!=v, "key in
                               (a,b)", "key notin (a,b)", key), over run, factory, workflow, step,
                               agent, kind, reason, on, via, type, waits, source, lifecycle and
                               decided: own or relayed, whose decision an answer was, as who answered said.
                               --cursor-file: keep the cursor read to in a file, and start from it
                               where it is there.
                               --json: one JSON object a line, a feed line with its cursor, and a
                               cursor of its own every 30 seconds while the feed is still. With no -l,
                               every line written for people; -l waits=person takes the lines that wait
                               on a person. The run and step events written for programs come only to -l
                               lifecycle=v1, or to -l reason=<event>, as RunWaiting. A step with no
                               agent carries agent: none, which -l agent!=none leaves out.
                               A line's reason is a step's code as the api gives the step (reason);
                               its word and message are for people: match on the reason, never on
                               the words.
                               CLI only: it follows a stream until it is stopped; `wait` answers once what it waited on
  nemia server [--include <parts>] [--json]
                               the server's release, folders and progress: the release it runs and the
                               newest it knows of (version),
                               the release going back goes to and its last upgrade (upgrades), the store's
                               folders of definitions and the lines that file a factory and turn Nemia on
                               (store), how far the store is towards its first run that succeeded
                               (milestones), what the store takes on the disk, each part with what
                               becomes of it (storage), and the last scan of what is beside the store
                               (scan: nemia server scan). --include <parts>: only those, comma-separated, all six
                               where none; as YAML, --json: as JSON. nemia version is this machine's
                               each tool's words: tools.md#server
                               on the port: server
  nemia factory commands <factory> [--json]
                               the commands a factory's steps run, its checks among them, as YAML;
                               --json: as JSON
                               each tool's words: tools.md#factory_commands
                               on the port: factory_commands
  nemia factory permissions <factory> [--json]
                               the permission rules of a factory's settings files, each with where it comes from
                               and which sessions read it, and what each step of its workflows can reach, as YAML;
                               --json: as JSON
                               each tool's words: tools.md#factory_permissions
                               on the port: factory_permissions
  nemia factory settings <factory> [--json]
                               the settings a factory declares, each with its value, its default and what reads it,
                               as YAML;
                               --json: as JSON
                               on the port: through get
  nemia factory search <factory> <pattern> [--fixed] [--ignore-case] [--kind <kind>] [--limit <n>] [--continue <token>]
                               the lines of a factory's own workflows, agents and skills that match <pattern>,
                               each by its object, its step or file and its line, as an edit of nemia propose
                               names them; the pattern is JavaScript's regular expression, or with --fixed the
                               text itself; --ignore-case: any case; --kind Workflow|Agent|Skill: that kind alone
                               each tool's words: tools.md#factory_search
                               on the port: factory_search
  nemia factory server sign-in <factory> <server> [--json]
                               where the sign-in of a factory's MCP server stands, as YAML;
                               --json: as JSON
                               each tool's words: tools.md#factory_server_sign-in
                               on the port: factory_server_sign-in
  nemia workflows keys [--json]
                               every key a workflow's step takes, its kind and what it means, as
                               YAML; --json: as JSON
                               each tool's words: tools.md#workflows_keys
                               on the port: workflows_keys
  nemia views catalog [--json]
                               the parts a closeout's or a gate's view is drawn with, their props and
                               whether a view may write them (a field is placed as field:<name>),
                               and the shapes of x-shape, as YAML; --json: as JSON
                               each tool's words: tools.md#views_catalog
                               on the port: views_catalog
  nemia views preview --schema <file> [--view <file>] [--gate] [--output <file>] [--json]
                               a view filled before any run, as a closeout would serve it, or a step's
                               gate (--gate): the view of --view, or Nemia's default, over the output
                               of --output, or one made from the schema. Each refusal says its place
                               and its fix, exit 1. One file may be -, stdin. Nothing is written
                               each tool's words: tools.md#views_preview
                               on the port: views_preview
  nemia inbox files <name> [--get <file> [--out <path>]]
                               list the files a card carries; --get writes one of them out,
                               to --out or to a file of its own name where the command is typed.
                               Over MCP, get of the card lists each file and its id in status.files, and
                               inbox_files answers a link to the one whose id it is given, never its bytes
                               each tool's words: tools.md#inbox_files
                               on the port: inbox_files
  nemia auth can-i <verb> <resource>[/<sub-resource>] [<name>] [-n <factory> | -A] [--json]
                               whether you may do a call, why, and where you may not, the roles that
                               would allow it. Said in the words of a role rule, as create runs/approve
                               or get cards; -n names the factory (default without it), -A asks for
                               every factory. A gate that names a role needs two: create runs/approve
                               and create gates/answer <role>. A dry run is answered as its write.
                               Exits 0 for yes and 1 for no. The call itself can still refuse for its
                               own reasons
                               each tool's words: tools.md#auth_can-i
                               on the port: auth_can-i
  nemia channel [-l <selector>]... [-n <namespace>] [--cursor-file <path>]
                               push the feed's events into an open session as they happen (nemia channel --help)
                               CLI only: it opens a session or an editor on the person's machine
```

## Yours

They write, and are yours to run unasked, on your judgement: say what you did.

```text
  nemia start <brief.md|card|"text"> --workflows <name> [--repo .] [--after <runId> ...] [--from <runId> ...] [--input <file> ...] [--card <name> ...] [--gate <step> ...] [--model <step>=<model> ...] [--label <edit> ...] [--factory <name>] [--brief "<brief>"]
                               start a run of a workflow from a brief, a text, or a card of the inbox
                               --workflows <name>: the workflow, by its name, as its factory offers
                               it (nemia workflows lists them); a card's own workflow: where it names
                               one. A path to a workflow folder, and a folder of cards, are refused:
                               file each card (nemia inbox add <card>) and start it by its name
                               --after <runId>: file nothing of this run until that run has succeeded
                               (nemia get runs says succeeded), or a person ran nemia release on it; the
                               run starts from the base branch as it is then; once per run.
                               --from <runId>: hand this run what that run concluded, as context,
                               and wait on nothing: succeeded or still in flight, it is read once,
                               when this run's steps are filed, and said not succeeded, not judged
                               until it has succeeded; once per run.
                               --gate <step>: that step's closeout waits for nemia approve before
                               anything after it is filed, as a step's own gate: true does; once
                               per step. An inbox card's gate: <step> is one more
                               --model <step>=<model>: that step runs on the model in this run alone;
                               its other steps, and every other run, keep their agents' models. Once
                               per step, over an inbox card's model: for the same step. Refused, naming
                               the models that keep it, where the step's harness refuses the model or
                               its permission mode is dropped on it
                               --label <edit>: a label the run is created with, key=value to set one,
                               key- to drop one it would inherit; once per label
                               a file that opens with a frontmatter block of workflow: and after: starts
                               its body, on its workflow: unless --workflows is given; its after: needs
                               an --after for each. Any other key is refused by its name, never taken
                               as the brief: file an inbox card with nemia inbox add <file>
                               --input <file>: copied into the run's own inputs/ directory, and named
                               on every step's brief under what was asked for; once per file
                               --card <name>: an inbox card, as nemia get cards lists it, copied as it
                               reads now into the run's inputs/cards/<name>.md and named on every
                               step's brief beside the files; once per card. A name with no card is
                               refused before anything is written
                               --factory <name>: the workflow must be attached to the factory, whose
                               hires fill its steps, and a step left with no agent is refused (nemia
                               factory add --help). Without it, the run is started in the factory whose
                               repository holds --repo, else the daemon's own repository, when one
                               factory alone does; none, or two, is refused, naming the fix. In a
                               factory the run works on the repository it names for the workflow
                               (nemia edit factories/<factory>), else its
                               only one: --repo only finds the factory, and the start says so where
                               it differs
                               The default factory is history only: --factory default is refused
                               a card of the inbox (nemia inbox add --help), by its name, starts its body,
                               or --brief "<brief>" in its place, and stays in the inbox, listed as
                               started: --workflows, a name, is its workflow: unless given, --factory
                               its factory:, and a card that names no factory either way is refused;
                               --repo is refused: its factory places the run
                               each tool's words: tools.md#start, tools.md#inbox_start
                               on the port: start, inbox_start
  nemia inbox add "<idea>"|<file> [--workflow <name>] [--factory <name>] [--after <card>]... [--label <key=value>]... [--file <path>]...
                               park an idea as a card in the inbox, named from its first line;
                               each --file is uploaded and carried by the card, as is each file
                               beside an idea file that its text names as an image or a link;
                               each --after names a card it waits on, and it starts once they have succeeded
                               each tool's words: tools.md#inbox_add
                               on the port: inbox_add
  nemia inbox queue <name> [--workflow <w>] [--off]
                               mark a card to start on its own: the tick starts the oldest queued
                               card once a run slot is free; --off takes the mark back
                               each tool's words: tools.md#inbox_queue, tools.md#inbox_unqueue
                               on the port: inbox_queue, inbox_unqueue
  nemia inbox resend <name> [--workflow <w>]
                               send a started card on: file it again as <run>-resent, handed its run,
                               queued on --workflow or, with none, for its factory's card triggers;
                               the run it came from is cancelled when it waits on you
                               each tool's words: tools.md#inbox_resend
                               on the port: inbox_resend
  nemia resend <runId> [--workflow <w>]
                               send a run that no card started on: file its brief as <run>-resent, handed
                               the run, queued on --workflow or, with none, for its factory's card triggers;
                               the run is cancelled when it waits on you. A run a card started: nemia inbox resend
                               each tool's words: tools.md#resend
                               on the port: resend
  nemia inbox attach <name> <path>...
                               upload files and attach them to a card no run was started from,
                               each under its own name: every run started from it takes them
                               each tool's words: tools.md#inbox_attach
                               on the port: inbox_attach
  nemia inbox detach <name> <file>...
                               take files off a card no run was started from, by their names
                               in the card, as nemia inbox files lists them
                               each tool's words: tools.md#inbox_detach
                               on the port: inbox_detach
  nemia route <runId> <condition> <route>
                               route a condition by hand: the next tick takes your route over the
                               condition's own answer, for the try it is on, and files the nodes
                               that route starts in its routes. Refused once a node after it is filed or sent:
                               nemia cancel <runId>, and start again.
                               each tool's words: tools.md#route
                               on the port: route
  nemia condition <runId> [<step>] <name> --status True|False|Unknown [--message "<words>"] [--try <n>] [--reason <Code>] [--subject "<words>" [--link <url>]] [--unblock recheck|retry|person] [--remedies '<json>']
                               write a condition a check of the step waits on (condition: <name> in its checks:): True lets
                               the step go on, False refuses it as a failed check is (it counts against retries:, then waits
                               on you), Unknown leaves it waiting. It speaks of one try of the step: --try, else the try the
                               step is on now; a status for any other try is refused. The step's own session, and its checks,
                               are refused: a step never vouches for its own work. A template's program writes it with the
                               session token it is given.
                               --message: the words that go with the status; a False one is handed to the next try as the
                               check's output
                               --reason: a short CamelCase code of the writer's own (Queued), served beside the message on the check's condition; any status takes one. Its form is checked, and a write without one clears the one before. A program that declares its states for the condition (states: in its program.yaml) gives one of them at every write, a duty's answer included.
                               --subject: what the condition is about, in one short line (#12), and --link: the http or https
                               address that opens it, given only with a subject. A write without them clears the ones before.
                               A duty takes neither.
                               --unblock: with --status False, who unblocks it: recheck (the check is run again, as after the
                               machine's memory kill, while retries: has tries left), retry (the step is tried again, told the
                               message) or person (the step waits on you at once, no retry spent). Left out, the check is
                               judged as a command's refusal is.
                               --remedies: with --status False, the ways out of it as a JSON list, the recommended one first: each a
                               name with the commands to run (acts: a command and its arguments, each a value, a choice or an open
                               word) or, where no command is the fix, a hint and a link. The message then says only what went wrong.
                               Left out, Nemia works them out. nemia decide prints them.
                               <name> may be a thing to do the step asks around its gate (nemia decide lists them): --status True
                               says you did it, and is kept with who and when; --status Unknown takes that back. Only a person
                               writes it, at the gate or once the step is approved; a wait is met by the work it names.
                               nemia condition <runId> <name>, with no step: answer a duty a program of the factory holds in the
                               run's setup or teardown. True says it is done, and typed by a person skips it; False says it failed
                               and Unknown that it is under way, and it is owed still. Only the program that declares it now or a
                               person writes it, once it was asked; --try is the asking it speaks of, else the one it is on.
                               each tool's words: tools.md#condition
                               on the port: condition
  nemia refresh <runId> [<step>] [--base [--message <text>] [--off]]
                               take the new revisions: a run keeps the workflow, agents, skills and
                               factory's rules it resolved when it started, and this pins it to the
                               ones they hold now, so every filing after it — a new step, a retry,
                               a round — is filed on them. What has already been filed is not re-run,
                               and the steps the run has are neither added to nor removed. Refused of
                               a run that has filed nothing, which resolves afresh at its first filing
                               anyway, of one already on the newest revision of every kind, and of one
                               whose factory follows revisions (nemia edit factories/<factory>), whose every
                               filing takes them with no refresh. A session at work is told what changed
                               in the factory's rules;
                               --base: take the base instead — a loop's work that no longer merges
                               cleanly goes back to merge it, once, on the next tick, on the round it
                               is on, which the merge does not spend; the step is the one that closes
                               the loop, left out where the run has one loop;
                               --base --message <text>: send the loop's work back for what you say, on
                               the round it is on: it takes its base in and fixes what the text names,
                               even where the base merges cleanly, and the steps past the loop run again;
                               --base --off: take back that merge, asked and not yet filed: the ask
                               is set aside, never deleted, and the loop waits on you again
                               each tool's words: tools.md#refresh
                               on the port: refresh
  nemia say <runId> <step> "<words>"
                               tell a step's running session something, through its harness: the
                               engine journals the words on the step's task, nemia get runs notes the step
                               said to, and nemia decide prints them under it. A try that continues
                               the session is handed them again, as ## Said to your session.
                               Words to a step whose session has not begun (waiting for a slot, on
                               --after, a hold or an earlier step) are kept, not delivered: the
                               session is handed them once, as ## Said before you started. Where a
                               try never begins, the next one is handed its words.
                               Words are from whoever holds the token sent: a session its run filed
                               speaks as its agent (WF_SESSION_TOKEN), an agent given a token of its
                               own (nemia token add <name> --user <user>) as that agent. An
                               agent's words reach the step under its name, never as yours
                               each tool's words: tools.md#say
                               on the port: say
  nemia skills add <source> [--skill <name>] [--ref <ref>] [--commit <commit>] [--dry-run]
                               a skill installed from its source into your library: its whole folder at
                               one commit, scripts and pictures too, with its license, pinned. The source
                               is owner/repo on GitHub, a GitHub folder URL, a page of skills.sh
                               (https://www.skills.sh/<owner>/<repo>/<skill>), a git URL, or the absolute
                               path of a git repository on this machine. With --dry-run it prints the
                               commit and license an install would pin and writes nothing; --commit
                               refuses the install where the ref names another commit now. Use it in a factory with
                               nemia skills use <name> --gets named --factory <factory>
                               each tool's words: tools.md#skills_add
                               on the port: skills_add
  nemia skills update [<name>] [--discard-edits]
                               an installed skill updated to the commit its ref names now, listing the
                               files it changed. A skill you edited is kept, and the update refused,
                               unless you add --discard-edits. With no name, lists each installed skill
                               and what an update would change, and writes nothing
                               each tool's words: tools.md#skills_update
                               on the port: skills_update
  nemia catalogs add <source> [--ref <ref>] [--name <name>] [--trust <trust>]
                               a catalog added: a repository read for its items, a Claude Code plugin
                               marketplace or a repository of skills. The source is owner/repo on GitHub,
                               a git URL, or the absolute path of a git repository on this machine.
                               It starts unreviewed unless you say --trust official, trusted or unreviewed
                               each tool's words: tools.md#catalogs_add
                               on the port: catalogs_add
  nemia catalogs update <name>
                               a catalog's repository read again at the tip of its ref: its items are
                               listed again and its trust label kept
                               each tool's words: tools.md#catalogs_update
                               on the port: catalogs_update
  nemia catalogs trust <name> <trust>
                               the trust label of a catalog set to official, trusted or unreviewed. It is
                               shown on the catalog and on each skill installed from it. A factory upgrade
                               that takes code to run from an unreviewed catalog is filed by a person alone
                               on the port: through apply
  nemia plugins add <plugin>@<catalog>
                               a plugin of a marketplace catalog installed into your library: its skills and
                               the MCP servers the library takes, each pinned at one commit with its origin.
                               A server that is an npm package is recorded at one exact version, the current
                               one where the plugin names none, and its environment as written, for whoever
                               reads your library. Its hooks, commands, agents, language servers and the rest
                               are not installed, and each is named with its reason. Add the catalog first
                               with nemia catalogs add <source>
                               each tool's words: tools.md#plugins_add
                               on the port: plugins_add
  nemia plugins update [<plugin>@<catalog>] [--dry-run] [--discard-edits]
                               an installed plugin updated to what its catalog holds now (move the catalog
                               with nemia catalogs update), part by part. A part you edited is kept, and the
                               update refused, unless you add --discard-edits. --dry-run says what each part
                               would do and writes nothing, as does an update with no id, for every plugin
                               each tool's words: tools.md#plugins_update
                               on the port: plugins_update
  nemia agents run user <name> --brief <words>
                               an agent of the user library tried on a short brief, in a folder of its own,
                               capped at $1
                               each tool's words: tools.md#agents_run
                               on the port: agents_run
  nemia hold <runId> [--until <runId> ...] [--why "<words>"] [--by <name>]
                               file nothing more of a run until other runs succeed, as --after would
                               have: what is in flight finishes, nothing new is filed, and nothing
                               is asked of you — nemia get runs and nemia decide say held until <run> succeeds, and
                               what a step asks is asked once the hold lifts. The tick lifts it when
                               every run named has succeeded (or been released: nemia release). With no --until, the run is held until a
                               person lifts it (--off), and no tick lifts it: nemia get runs and nemia
                               decide say held until a person lifts it. Refused of a run cancelled,
                               pruned, succeeded or already held, and of a run named that is unknown,
                               the run itself, or one that already waits on it, through --after or a
                               hold.
                               --why: the reason, shown beside held until <run> succeeds wherever it is
                               said; --by: who puts the hold (default: your OS user).
                               nemia hold <runId> --off: lift the hold now, and the next tick goes on as
                               if it had never been put
                               each tool's words: tools.md#hold, tools.md#unhold
                               on the port: hold, unhold
  nemia release <runId>
                               let go every run that waits on this one — --after, hold --until and a
                               card's after: alike — as if it had succeeded. For a run that will not
                               succeed on its own: one that failed or was cancelled and whose work you
                               merged by hand. Written once, never taken back. Refused of a run
                               that has already succeeded or been released.
                               each tool's words: tools.md#release
                               on the port: release
  nemia assign <runId> [--to <name>] [--why "<words>"] [--for <d>]
                               say who has a run in hand: what it asks of a person — an approval, a
                               question, a retry, a budget, a hold only a person ends — is theirs to
                               answer, and leaves waiting on you, the bell and the counts, until they
                               give it back (--off), the run is over, or an ask waits on them past
                               their time, when it waits on you again. Nothing is refused because of it:
                               anyone may still answer. nemia get runs says assigned to <name>. Refused of a
                               run cancelled, pruned or over, and of one someone already has in hand.
                               --to: who has it (default: your OS user); --why: the reason;
                               --for: how long an ask may wait on them (90s, 10m, 2h; from 1s to 23h;
                               default 1h).
                               nemia assign <runId> --off: give the run back now
                               each tool's words: tools.md#assign, tools.md#unassign
                               on the port: assign, unassign
  nemia pause [--why "<words>"] [--by <name>] [--timeout <d> | --now [--yes]]
                               pause the store: no pass starts new work — no step, try, round or
                               check filed, no queued task admitted, no queued card started — and
                               every session, job or attached, parks at its tool call's end: a call
                               still in flight once the timeout has passed is cut. A check runs on, its
                               end recorded.
                               Pausing: N sessions finishing a tool call, cut in M min while they
                               do, Paused once none does; nemia get runs says each step paused.
                               The server's own jobs still start: an upgrade, and a need's fix.
                               nemia start still writes a run, and approvals, retries and answers are
                               kept, not acted on: the pass after nemia resume files what waits. nemia get runs,
                               nemia watch --once, nemia start and nemia up say it, and nemia get runs names what finishes.
                               Refused while a pause stands.
                               --why: the reason, said wherever the pause is; --by: who pauses it
                               (default: your OS user)
                               --timeout: how long a call in flight is given to end, for this pause
                               (90s, 10m, 2h; from 1s to 23h); default: the store's, nemia pause-timeout
                               --now: pause at once, the board's Stop now — each step session at work
                               has its call cut at once and parks, going on as the
                               same try on nemia resume;
                               each check is asked to stop and run again. A pause that stands is kept.
                               --yes: with --now, act; without it, --now only says what it would
                               cut
                               each tool's words: tools.md#pause
                               on the port: pause
  nemia resume
                               resume the store: each session parked goes on as the same try, and the
                               next pass files what waits
                               each tool's words: tools.md#resume
                               on the port: resume
  nemia policy propose <agent> --file <path>|-
                               the agent's proposal: rules from your custom instruction, as JSON,
                               with the words the machinery cannot hold kept as guidance; none is in
                               force until you confirm it (nemia policy confirm)
                               each tool's words: tools.md#policy_propose
                               on the port: policy_propose
  nemia daemon [--include <parts>] [--last <n>] [--json]
                               the store's daemon, started where none ticks it (as any command that
                               ticks starts it, unless NEMIA_DAEMON_START=off): its state, its pid and
                               the url the api serves at, from its lease. --include <parts>: also the
                               quota (quota), the run slots (ceilings) and the recent passes (passes),
                               comma-separated; --last <n>: the last n passes. --json: the whole answer
                               each tool's words: tools.md#daemon
                               on the port: daemon
  nemia label <resource>[/<name>] [<name>] <key=value|key->... [--overwrite] [-n <namespace>]
                               edit a run's or a card's labels: key=value sets a key, key- removes it (nemia label --help)
                               each tool's words: tools.md#label
                               on the port: label
  nemia copy <resource>[/<name>] [<name>]
                               copy a builtin item into the person's library, by its name (nemia copy --help)
                               each tool's words: tools.md#copy
                               on the port: copy
  nemia propose -f <file> -n <factory> --title <line> [--body <text>] [--dry-run] [--undo <name>]
                               propose the objects a file holds to a factory, for a person to approve (nemia propose --help)
                               each tool's words: tools.md#propose, tools.md#propose_undo
                               on the port: propose, propose_undo
  nemia proposals approve <name> [-n <factory>] [--own | --word-of <user>]
                               approve a waiting proposal, where your roles grant it: it applies
                               once approved, or once its run has succeeded. Prints its name, its phase
                               and whether it widens access; nemia get proposals -n <factory> lists them.
                               --own: say that you decided it; --word-of <user>: that you pass on
                               that user's word. One or neither: with neither it reads as not said.
                               It is your statement, kept beside your name, and no proof
                               each tool's words: tools.md#proposals_approve
                               on the port: proposals_approve
  nemia proposals decline <name> [-n <factory>] [--message <words>] [--own | --word-of <user>]
                               decline a waiting proposal, where your roles grant it: nothing of it is
                               applied, and who declined it is recorded, with why where --message says
                               it, which its proposer reads on it and on the feed. Prints its name and
                               its phase.
                               --own: say that you decided it; --word-of <user>: that you pass on
                               that user's word. One or neither: with neither it reads as not said.
                               It is your statement, kept beside your name, and no proof
                               each tool's words: tools.md#proposals_decline
                               on the port: proposals_decline
  nemia server scan [--stop] [--json]
                               size, in the background, what Nemia's work fills outside the store: each
                               factory's volumes there, the runtime's own store where it is apart, and the
                               command line's cache. It reads names and sizes, and writes nothing there. Your
                               home folder is never walked whole, and a harness's own folder (~/.claude) only
                               where a factory mounts it. One runs at a time, and typed again it says where
                               that one is; nemia server --include scan follows it, and says what the last
                               whole one found. --stop: stop the one that runs, and keep what the last whole
                               one found; as YAML, --json: as JSON
                               each tool's words: tools.md#server_scan, tools.md#server_scan_stop
                               on the port: server_scan, server_scan_stop
```

## Prompts the person

Each asks the person at a prompt every time it runs: say what it does before you run it.

```text
  nemia factory add <name> [--template <name|folder|archive|name@catalog>] [--volume <path|url>:ro|:rw ...] [--set <key>=<value> ...] [--no-trust] [--dry-run | --plan <digest>]
                               file a factory: a lowercase slug, with none or several volumes, each a folder or
                               a git URL, cloned; each writable one trusted for its steps unless --no-trust;
                               with --template, made from a template that passes its check, its settings
                               given with --set; the daemon renders its tree; a template a catalog
                               lists, or one with a role that sets Secrets, is made only by the --plan
                               its --dry-run printed
                               reads with --dry-run; asked every time without it
                               each tool's words: tools.md#factory_add
                               on the port: factory_add
  nemia factory adopt <name> --template <name|folder|archive> [--set <key>=<value> ...] (--dry-run | --plan <digest>)
                               take a hand-made factory over by a template, in place: its name, cards,
                               runs and stats stay; --dry-run previews it, prints the plan and its
                               digest, and writes nothing
                               reads with --dry-run; asked every time without it
                               each tool's words: tools.md#factory_adopt
                               on the port: factory_adopt
  nemia factory upgrade <name> [--to <x.y.z>] [--template <name|folder|archive|name@catalog>] [--add-on <name|folder|archive> ...] [--block <kind>/<name>@<catalog> ...] [--rename <block>=<name> ...] [--accept <name> ...] [--decline <name> ...] [--detach <name> ...] [--set <key>=<value> ...] [--plan <digest>] [--downgrade] [--dry-run]
                               upgrade a templated factory: its file wants --to, and the daemon merges
                               the template's change into its tree once each conflict is resolved;
                               with --set and no --to, a change of its settings alone, at the
                               version applied; --add-on attaches an add-on, or moves it to the
                               version read, and --detach takes one off, with no --to either; each
                               is filed with the --plan --dry-run printed for it; --rename
                               gives a workflow block another name, --accept and --decline take up
                               or leave out a start a workflow suggests; a factory
                               made from no template takes add-ons the same way; --dry-run
                               previews the merge, each conflict with its sides, and writes nothing
                               reads with --dry-run; asked every time without it
                               each tool's words: tools.md#factory_upgrade
                               on the port: factory_upgrade
  nemia factory resolve <name> <conflict> --ours|--theirs|--both|--file <path>
                               choose for one conflict of a templated factory's upgrade or switch: your
                               tree, the template (none: drop the file), both where the preview offers
                               it (the rewording inside the side that kept it), or the text of a file; once
                               each conflict of a workflow, an agent, a skill, a hire or the rules and
                               instruction has one, that object is proposed as they compose it, to
                               approve (nemia proposals approve <p> -n <name>); a carried file stays
                               a choice; the daemon merges once each has one and each proposal applied
                               each tool's words: tools.md#factory_resolve
                               on the port: factory_resolve
  nemia factory trust <name>
                               trust a factory's places for the harnesses its steps run on, so each
                               place's own settings apply to them
                               each tool's words: tools.md#factory_trust
                               on the port: factory_trust
  nemia template export <folder> --from <repo> [--factory <name>]
                               write a template from a repository and a factory, and say where each
                               part came from
                               CLI only: it reads and writes folders of the machine it is typed on
  nemia template pack <folder> [--out <file>]
                               pack a template's folder that passes its check into one archive, and print
                               the digest of its content
                               CLI only: it reads and writes folders of the machine it is typed on
  nemia template unpack <archive> <dir>
                               write the folder a template's archive holds at <dir>/<name>, each file's
                               bytes and mode as packed
                               CLI only: it reads and writes folders of the machine it is typed on
  nemia cancel <runId>
                               cancel a run: stop what it has in flight, and file nothing more
                               each tool's words: tools.md#cancel
                               on the port: cancel
  nemia prune [<runId> ...] [--unmerged] [--artifacts] [--yes] | --strays [--yes]
                               free the space runs that are over hold: their worktrees, removed
                               through git, and nothing else — each run's record, branches and
                               files are kept, and it stays on nemia get runs, nemia decide and the board,
                               marked pruned. --artifacts removes its files too (runs/<id>/
                               artifacts/: screenshots, logs), of a run whose worktrees are
                               already gone as well; its record and branches are still kept.
                               Lists what it would remove, with its size, and removes it on
                               --yes, or on y at the prompt. With no run, every run. Refused
                               while a run is not over, owes a hand-off, is a folder run, or has
                               a worktree held, on no branch, or with changes no commit has;
                               and a finished run not merged unless --unmerged, with --artifacts
                               as without: its files are what a person reads to decide it.
                               A retry, a round, an approval or a merge brings a pruned run's
                               worktree back from its branch, without the files git ignores; with
                               --artifacts, nothing more of it can run.
                               A pruned run keeps what it froze, which goes only once the run is
                               deleted (nemia delete runs) and no other run names it.
                               --strays, alone, lists the files no run, card or proposal names:
                               each with the date Nemia removes it, or none where it waits on your
                               word, as after its database is put back from an older copy. Those
                               listed that wait are then removed. A folder that holds a git
                               repository is left for you to remove.
                               each tool's words: tools.md#prune
                               on the port: prune
  nemia pause-timeout [<d>]
                               the store's pause timeout: how long nemia pause, nemia service restart and
                               nemia upgrade give each tool call in flight to end before it is cut; bare,
                               the timeout in force (10m by default); given one, sets it: digits and s, m
                               or h, from 1s to 23h, as 90s, 10m or 2h. nemia pause --timeout <d> gives one
                               pause a timeout of its own
                               each tool's words: tools.md#pause-timeout
                               on the port: pause-timeout
  nemia retention <factory> [--succeeded-days <n>] [--failed-days <n>] [--transcripts-days <n>] [--dry-run]
                               how long the finished runs of a factory keep their work folders,
                               worktrees and transcripts, and set it: days from 0, never to keep them,
                               or server to follow the server. With no clock it changes none and says
                               what holds, who set it and what is past it already. --dry-run says that
                               of the days given. Only you set them
                               reads with --dry-run; asked every time without it
                               each tool's words: tools.md#retention
                               on the port: retention
  nemia policy confirm <agent> <id> --words '<words>'
                               put in force a rule the agent proposed, or the default again, as its
                               words read: from then on, at auto, the answer it names is given unasked
                               where it holds. Refused once the rule reads otherwise. Your first confirm
                               keeps the default beside it. Asked of you every time
                               each tool's words: tools.md#policy_confirm
                               on the port: policy_confirm
  nemia policy rm <agent> <id>
                               take a rule out of force, the default among them: what it allowed is
                               asked of you again. Asked of you every time
                               each tool's words: tools.md#policy_rm
                               on the port: policy_rm
  nemia service install [--env KEY=VALUE ...] [--size auto] [--bind <addr> [--public]] [--name <name>] [--take-over <pid>]
                               install the daemon as a login service: a systemd user unit on Linux,
                               a launchd agent on macOS. It runs the api of this checkout with this
                               node, WF_ROOT and PATH, and each --env, written once; it restarts on
                               failure and starts at login. Started now unless another daemon holds
                               the store; --take-over <pid> pauses the store, waits for the calls
                               in flight of its sessions, stops that pid and starts the service
                               (checks and jobs run on, as nemia service restart --help says).
                               --size auto: the sessions at once and each one's memory limit and
                               request, read off this machine with room for a heavy check
                               (WF_MAX_CONCURRENT, WF_MEMORY_LIMIT, WF_MEMORY_REQUEST;
                               no memory one on macOS), each but one --env
                               gives; the floor kept, WF_MEMORY_RESERVED, is its default (an eighth
                               of the machine, 1 GiB at least). On systemd it also writes
                               <name>-sessions.slice, its MemoryMax at the machine less that floor,
                               and points WF_CGROUP_PARENT at it, so the sessions together are
                               held to what the machine allocates (none written where --env gives
                               WF_CGROUP_PARENT: a line names its set-property). --bind <addr>: the
                               address the daemon listens on (NEMIA_BIND), and the store marked
                               exposed (WF_EXPOSED=1), so every caller presents a token: nemia
                               pairings approve and nemia open hand out the first. A public or
                               wildcard address is refused unless --public acknowledges it
                               (NEMIA_BIND_PUBLIC=1); nemia service addresses lists this machine's.
                               --name: the service name (nemia; required for a store that is not
                               the default)
                               CLI only: it runs or measures the daemon itself, which a call of the port already goes through
  nemia service uninstall [--name <name>]
                               stop the login service, disable it and remove its file and the
                               sessions' slice --size auto wrote; a daemon started by hand is left
                               alone
                               CLI only: it runs or measures the daemon itself, which a call of the port already goes through
  nemia service restart [--name <name>] [--timeout <d>]
                               restart the service's daemon on the code it runs: pause the store, give
                               the daemon's sessions up to the timeout to end their tool calls
                               (--timeout <d>, else nemia pause-timeout, 10m by default), stop it (up to
                               90s, and until the unit has ended its process), start the service (up to
                               60s), and resume once the new daemon has completed its first pass;
                               refused, naming the log, when that pass fails, and naming the command
                               that starts the service when it is not running.
                               Jobs and checks run on and are not
                               waited for; each session parks and resumes as the same try. Each wait is
                               said on stderr as it waits. A pause a person put stands; the restart's
                               own ends with the command: killed, the next pass of the daemon lifts it.
                               Starts the service where nothing ticks; a daemon started by hand is
                               named with --take-over's line
                               CLI only: it runs or measures the daemon itself, which a call of the port already goes through
  nemia upgrade [<tag>] [--repo <path>] [--name <name>] [--timeout <d>]
                               on an archive install, download the tag's archive (the newest where
                               none is named), check it against its SHA256SUMS and run its nemia
                               version, into the store's releases/<tag>; on a release built from a
                               repository, build the tag from a clean export into releases/<tag>:
                               npm ci, npm run build and npm run release:check there, on a trial
                               store; then point releases/current at it and restart the daemon onto
                               it where the login service runs the pointer: jobs run on, and the
                               daemon's sessions are given up to the timeout to end their tool calls
                               (--timeout <d>, else nemia pause-timeout), park, and resume as the same try on
                               the new release; then say each piece the new release reads missing
                               that a run waits on, and each of the machine and its service, with
                               its fix, or that none of those is. A tag built already is switched
                               to without a rebuild, so an older tag rolls back. --repo:
                               the repository the tag is in (the running release's source);
                               --name: the service (nemia). Then it removes each release that is
                               not current, not among the two newest, and that no session or
                               running nemia runs on, the folder of each build whose upgrade died,
                               and each build log older than 30 days, as the daemon does every five
                               minutes. A tag older than the oldest release that can read the store
                               (store.json) is refused before anything is fetched or built. It
                               upgrades this machine's install, whatever the context: the server a
                               context names is upgraded from here with nemia server upgrade [<tag>],
                               through its api (not nemia service, this machine's login unit)
                               each tool's words: tools.md#upgrade
                               on the port: upgrade
  nemia frontmatter rewrite [<folder>...] [--check]
                               rewrite as YAML each markdown file's frontmatter still in the former
                               line form, under the folders given or the store's own. --check: write
                               nothing, and exit 1 where a rewrite is due
                               CLI only: it reads and writes folders of the machine it is typed on
  nemia apply -f <file|-> [-n <namespace>] [--no-trust] [--dry-run]
                               write the objects a file holds whole, each as the api serves its kind;
                               --dry-run checks the file and writes nothing (nemia apply --help)
                               reads with --dry-run; asked every time without it
                               each tool's words: tools.md#apply
                               on the port: apply
  nemia delete <resource>[/<name>] [<name>] [-n <namespace>]
                               remove one object of a resource the api serves, by its name; a run is
                               forgotten whole, with every step's tries (nemia delete --help)
                               each tool's words: tools.md#delete
                               on the port: delete
  nemia programs restart <factory> <program>
                               start a factory's program again: the one that runs is stopped, and a new one
                               starts within seconds of its end, with the values its Secrets hold then. One that
                               is down starts too. What it printed before goes: read nemia programs log first.
                               One factories share starts again for all of them, so it takes a role over every one
                               each tool's words: tools.md#programs_restart
                               on the port: programs_restart
  nemia factory move <name> --to <context> [--from <context>] [--volume <name>=<url|path> ...] [--cards follow|stay]
                               move a factory to the store another context names: its file, its tree's
                               edits and its unstarted cards; its volumes given there, left
                               untrusted; the source kept until nemia delete factories/<name>. Over MCP it is
                               two tools: factory_export on the server it leaves, whose link gives the file,
                               then upload_link and factory_import on the server it goes to
                               each tool's words: tools.md#factory_export, tools.md#factory_import
                               on the port: factory_export, factory_import
  nemia skills use <name> --gets <every-run|one-repository|named> [--repository <volume>] --factory <factory>
                               say who gets a skill in a factory: every-run, one-repository (with
                               --repository <volume>, for a skill no repository stores) or named, which only
                               a step or an agent that names it gets. A library or Nemia's own skill is
                               added to the factory's list by it; a skill of its folders is there already
                               on the port: through apply
  nemia skills drop <name> --factory <factory>
                               forget a factory's row of a skill: an added skill leaves its list, and a
                               skill of its folders goes back to its starting value
                               on the port: through delete
  nemia library add <Agent|McpServer> <name> --factory <factory>
                               add an item of the library to a factory, which resolves it from then on.
                               A local MCP server is added at the version the library holds now: add it
                               again to take a newer one
                               on the port: through apply
  nemia library rm <Agent|McpServer> <name> --factory <factory>
                               take an add off a factory: the item stays in the library
                               on the port: through delete
  nemia bind <role> <user> (--factory <factory> | --all-factories) [--expires <when> | --off]
                               hand a role to a user in a factory, or take it back with --off: the user
                               joins or leaves the RoleBinding named as the role is, and whoever else it
                               names stays. --all-factories hands over a role of the store in every
                               factory, those made later too, by the ClusterRoleBinding of that name.
                               Only someone who holds the role may, and it holds at once, for a gate
                               that already waits too. --expires 8h, 2d, YYYY-MM-DD or YYYY-MM-DDTHH:MM
                               ends it by itself then; with none it lasts until taken back, and typed
                               again it takes the end given now
                               on the port: through apply
  nemia edit <resource>[/<name>] [<name>] [-n <namespace>]
                               open one object in your editor, and apply what you leave in it (nemia edit --help)
                               CLI only: it opens a session or an editor on the person's machine
  nemia server upgrade [<tag> | --back]
                               upgrade the server the context in use names, through its api, or take it back a release
                               CLI only: it upgrades the server a context names; the port's `upgrade` tool upgrades the server it is on
```

## Answers what waits

Each answers what waits on the person. Bring the matter first, with the `bring-what-waits` skill, then run the verb they choose, at a shell with their words as `--message`, or its tool on the port with them as its message: its prompt is their decision, asked once. `retry` asks only of a step that waits on the person, or with `--budget`.

```text
  nemia retry <runId> [<step>] [--continue | --fresh | --model <m> | --recheck [--check <name>] | --round] [--answer <n>=<letter>]... [--message "<answer>"] [--own | --word-of <user>] [--budget <amount>] | <runId> <step> --off | <runId> [<step>] --round --off
                               try a step waiting on you again, once, on the next tick:
                               --continue (default) continues its session, told what happened;
                               --fresh a new session on its branch; --model <m> the same, on m;
                               --recheck runs its check again, and files no session;
                               --check <name>, with --recheck: that refused check alone, the others kept;
                               --round: once more — a loop out of rounds goes round again, once,
                               the step it loops to continued, then a new reviewer; the step is the
                               one that closes the loop, left out where the run has one loop;
                               --message "<answer>" goes into the try's brief, as ## Your answer:
                               for a step that signed off blocked, the answer to its needs — or
                               what you have to say to any step you try again; not with --recheck
                               or --round. The next argument is the answer, whatever it starts with;
                               where the step asks questions, those you leave unanswered are named;
                               an answer that is only one of these flags' names goes as --message=<answer>;
                               --budget <amount>: for a step with a budget that waits on you, its
                               cap raised to that many dollars, above its cap and what it has cost;
                               with --round, the cap of a step of the loop over its budget;
                               --own: say that you decided it; --word-of <user>: that you pass on
                               that user's word. One or neither: with neither it reads as not said.
                               It is your statement, kept beside your name, and no proof
                               --answer <n>=<letter>: answer question n, numbered as nemia decide
                               <runId> prints them, with the option its letter names; once for each
                               question: "<n>=a,c" chooses several where it takes several,
                               "<n>=a: <words>" adds your own words, "<n>: <words>" says words
                               alone, "<n>=none" says none of its options fits; --message is
                               then the note under your answers
                               --off: take back the try asked of the step and not yet filed, or with
                               --round the round asked of its loop: the ask is set aside, never
                               deleted, and the step waits on you again
                               each tool's words: tools.md#retry
                               on the port: retry
  nemia approve <runId> [<step>] [--answer <n>=<letter>]... [--budget <step>=<amount>]... [--accept <node>/<name>]... [--decline <node>/<name>]... [--accept-file <path>]... [--decline-file <path>=<words>]... [--message "<words>"] [--own | --word-of <user>] | <runId> <step> --off
                               let a step waiting at its gate hand on: what waits on it is filed on
                               the next tick, and every step after the gate is handed your words
                               under ## Approved. A step that asks questions is not approved until each
                               has its --answer, whatever --message says, and nothing recommended is
                               taken for you: nemia decide <runId> prints what it asks.
                               To send it back instead, with what to change:
                               nemia retry <runId> <step> --message "<objection>"
                               Of a loop out of rounds — the step that closes it, or the run alone
                               where it has one loop — enough: the loop ends on your words, with its
                               findings open, --message "<why>" required. What waits on the looping
                               step is filed as if it had said again: false, and every step after
                               the loop is handed your words and those findings, under the heading
                               of a loop ended as it stands.
                               To go round once more instead: nemia retry <runId> [<step>] --round
                               --own: say that you decided it; --word-of <user>: that you pass on
                               that user's word. One or neither: with neither it reads as not said.
                               It is your statement, kept beside your name, and no proof
                               --answer <n>=<letter>: answer question n, numbered as nemia decide
                               <runId> prints them, with the option its letter names; once for each
                               question: "<n>=a,c" chooses several where it takes several,
                               "<n>=a: <words>" adds your own words, "<n>: <words>" says words
                               alone, "<n>=none" says none of its options fits; --message is
                               then the note under your answers
                               --budget <step>=<amount>: the cap of a step after the gate, in
                               dollars, over what the step proposed for it; once for each step.
                               Your approval makes the budgets the step proposed the caps of the
                               steps after the gate, and auto never approves unasked a cap above
                               a step's own budget
                               --accept <node>/<name>: say yes to one change that widens access, listed
                               at the gate (nemia decide lists them): a bare approve is refused while
                               one waits, and only a person accepts it; once for each.
                               --decline <node>/<name>: say no to one change listed at the gate (nemia
                               decide lists them), by the node that applies it and its name; once for
                               each. Every change not declined stands as a yes; declining all of them
                               still approves the step.
                               --accept-file <path>: say yes to one file a gate lists (nemia decide
                               lists them), once for each; then every listed file needs an answer.
                               With no file named, approving is a yes to every file listed.
                               --decline-file <path>=<words>: say no to one file, with what is wrong;
                               once for each, the words of --message where it has none. Any no
                               approves nothing: the work goes back to the step that made it, and the
                               files you accepted are not asked again until their content changes.
                               It may name a file the gate shows as not accepted, too, and does so
                               even where the gate held nothing, until the step after it is done.
                               A step may ask you to wait on other work: approving it while a wait is
                               open holds the run until that work succeeds, as nemia hold --until
                               does; the changes you accepted are filed at once. nemia hold <runId>
                               --off lets it go on now.
                               --off: take back the approval of a step that stands approved while
                               nothing it approved has been filed — an ending waiting on the base
                               branch, held, or not yet ticked. The step waits at its gate again, and
                               the hold that approval put is lifted with it.
                               Of a loop ended as it stands, while nothing waiting on its step is
                               filed: that acceptance taken back, and the loop waits on you again
                               each tool's words: tools.md#approve
                               on the port: approve
```
