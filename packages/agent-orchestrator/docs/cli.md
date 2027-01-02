# Commands

<!-- Generated from the CLI's help by `node packages/agent-orchestrator/test/cli-reference.ts`. Do not edit by hand: change a verb's help, then run the command. -->

## nemia access

Switch what a factory does with a call no role grants.

Flags: `--dry-run`

```text wrap
nemia access <factory> <record|refuse> [--dry-run]
  switch what a factory does with a call no role grants: record, which
  answers it and keeps it among the ungranted calls (every factory starts
  there), or refuse, which answers it 403. --dry-run writes nothing and
  lists each call that would now be refused, by agent, step or program, so
  a rule can be proposed for it first. Only you switch it
```

## nemia admit

A call's admission.

Flags: `--auto`

```text wrap
nemia admit [--auto <agent>]
  a call's admission: the call a session is about to make, on stdin, answered
  ask where it answers what waits on you;
  --auto: let through an answer the agent's
  rules you confirmed allow in the run as it stands (nemia policy <agent>)
```

## nemia agents card

An agent in the shape of an A2A Agent Card, JSON on stdout and nothing else — every field the protocol marks REQUIRED but supportedInterfaces, which is left out because nothing here serves an agent over A2A.

Flags: `--repo`, `--from`

```text wrap
nemia agents card <name> [--repo .] [--from repo|user|builtin]
  an agent in the shape of an A2A Agent Card, JSON on stdout and
  nothing else — every field the protocol marks REQUIRED but
  supportedInterfaces, which is left out because nothing here serves an
  agent over A2A. The card describes; it is not an address
```

## nemia agents custom

Your custom instructions for an agent.

Flags: `--file`, `--repo`, `--clear`

```text wrap
nemia agents custom <name> [--file <path>|-] [--clear] [--repo .]
  your custom instructions for an agent: words you add to it without
  rewriting it, kept in <store>/custom-instructions/<name>.md and told
  after its instructions. Bare, prints them; --file writes them (- for
  stdin); --clear removes them. Words only: a frontmatter block is
  refused. A run keeps the words it was started with; nemia, the
  store's own agent, is told them in her open session
```

## nemia agents run

An agent of the user library tried on a short brief, in a folder of its own, capped at $1.

Flags: `--brief`

```text wrap
nemia agents run user <name> --brief <words>
  an agent of the user library tried on a short brief, in a folder of its own,
  capped at $1
```

## nemia agents sources

The agent files the store knows of, to copy into the store's library.

Flags: `--path`

```text wrap
nemia agents sources [--path <folder>]
  the agent files the store knows of, to copy into the store's library:
  each repository's, the library's, and those of a --path <folder>
```

## nemia apply

Write the objects a file holds whole, each as the api serves its kind.

Flags: `-f` or `--filename`, `-n` or `--namespace`, `--no-trust`, `--dry-run`

```text wrap
nemia apply -f <file|-> [-n <namespace>] [--no-trust] [--dry-run]

Write the objects a file holds, each as the api serves its kind: made where it is missing, written where the file changes it, left
alone where it does not. The file is YAML or JSON: one object, a stream of documents, or a List (nemia get -o yaml prints one).
Each prints <plural>/<name> created, configured or unchanged.
An object printed without its files' content, as a list prints one, is refused: read it whole first (nemia get <resource> <name> -o yaml).
Where the content is meant to be gone, leave status out of the file.

  -f, --filename <file|->      the file to read, - for stdin
  -n, --namespace <namespace>  the namespace (a factory) of an object whose file names none; default where neither does
  --no-trust                   leave a writable Volume it makes untrusted, as the harness asks (nemia factory trust <factory> trusts it later)
  --dry-run                    check every object as its write would, and write nothing: each prints (dry run), or the refusal its write gets
```

## nemia approve

Let a step waiting at its gate hand on.

Flags: `--answer`, `--budget`, `--accept`, `--decline`, `--accept-file`, `--decline-file`, `--message`, `--own`, `--word-of`, `--off`

```text wrap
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
```

## nemia assign

Say who has a run in hand.

Flags: `--to`, `--why`, `--for`, `--off`

```text wrap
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
```

## nemia audit

The writes the api recorded, newest first.

Flags: `--user`, `--since`, `--since-time`, `--limit`

```text wrap
nemia audit [--user <name>] [--since <duration>] [--since-time <time>] [--limit <n>]
  the writes the api recorded, newest first: who made each, when, the
  endpoint, what it was aimed at, how it was answered and its take-back
  where one exists. --user keeps one user's writes, --since 12h (s, m,
  h or d) or --since-time <ISO time> keeps the writes after a time.
  Reads are not recorded, and nor are the writes of nemia --local.
  A factory's files changed outside Nemia are listed too, with what
  changed; --user leaves them out, since nothing says who made them
```

## nemia auth can-i

Whether you may do a call, why, and where you may not, the roles that would allow it.

Flags: `-n` or `--namespace`, `-A` or `--all-namespaces`, `--json`

```text wrap
nemia auth can-i <verb> <resource>[/<sub-resource>] [<name>] [-n <factory> | -A] [--json]
  whether you may do a call, why, and where you may not, the roles that
  would allow it. Said in the words of a role rule, as create runs/approve
  or get cards; -n names the factory (default without it), -A asks for
  every factory. A gate that names a role needs two: create runs/approve
  and create gates/answer <role>. A dry run is answered as its write.
  Exits 0 for yes and 1 for no. The call itself can still refuse for its
  own reasons
```

## nemia auth whoami

The user you are, as the api knows you.

```text wrap
nemia auth whoami
  the user you are, as the api knows you: your name and groups
```

## nemia bare

Whether sessions run inside a wall that keeps them from the rest of your files.

Flags: `--why`

```text wrap
nemia bare [allow [--why "<words>"] | off]
  whether sessions run inside a wall that keeps them from the rest of your
  files; bare, says how this machine stands and what to install where it
  cannot make one. No session starts on such a machine until it can, or
  until you allow it here:
  allow: every session of this store may run with no wall, on a machine
  that cannot make one; one that can still walls them all; --why: the
  reason, kept beside your name
  off: take it back; a session at work ends as it would have
  a person's alone: refused to an agent's session, whatever its roles
```

## nemia bind

Hand a role to a user in a factory, or take it back with `--off`.

Flags: `--factory`, `--all-factories`, `--expires`, `--off`

```text wrap
nemia bind <role> <user> (--factory <factory> | --all-factories) [--expires <when> | --off]
  hand a role to a user in a factory, or take it back with --off: the user
  joins or leaves the RoleBinding named as the role is, and whoever else it
  names stays. --all-factories hands over a role of the store in every
  factory, those made later too, by the ClusterRoleBinding of that name.
  Only someone who holds the role may, and it holds at once, for a gate
  that already waits too. --expires 8h, 2d, YYYY-MM-DD or YYYY-MM-DDTHH:MM
  ends it by itself then; with none it lasts until taken back, and typed
  again it takes the end given now
```

## nemia cancel

Cancel a run.

```text wrap
nemia cancel <runId>
  cancel a run: stop what it has in flight, and file nothing more
```

## nemia catalogs add

A catalog added.

Flags: `--ref`, `--name`, `--trust`

```text wrap
nemia catalogs add <source> [--ref <ref>] [--name <name>] [--trust <trust>]
  a catalog added: a repository read for its items, a Claude Code plugin
  marketplace or a repository of skills. The source is owner/repo on GitHub,
  a git URL, or the absolute path of a git repository on this machine.
  It starts unreviewed unless you say --trust official, trusted or unreviewed
```

## nemia catalogs trust

The trust label of a catalog set to official, trusted or unreviewed.

```text wrap
nemia catalogs trust <name> <trust>
  the trust label of a catalog set to official, trusted or unreviewed. It is
  shown on the catalog and on each skill installed from it. A factory upgrade
  that takes code to run from an unreviewed catalog is filed by a person alone
```

## nemia catalogs update

A catalog's repository read again at the tip of its ref.

```text wrap
nemia catalogs update <name>
  a catalog's repository read again at the tip of its ref: its items are
  listed again and its trust label kept
```

## nemia channel

Push the feed's events into an open session as they happen.

Flags: `-l`, `-n`, `--cursor-file`

```text wrap
nemia channel [-l <selector>]... [-n <namespace>] [--cursor-file <path>]
  push the feed's events into an open session as they happen (nemia channel --help)
```

## nemia check-output

What a step's try's check printed, its latest try or `--try` \<n\>, the check named by `--check` \<name\> where the step has several.

Flags: `--try`, `--check`, `--stderr`, `--from`, `--before`, `--limit`, `--last`, `--match`

```text wrap
nemia check-output <runId> <step> [--try <n>] [--check <name>] [--stderr] [--from <n> | --before <n>] [--limit <n>] [--last <n>] [--match <text>]
  what a step's try's check printed, its latest try or --try <n>, the check
  named by --check <name> where the step has several:
  stdout whole, or --stderr; --from <n> or --before <n> with --limit <n>,
  or --last <n>: one page; --match <text>: the lines containing it, any
  case, numbered
```

## nemia claude-token rm

Remove your subscription token file.

```text wrap
nemia claude-token rm
  remove your subscription token file; the daemon keeps the token it
  loaded until its next start
```

## nemia claude-token set

Keep your subscription token, the one claude setup-token prints, in the store's claude-token file, readable by you alone (0600).

```text wrap
nemia claude-token set
  keep your subscription token, the one claude setup-token prints, in the
  store's claude-token file, readable by you alone (0600): typed at the
  terminal without being shown, or piped in (nemia claude-token set <
  token.txt). The daemon loads it into CLAUDE_CODE_OAUTH_TOKEN where that
  is unset, at its next start: nemia service restart. Never printed
```

## nemia claude-token status

Whether your subscription token is kept, its file and its mode, when it was set and the days left of its year, warned of a month before it ends.

```text wrap
nemia claude-token status
  whether your subscription token is kept, its file and its mode, when it
  was set and the days left of its year, warned of a month before it ends:
  never the token
```

## nemia condition

Write a condition a check of the step waits on (condition: \<name\> in its checks:).

Flags: `--status`, `--message`, `--try`, `--reason`, `--subject`, `--link`, `--unblock`, `--remedies`

```text wrap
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
```

## nemia config

The servers this client knows, each a context, and the one in use.

Flags: `--server`, `--token-file`, `--context`

```text wrap
nemia config use-context <name>          use the context <name> (local: this machine’s store)
nemia config set-context <name> --server <url> --token-file <file>
                                         add or change a context: a remote daemon and your token for it
nemia config set-context local --token-file <file>
                                         keep your token for this machine’s own daemon, over the store’s credential
nemia config get-contexts                list the contexts, the one in use marked *
nemia config current-context             say the context a command uses now
nemia config headers [--context <name>]  print the Authorization header a harness sends (Claude Code’s headersHelper)
```

## nemia copy

Copy a builtin item into the person's library, by its name.

Flags: `-n` or `--namespace`, `--file`, `--keep`

```text wrap
nemia copy <resource>/<name> [--file <path> [--keep <file>...]]

Copy an item into your library, by the name it takes there: `nemia copy skills/<name>` copies a builtin skill, recording its digest so a
later change is flagged; `nemia copy agents/<name> --file <path>` copies an agent from a file on the daemon's machine (`nemia agents sources`
lists them), keeping each `--keep <file>` as it is. `nemia explain <resource>` says what a resource takes.

  -n, --namespace <namespace>  taken as every verb on one object takes it; a copy lands in your library, which is in no namespace
```

## nemia daemon

The store's daemon, started where none ticks it (as any command that ticks starts it, unless NEMIA\_DAEMON\_START=off).

Flags: `--include`, `--last`, `--json`

```text wrap
nemia daemon [--include <parts>] [--last <n>] [--json]
  the store's daemon, started where none ticks it (as any command that
  ticks starts it, unless NEMIA_DAEMON_START=off): its state, its pid and
  the url the api serves at, from its lease. --include <parts>: also the
  quota (quota), the run slots (ceilings) and the recent passes (passes),
  comma-separated; --last <n>: the last n passes. --json: the whole answer
```

## nemia daemon log

The daemon's log, its last lines by default, wherever it is kept.

Flags: `--before`, `--from`, `--limit`

```text wrap
nemia daemon log [--before <position> | --from <position>] [--limit <n>]
  the daemon's log, its last lines by default, wherever it is kept; --before or
  --from <position>: the lines before or after a page, as that page says it;
  --limit <n>: that many
```

## nemia decide

What the run produced, and the choice it leaves you.

Flags: `--sensitive`

```text wrap
nemia decide <runId> [--sensitive <globs>]

What the run produced, and the choice it leaves you, as the api reads it (GET /api/runs/<runId>/decision):
what it waits on, or the branches it touched, the diffs --sensitive asks for in full, what each
step consumed, the skills its sessions loaded and the skills the brief names that none did, where each branch stands against the base, the collisions with other runs, the
questions each step waiting on you asks, numbered as --answer <n>=<letter> names them, and the
commands left to you, numbered. At a terminal it asks which to run: a nemia command runs as you would
type it, its placeholders asked first; a git command is printed and never run.

--sensitive <globs>: the files whose diffs are shown in full, comma-separated globs; none is without it.

A step's closeout is `nemia step <runId> <step>`; its steps and waits, `nemia get runs <runId>`.
```

## nemia delete

Remove one object of a resource the api serves, by its name.

Flags: `-n` or `--namespace`, `--products`, `--cancel-runs`, `--delete-branches`, `--force-unmerged`

```text wrap
nemia delete <resource>/<name> [<name>...] [-n <namespace>] [--products keep|delete] [--cancel-runs] [--delete-branches [--force-unmerged]]

Remove objects of a resource the api serves, by their names: a card dropped without starting it, a subscription taken away, a factory's
volume, schedule, trigger, hire or MCP server taken back, a library agent, skill or workflow removed, a factory removed with its
runs, instruction and rules, a run forgotten whole. `nemia explain <resource>` says what a resource takes.

  -n, --namespace <namespace>  the namespace (a factory) the object is in; where none is typed, the one it is read in by its name
  --products keep|delete       runs and factories: what becomes of the files the steps produced. Where it is left out, a run's go with
                               it and a factory's are kept; the products' list says a kept file's owner is removed
                               (status.owner=removed)
  --cancel-runs                factories only: cancel its runs that are not finished first; without it, one refuses the delete
  --delete-branches            runs only: delete the run's branches merged into its base too
  --force-unmerged             runs only, beside --delete-branches: delete the unmerged ones too, with their work
```

## nemia doctor

Every piece this server needs before a run.

Flags: `--json`

```text wrap
nemia doctor [--json]
  every piece this server needs before a run: each harness installed and
  signed in, the service and its linger, the bind, the machine, the git
  identity, each factory's workflows' and repository's needs, a factory, a
  newer release — each in place or missing, with the command or fix that
  puts it there. --json: the whole read
```

## nemia doctor carry

Install, at this release's pins, each harness the store has activated or a release of it carries.

```text wrap
nemia doctor carry
  install, at this release's pins, each harness the store has activated
  or a release of it carries: what nemia upgrade runs of the new release
  before it switches
```

## nemia doctor fix

Start a need's fix on this server, as nemia doctor lists it.

Flags: `--factory`, `--workflow`, `--index`, `--answer`, `--detach`

```text wrap
nemia doctor fix <need> [--factory <factory> [--workflow <workflow>]] [--index <n>] [--answer <name>=<value>]... [--detach]
  start a need's fix on this server, as nemia doctor lists it: a place's
  or a harness's need by its name, a workflow's with its --factory and
  --workflow, a repository's with its --factory alone; --index picks
  among its fixes, --answer gives each answer it asks. Follows what it
  prints to its end, a code it shows set apart; --detach starts it and
  returns
```

## nemia download

Write out a file a step of a run left, by the name nemia get products gives it.

Flags: `--out`

```text wrap
nemia download <product> [--out <path>]
  write out a file a step of a run left, by the name nemia get products
  gives it: to --out, or to a file of its own name where the command is typed;
  a file that is there already is never written over
```

## nemia edit

Open one object in your editor, and apply what you leave in it.

Flags: `-n` or `--namespace`

```text wrap
nemia edit <resource>/<name> [-n <namespace>]

Open one object, as `nemia get <resource>/<name> -o yaml` prints it, in your editor ($VISUAL, else $EDITOR, else vi), and apply what you
leave in it at the version you read, as `nemia apply -f` does: a change another made in the meantime is refused, and a file left as it was
writes nothing. `nemia explain <resource>` says what a resource takes.

  -n, --namespace <namespace>  the namespace (a factory) the object is in; where none is typed, the one it is read in by its name
```

## nemia exec

Run one shell line in a folder of the run, behind the wall the run's checks run behind.

Flags: `--workdir`, `--timeout`, `--start-timeout`, `--memory-request`, `--secret`

```text wrap
nemia exec <runId> [--workdir <folder>] [--timeout <seconds>] [--start-timeout <seconds>] [--memory-request <quantity>] [--secret <VAR>=<secret>/<key>]... <command line>
  run one shell line in a folder of the run, behind the wall the run's checks run behind: it
  writes that folder and a cache of its own, reaches the network, and has no sign-in and an
  empty home. What it prints comes as it prints it, each stream on its own. For a person, and
  for a program of the run's factory that a role allows (create on runs/exec): a program runs
  on the host, so it never runs a branch's code itself.
  --workdir: the repository's own folder, a worktree of the run, or one of its repository cut
  elsewhere; left out, the run's first workspace. In the repository's own folder it only reads the
  repository's history: a line that commits runs in a worktree
  --timeout: the seconds it may run before it is ended; left out, as long as a check may
  --start-timeout: the seconds it may wait to start while the machine has no room: past them it
  is taken back, never run, and what it waited for is said; left out, as long as it takes. It
  goes ahead of every session that has not started, whenever it was asked
  --memory-request: the memory it asks of the machine, which it waits for (1Gi); left out, what a
  check asks (WF_CHECK_MEMORY_REQUEST)
  --secret: a variable the line is given the value of a key of a Secret of the run's factory as
  (GITHUB_TOKEN=github/token), as often as there are. A person names any key, a program only those
  its own env names. The code it runs is the run's branch's, and holds the value: give a token
  with few rights
  It exits with the line's own code, 75 when it was not started in its --start-timeout, 124 when
  it was ended past its time, and 125 when it did not run to an end otherwise: refused, the
  daemon out of reach, stopped or killed.
  Interrupted, it stops the line.
```

## nemia explain

What a resource the api serves is, and each of its fields.

```text wrap
nemia explain <resource>[.<field>]...

Say what a resource the api serves is: its kind, version, scope and verbs, and its fields, each with its type and what it means; or
one field and the fields under it (nemia explain card.spec.from). The resources are those discovery lists (GET /api).
```

## nemia factory add

File a factory.

Flags: `--template`, `--volume`, `--set`, `--no-trust`, `--plan`, `--dry-run`

```text wrap
nemia get factories
nemia factory add <name> [--template <name|folder|archive>] [--volume <path|url>:ro|:rw ...] [--set <key>=<value> ...] [--no-trust]
nemia factory adopt <name> --template <name|folder|archive> [--set <key>=<value> ...] --dry-run
nemia factory adopt <name> --template <name|folder|archive> [--set <key>=<value> ...] --plan <digest>
nemia factory upgrade <name> --to <x.y.z> [--template <name|folder|archive>] --dry-run
nemia factory upgrade <name> --to <x.y.z> [--template <name|folder|archive>] [--downgrade]
nemia factory upgrade <name> --set <key>=<value> ... --dry-run
nemia factory resolve <name> <conflict> --ours|--theirs|--both|--file <path>
nemia get mcpservers -n <factory>
nemia get factories <name> -o yaml            (a factory, whole; change it with nemia apply -f, take it back with nemia delete factories/<name>)
nemia get volumes|hires|schedules|triggers|mcpservers -n <factory>   (its parts; write each with nemia apply -f, take it back with nemia delete)
nemia factory words <name> [--rules <path>|- | --clear-rules | --instruction <path>|- | --clear-instruction | --path <path> | --store | --clear-place]
nemia factory trust <name>

A factory is a named grouping in the store: ${WF_ROOT:-~/.agent-workflows}/factories/, one <name>.json per
factory, naming its volumes — the folders and repositories it reaches, its writable ones those its work is
on — the workflows it offers and the agents it hires into their steps:

    { "volumes": [{ "path": "/home/me/code/app", "readOnly": false }, { "path": "/home/me/notes", "readOnly": true }],
      "workflows": ["build"], "hires": { "build/implement": "implementer" }, "instruction": { "path": "docs/NEMIA.md" } }

  nemia get factories lists the default factory first — every run and card that names no factory; it is no file,
                 and is read, never written — then each factory by name.
  nemia factory add files a factory: its name a lowercase slug (letters, digits, dashes; 40 at most), and its
                 volumes, none or several, --volume <path|url>:ro|:rw each, a directory written as an
                 absolute path or a git URL Nemia clones, named once: a writable one is a git repository the
                 factory works on. Volumes are added and removed after too (nemia apply -f volume.yaml). Each
                 writable volume is then trusted for every harness that keeps a trust of a folder, so the
                 place's own settings apply to the sessions of its steps: the place, what the
                 trust grants and how to take it back are printed, and nothing for a place already trusted.
                 --no-trust files the factory and trusts nothing. A trust that could not be given never
                 refuses the add: the line says why, and what repairs it.
  nemia factory add --template files a factory made from a template that passes its check (nemia template lint), its
                 settings given with --set, typed as nemia.yaml declares them, a default filling one not
                 given. Its record names the template; the daemon renders the template into
                 factories/<name>/applied/, read-only, and seeds factories/<name>/tree/ from it once — the
                 workflows, agents, skills, wiring (factory.json) and NEMIA.md the factory runs from, yours to
                 change after — and writes the factory's status, kept in the store: the version, the digest and the
                 conditions Applied and ConflictsPending. Its instruct writes the
                 tree, and nemia apply writes a workflow, an agent or a skill into it with -n <name>. Its places
                 are trusted as a factory filed with volumes is, unless --no-trust.
  nemia factory adopt takes a factory you made by hand over by a template, in place (nemia factory adopt --help). On
                 such a factory, nemia factory adopt --dry-run previews the takeover and prints the digest --plan takes.
  nemia factory upgrade --dry-run previews an upgrade of a templated factory to --to: the template, at its place or at --template,
                 rendered at that version with the factory's settings and merged three ways — the base, your
                 tree, the render — each file whole first, factory.json by key, a step's frontmatter by key and
                 its body by line; what merges cleanly, and each conflict with its sides. It writes nothing.
  nemia factory upgrade writes --to, and --template and --set where given, into the factory's file, and nothing else:
                 the daemon merges on its next pass once each conflict has a choice (ConflictsPending in its status); a
                 run in flight keeps its frozen folders. With no --to, a --set changes settings alone.
                 Refused: a template at another version than --to, the version applied with nothing to change or its
                 template changed under it, a lower one without --downgrade, a --set without the --plan --dry-run printed for it.
  nemia factory resolve writes your choice for one conflict, by the address nemia factory upgrade --dry-run names: --ours keeps
                 your tree's side, --theirs the template's, --file <path> the text of a file; --both, where the preview
                 offers it, puts the line one side reworded in place of the old one inside the side that kept it, and
                 prints the text that makes: read it, since the two may contradict each other. Kept for the merge
                 under way in factories/<name>/resolutions.json. A conflict in a text file directly in a workflow's
                 folder is resolved by a proposal of that workflow: once each of its conflicts has a choice, the
                 folder they compose is proposed, and the daemon merges it once you approve it
                 (nemia proposals approve <p> -n <name>); decline it to choose again.
  nemia factory words prints the factory's rules and its instruction, and writes one part a call. The rules:
                 --rules <path> (- for stdin) writes them, --clear-rules removes them: words told to every agent hired into it, after its custom
                 instructions and before the step's own note, kept by the store in factories/<name>/RULES.md
                 beside its file (in its tree, for a factory made from a template), never in a repository.
                 Words only: a frontmatter block is refused. Read once at nemia start and frozen with the
                 run's steps, so a run in flight keeps the rules it was started with. A step on a remote
                 agent is not told them.
                 The instruction is what Nemia, who operates the factory, is to know of it, read by her and told to no
                 step. It is NEMIA.md in its first folder — its first writable volume — unless its record names
                 another path there (--path <path>, relative, never climbing out), or the store (--store), in
                 factories/<name>/NEMIA.md beside its folder; --clear-place goes back to NEMIA.md. The text the
                 store keeps is written with --instruction <path> (- for stdin) or removed with --clear-instruction:
                 only while the factory keeps its instruction in the store. A file in a folder is edited there.
  nemia factory trust trusts a factory's places again, as nemia factory add does: for a factory filed before
                 places were trusted, one filed with --no-trust, or a trust taken back since.

nemia start --factory <name> starts a run in a factory, of a workflow attached to it: each step its hires fill runs
as its agent, and the start is refused while a step names no agent and is hired none, or names its own agent
and is hired one too. Every run is started in a factory: with no --factory, in the one whose writable volume
holds --repo or the directory nemia start is typed in, and refused where none or two do. A factory with no
writable volume starts a workflow whose steps work in folders, and is refused one whose steps work on a
repository (nemia apply a volume with a :rw path). A card names its own, by its
factory: line or --factory. The default factory holds the history of runs and cards that named none, and an
agent's try; no start names it.

Refused by name, and nothing written: a name that is not a slug, the name default, an add with a --repo, or a
--volume with no mark or that is neither a directory nor a git URL Nemia clones, an add of a name already filed, a trust of a
name with no factory, rules or an instruction of the default factory, rules that are blank or open with a
frontmatter block, two of --path, --store and --clear, a --path that is empty, absolute or climbs out of the folder, and an instruct
of an instruction kept in a folder or of blank words. An apply of a factory that is not filed is refused, naming nemia factory add, and
so is an apply of a factory whose hires or volumes differ from the served ones, naming the apply of a Hire or a Volume. A start in a
factory of a workflow it has not attached is refused, naming the apply of the factory.
```

## nemia factory adopt

Take a hand-made factory over by a template, in place.

Flags: `--template`, `--set`, `--plan`, `--dry-run`

```text wrap
nemia factory adopt <name> --template <name|folder|archive> [--set <key>=<value> ...] --dry-run
nemia factory adopt <name> --template <name|folder|archive> [--set <key>=<value> ...] --plan <digest>

nemia factory adopt takes a factory you made by hand over by a template, in place. With --dry-run it
previews the takeover and writes nothing: it prints the plan and the digest --plan takes. Then
nemia factory adopt <name> --template <name|folder|archive> [--set ...] --plan <digest> carries the
digest the preview printed, and a plan that changed since — the factory's file, the template, its version,
its settings or its render — is refused. It writes the render into factories/<name>/applied/
and tree/, then names the template in the factory's file: the tree's workflows, hires and
revisions policy are read from then on, the file's own left in it, unread. Its name,
repositories, schedules, instruction, cards, runs and stats stay, and so does each setting it holds
that the template or a workflow it will offer declares, --set winning: the preview names those it
drops. A run in flight keeps the workflow frozen on its record. The store's RULES.md is no longer read: the preview prints the
nemia factory words --rules line that writes it into the tree. Refused: a factory made from a template
already (upgrade it), a card filed and not started or a schedule naming a workflow the
template does not offer, and a base or tree already there that is not the render. The preview lists what the
template installs; one with a role that sets the factory's Secrets is taken over only by a person.

```

## nemia factory commands

The commands a factory's steps run, its checks among them, as YAML.

Flags: `--json`

```text wrap
nemia factory commands <factory> [--json]
  the commands a factory's steps run, its checks among them, as YAML;
  --json: as JSON
```

## nemia factory home

Open your own session in a factory's home, as a step's starts.

Flags: `--claude-md`

```text wrap
nemia factory home <factory> [<repo>] [--claude-md on|off]
  open your own session in a factory's home, as a step's starts:
  its CLAUDE.md, skills and settings, rendered read-only on this
  machine, the repository (this folder by default) added beside it,
  with the MCP servers the factory records, but one a Secret is for
```

## nemia factory move

Move a factory to the store another context names.

Flags: `--to`, `--from`, `--volume`, `--cards`

```text wrap
nemia factory move <name> --to <context> [--from <context>] [--volume <name>=<url|path> ...] [--cards follow|stay]
  move a factory to the store another context names: its file, its tree's
  edits and its unstarted cards; its volumes given there, left
  untrusted; the source kept until nemia delete factories/<name>. Over MCP it is
  two tools: factory_export on the server it leaves, whose link gives the file,
  then upload_link and factory_import on the server it goes to
```

## nemia factory permissions

The permission rules of a factory's settings files, each with where it comes from and which sessions read it, and what each step of its workflows can reach, as YAML.

Flags: `--json`

```text wrap
nemia factory permissions <factory> [--json]
  the permission rules of a factory's settings files, each with where it comes from
  and which sessions read it, and what each step of its workflows can reach, as YAML;
  --json: as JSON
```

## nemia factory resolve

Choose for one conflict of a templated factory's upgrade or switch.

Flags: `--ours`, `--theirs`, `--both`, `--file`

```text wrap
nemia factory resolve <name> <conflict> --ours|--theirs|--both|--file <path>
  choose for one conflict of a templated factory's upgrade or switch: your
  tree, the template (none: drop the file), both where the preview offers
  it (the rewording inside the side that kept it), or the text of a file; once
  each conflict of a workflow, an agent, a skill, a hire or the rules and
  instruction has one, that object is proposed as they compose it, to
  approve (nemia proposals approve <p> -n <name>); a carried file stays
  a choice; the daemon merges once each has one and each proposal applied
```

## nemia factory search

The lines of a factory's own workflows, agents and skills that match \<pattern\>, each by its object, its step or file and its line, as an edit of nemia propose names them.

Flags: `--fixed`, `--ignore-case`, `--kind`, `--limit`, `--continue`

```text wrap
nemia factory search <factory> <pattern> [--fixed] [--ignore-case] [--kind <kind>] [--limit <n>] [--continue <token>]
  the lines of a factory's own workflows, agents and skills that match <pattern>,
  each by its object, its step or file and its line, as an edit of nemia propose
  names them; the pattern is JavaScript's regular expression, or with --fixed the
  text itself; --ignore-case: any case; --kind Workflow|Agent|Skill: that kind alone
```

## nemia factory secret set

A key of a factory's Secret set, or replaced, to what stdin holds, one trailing line break left out.

```text wrap
nemia factory secret set <factory> <secret> <key> < <file>
  a key of a factory's Secret set, or replaced, to what stdin holds, one
  trailing line break left out: printf %s "$TOKEN" | nemia factory secret
  set <factory> <secret> <key>. No command reads it back; what waited for
  it starts, and a program that runs takes it at nemia programs restart. A
  server, a step, a check or a program names it in its env as
  { valueFrom: { secretKeyRef: { name, key } } }
```

## nemia factory secret unset

A key of a factory's Secret removed with its value.

```text wrap
nemia factory secret unset <factory> <secret> <key>
  a key of a factory's Secret removed with its value; what names it waits
  until it is set again
```

## nemia factory server sign-in

Where the sign-in of a factory's MCP server stands, as YAML.

Flags: `--json`

```text wrap
nemia factory server sign-in <factory> <server> [--json]
  where the sign-in of a factory's MCP server stands, as YAML;
  --json: as JSON
```

## nemia factory settings

The settings a factory declares, each with its value, its default and what reads it, as YAML.

Flags: `--json`

```text wrap
nemia factory settings <factory> [--json]
  the settings a factory declares, each with its value, its default and what reads it,
  as YAML;
  --json: as JSON
```

## nemia factory trust

Trust a factory's places for the harnesses its steps run on, so each place's own settings apply to them.

```text wrap
nemia factory trust <name>
  trust a factory's places for the harnesses its steps run on, so each
  place's own settings apply to them
```

## nemia factory upgrade

Upgrade a templated factory.

Flags: `--to`, `--template`, `--add-on`, `--block`, `--rename`, `--accept`, `--decline`, `--detach`, `--set`, `--plan`, `--downgrade`, `--dry-run`

```text wrap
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
```

## nemia factory words

A factory's rules and instruction.

Flags: `--rules`, `--clear-rules`, `--instruction`, `--clear-instruction`, `--path`, `--store`, `--clear-place`

```text wrap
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
```

## nemia frontmatter rewrite

Rewrite as YAML each markdown file's frontmatter still in the former line form, under the folders given or the store's own.

Flags: `--check`

```text wrap
nemia frontmatter rewrite [<folder>...] [--check]
  rewrite as YAML each markdown file's frontmatter still in the former
  line form, under the folders given or the store's own. --check: write
  nothing, and exit 1 where a rewrite is due
```

## nemia get

The objects of a resource the api serves, or one by its name.

Flags: `-n` or `--namespace`, `-A` or `--all-namespaces`, `-l` or `--selector`, `--field-selector`, `--keys`, `--include`, `-o` or `--output`, `--show-labels`, `-L` or `--label-columns`, `-w` or `--watch`, `--output-watch-events`, `--all`, `--search`, `--phase`, `--sort`, `--limit`, `--continue`

```text wrap
nemia get <resource>[/<name>] [<name>] [-n <namespace> | -A] [-l <selector>]... [--field-selector <term>] [-o json|yaml|name|wide] [--show-labels] [-L <key>]... [--keys <names>] [--include <part>] [-w [--output-watch-events]]

Read the objects of a resource the api serves, or one by its name. The resources are those `nemia explain` names.

  -n, --namespace <namespace>  the namespace (a factory) to read in; default where none is typed
  -A, --all-namespaces         list across every namespace, where the api lists the kind across all; for skills, agents,
                               mcpservers and workflows, the store's library, in no namespace
  -w, --watch                  after the list, follow the api's watch of it and print each change as it comes, until the stream
                               ends (exit 3, a code of its own, where kubectl exits 0) or a signal stops it (128 and its number)
      --output-watch-events    with -w and -o json or yaml, print each change as {type, object}, which tells a removal from a change
  -l, --selector <selector>    a label selector (team=core), given again for another, of which one must take an object
      --field-selector <term>  runs: those in one state or outcome (status.state!=finished); products: those of one run, step
                               or state, of a run deleted since (status.owner=removed) or of a deleted factory
                               (spec.factory=<factory>), the terms joined by commas (spec.run=<run>,status.state=kept)
  -o, --output <format>        json, yaml (each read back by nemia apply -f), name or wide (every column); a table where none is typed. A one-object -o name asks for its metadata alone
      --show-labels            a table with the labels of each object
  -L, --label-columns <key>    a table with a column of that label, given again for another

  nemia get runs [<run>] prints the pause, the runs with the steps and what waits on you, the schedules and the daemon's line;
  nemia get runs <run> prints the run a step a line. One run by its name only:
      --keys <names>           those keys of the run alone, comma-separated, a list read through to each item, as YAML or
                               with -o json: status.phase,status.steps.check
  nemia get factories <name> prints the factory a line. One factory by its name only:
      --include settings       the factory with each setting it declares and what reads it, as YAML or with -o json
      --include storage        what its runs hold on the disk, and the largest of them, as YAML or with -o json
  nemia get products prints the files the steps of runs left, a page, newest first, and what they all come to. It has no
  watch: ask it again. nemia download <product> writes one out, nemia delete products/<product> removes one.
  nemia get cards prints the cards in play, a page, and how to start, queue or drop one. Cards, and the last two products too:
      --all                    every card, those whose run ended too
      --search <words>         the cards whose idea holds the words
      --phase <phase>          the cards in one phase
      --sort <order>           newest, oldest or name
      --limit <n>              the page's size
      --continue <token>       the next page, as the last page's last line names it
```

## nemia hold

File nothing more of a run until other runs succeed, as `--after` would have.

Flags: `--until`, `--why`, `--by`, `--off`

```text wrap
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
```

## nemia inbox add

Park an idea as a card in the inbox, named from its first line.

Flags: `--workflow`, `--factory`, `--label`, `--after`, `--file`

```text wrap
nemia get cards [--all] [--search <words>] [--phase <phase>] [--sort newest|oldest|name] [--limit <n>] [--continue <token>]
nemia get cards -l <key>=<value>... [--all] [--show-labels] [-L <key>]...
nemia inbox add "<idea>"|<file> [--workflow <name>] [--factory <name>] [--after <card>]... [--label <key=value>]... [--file <path>]...
nemia inbox queue <name> [--workflow <w>] [--off]

An inbox is cards before they are started, each a row of the store's database. A Markdown file put in the store's inbox/
folder is no card and is not read: nemia inbox add <file> files it. A card is a plan's card with two differences — its keys
optional, and its after: names cards, not steps:

    ---
    workflow: dev              # what runs it, by name, chosen at start when the card does not say
    queued: 2026-09-16T10:00:00.000Z   # when it was queued to start on its own: nemia inbox queue writes it
    gate: review               # the step whose closeout waits for nemia approve in the run it starts
    factory: acme              # the factory it is started in (nemia factory add --help); required to start
    from: add-cache-a1b2       # runs its run is handed as context, comma-separated: read, never waited on
    after: add-a-cache-k2q9    # cards it waits on, comma-separated: queued and started once each has succeeded
    labels: { team: core }     # a person's labels: what -l selects it by, copied to the run it starts
    ---
    Cache the engine's views between passes.

A card names its factory and its workflow, never a repository: its run works on the repository the factory's
wiring names for the workflow, else on its only one (nemia edit factories/<factory>).
An old card's repo: is retired: it still reads and lists, and no start reads it.

A card that names cards in its after: waits on them: no trigger queues it and the tick starts none of it until
each has succeeded — its own run, or, for a card a run passed its work on to (a workflow node's card, nemia inbox
resend), that card's. nemia get cards says waiting on <card>, at the card its work stands at, and its state; a wait
only a person can release (a card the store does not know, a cycle, a run ended without succeeding or a start refused) says
needs you, with the fix: nemia inbox resend <card>, nemia release <run> for the run it waits on, nemia edit cards/<name> to change after:, or nemia start
<name>, which starts it all the same and says which cards had not succeeded.

  nemia get cards   lists a page of the cards still in play (--limit <n> sets its size; the last line names the --continue
                 token of the next page; --search keeps the cards whose title or name hold every word, --phase those in
                 a phase, --sort orders them by when they were filed or by name): its name, the first line of its body, its workflow when set,
                 and started as <runId>, <phase> for a card a run's record says it was started as, the phase
                 its run is in now (waiting on you where it waits on a person): a started card stays in the inbox,
                 and is not started again. A card whose run ended (succeeded, failed, stopped, cancelled) is listed
                 with --all. An entry that does not read as a card is listed with why. -l keeps the cards whose keys match
                 (key=v, key!=v, "key in (a,b)", "key notin (a,b)", key), over its labels, workflow and factory,
                 given again for another; --show-labels adds its labels to its line, -L <key> that key's value.
  nemia inbox add   files an idea, text or a file, named with the slug a run id makes of its first line, suffix and
                 all; --workflow and --factory write the keys, over a file's own; --after <card> writes after:,
                 once per card it waits on; --label key=value (or
                 key-) edits its labels:, over a file's own and what the runs of its from: agree on;
                 --file <path> uploads a file the card then carries, once per file.
  nemia inbox queue marks a card to start on its own: each pass, once every run has been advanced and a run slot is
                 free (WF_MAX_RUNS; always, with no cap), the tick starts the oldest queued card, one per pass, on its
                 workflow:, in its factory:, on the repository its wiring names for the workflow (a card of no factory
                 on the directory nemia up runs in). --workflow writes the key too; --off, or nemia delete cards/<name>, takes the
                 card back. nemia get cards says queued and its place; a start the package refused is said there and on nemia
                 up's line, and the card is not tried again until it is edited or queued again, or its factory's wiring
                 names it another repository; a start that failed otherwise is said once, and tried again on the next
                 pass.
  nemia delete cards/<name>  drops a card without starting it. A name with no card says so, and which cards there are.

Refused by name: a key a card does not have, a key set to nothing, a queued: that is not a time or is on a card
with no workflow:, a gate: naming more than one step or saying true, a factory: that is not a factory's name, an after: naming a card twice or itself — and,
at start, a gate: naming no step of the workflow, a card that names no factory and is started with no --factory,
never one taken from its folder, a factory: the store does not have, default, one that does not offer the workflow
or names it no repository — an add with no idea, with --repo or a repo: line, with a workflow that is a path or one
its factory does not attach, and a name that would leave the folder; and a queue of a name with no card, of a card with no workflow and no --workflow, of one
already queued, of one a run was started from, and of one that names no factory, or default; a from: naming a run the store does not have, or one twice.
```

## nemia inbox attach

Upload files and attach them to a card no run was started from, each under its own name.

```text wrap
nemia inbox attach <name> <path>...
  upload files and attach them to a card no run was started from,
  each under its own name: every run started from it takes them
```

## nemia inbox detach

Take files off a card no run was started from, by their names in the card, as nemia inbox files lists them.

```text wrap
nemia inbox detach <name> <file>...
  take files off a card no run was started from, by their names
  in the card, as nemia inbox files lists them
```

## nemia inbox files

List the files a card carries.

Flags: `--get`, `--out`

```text wrap
nemia inbox files <name> [--get <file> [--out <path>]]
  list the files a card carries; --get writes one of them out,
  to --out or to a file of its own name where the command is typed.
  Over MCP, get of the card lists each file and its id in status.files, and
  inbox_files answers a link to the one whose id it is given, never its bytes
```

## nemia inbox queue

Mark a card to start on its own.

Flags: `--workflow`, `--off`

```text wrap
nemia inbox queue <name> [--workflow <w>] [--off]
  mark a card to start on its own: the tick starts the oldest queued
  card once a run slot is free; --off takes the mark back
```

## nemia inbox resend

Send a started card on.

Flags: `--workflow`

```text wrap
nemia inbox resend <name> [--workflow <w>]
  send a started card on: file it again as <run>-resent, handed its run,
  queued on --workflow or, with none, for its factory's card triggers;
  the run it came from is cancelled when it waits on you
```

## nemia label

Edit a run's or a card's labels.

Flags: `-n` or `--namespace`, `--overwrite`

```text wrap
nemia label <resource>/<name> <key=value|key->... [--overwrite] [-n <namespace>]

Edit the labels of a run or a card: key=value sets a key, key- removes it; changing a value takes --overwrite. `nemia get -l` selects by
them, and the run a card starts is created with them.

      --overwrite              change a value the label already has
  -n, --namespace <namespace>  the namespace (a factory) the object is in; where none is typed, the one it is read in by its name
```

## nemia library add

Add an item of the library to a factory, which resolves it from then on.

Flags: `--factory`

```text wrap
nemia library add <Agent|McpServer> <name> --factory <factory>
  add an item of the library to a factory, which resolves it from then on.
  A local MCP server is added at the version the library holds now: add it
  again to take a newer one
```

## nemia library rm

Take an add off a factory.

Flags: `--factory`

```text wrap
nemia library rm <Agent|McpServer> <name> --factory <factory>
  take an add off a factory: the item stays in the library
```

## nemia logs

A step's session output, its last \<n\> lines with `--tail`.

Flags: `--tail`

```text wrap
nemia logs <runId> <step> [--tail <n>]
  a step's session output, its last <n> lines with --tail
```

## nemia memory

What Nemia keeps of the store.

```text wrap
nemia memory [<fact>]
  what Nemia keeps of the store: bare, her facts' names; given one, its
  words. Read only: her session alone writes them
```

## nemia open

Open the board in this machine's browser, signed in.

Flags: `--base`, `--no-browser`

```text wrap
nemia open [--base <url>] [--no-browser]
  open the board in this machine's browser, signed in: a first-visit link
  is minted (a token of yours, named board-<day>) and opened, under
  localhost on this machine, or the server a remote context names. Where
  no browser can be opened the link is printed, to open once within ten
  minutes; --base <url> mints it under the name you reach the board by;
  --no-browser opens nothing and prints the link, once, to open elsewhere
```

## nemia pair

Pair this machine with the server at \<url\>, as a context of its config.

Flags: `--context`, `--name`

```text wrap
nemia pair <url> [--context <name>] [--name <client>]
  pair this machine with the server at <url>, as a context of its config
```

## nemia pairings approve

Approve the pairing whose code a client shows (XXXX-XXXX, in either case, the dash left out or not).

```text wrap
nemia pairings approve <code>
  approve the pairing whose code a client shows (XXXX-XXXX, in either
  case, the dash left out or not): the client's next ask claims a token
  of yours minted then, named after it; nemia token rm <name> revokes it
```

## nemia pairings ls

The pairings the store keeps, newest first.

```text wrap
nemia pairings ls
  the pairings the store keeps, newest first: the client that asked, and
  whether it waits for your approval, is approved, was claimed or lapsed.
  Never a code: approve the one the client shows with nemia pairings approve
```

## nemia pause

Pause the store.

Flags: `--why`, `--by`, `--timeout`, `--now`, `--yes`

```text wrap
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
```

## nemia pause-timeout

The store's pause timeout.

```text wrap
nemia pause-timeout [<d>]
  the store's pause timeout: how long nemia pause, nemia service restart and
  nemia upgrade give each tool call in flight to end before it is cut; bare,
  the timeout in force (10m by default); given one, sets it: digits and s, m
  or h, from 1s to 23h, as 90s, 10m or 2h. nemia pause --timeout <d> gives one
  pause a timeout of its own
```

## nemia plugins add

A plugin of a marketplace catalog installed into your library.

```text wrap
nemia plugins add <plugin>@<catalog>
  a plugin of a marketplace catalog installed into your library: its skills and
  the MCP servers the library takes, each pinned at one commit with its origin.
  A server that is an npm package is recorded at one exact version, the current
  one where the plugin names none, and its environment as written, for whoever
  reads your library. Its hooks, commands, agents, language servers and the rest
  are not installed, and each is named with its reason. Add the catalog first
  with nemia catalogs add <source>
```

## nemia plugins update

An installed plugin updated to what its catalog holds now (move the catalog with nemia catalogs update), part by part.

Flags: `--dry-run`, `--discard-edits`

```text wrap
nemia plugins update [<plugin>@<catalog>] [--dry-run] [--discard-edits]
  an installed plugin updated to what its catalog holds now (move the catalog
  with nemia catalogs update), part by part. A part you edited is kept, and the
  update refused, unless you add --discard-edits. --dry-run says what each part
  would do and writes nothing, as does an update with no id, for every plugin
```

## nemia policy

The agent's rules at auto.

```text wrap
nemia policy <agent>
  the agent's rules at auto: the answers it may give unasked, in force once
  you confirm them, and what it proposed from your custom instruction,
  with the words the machinery cannot hold, kept as guidance
```

## nemia policy confirm

Put in force a rule the agent proposed, or the default again, as its words read.

Flags: `--words`

```text wrap
nemia policy confirm <agent> <id> --words '<words>'
  put in force a rule the agent proposed, or the default again, as its
  words read: from then on, at auto, the answer it names is given unasked
  where it holds. Refused once the rule reads otherwise. Your first confirm
  keeps the default beside it. Asked of you every time
```

## nemia policy propose

The agent's proposal.

Flags: `--file`

```text wrap
nemia policy propose <agent> --file <path>|-
  the agent's proposal: rules from your custom instruction, as JSON,
  with the words the machinery cannot hold kept as guidance; none is in
  force until you confirm it (nemia policy confirm)
```

## nemia policy reach

Which steps at their gate the agent's rules in force could ever approve unasked, in a factory or a run.

Flags: `--factory`, `--run`

```text wrap
nemia policy reach <agent> (--factory <name> | --run <runId>)
  which steps at their gate the agent's rules in force could ever approve
  unasked, in a factory or a run: why each other rule cannot (a step approved
  before it runs has done nothing to recommend or check; one with no check
  never passed one), what keeps a rule from a run now, and the rules that would
```

## nemia policy rm

Take a rule out of force, the default among them.

```text wrap
nemia policy rm <agent> <id>
  take a rule out of force, the default among them: what it allowed is
  asked of you again. Asked of you every time
```

## nemia programs log

What a factory's program printed, its last lines by default.

Flags: `--attempt`, `--before`, `--from`, `--limit`

```text wrap
nemia programs log <factory> <program> [--attempt <n> | --before <position> | --from <position>] [--limit <n>]
  what a factory's program printed, its last lines by default; --before or --from
  <position>: the lines before or after a page, as that page says it;
  --attempt <n>: the last lines of an earlier start; --limit <n>: that many
```

## nemia programs restart

Start a factory's program again.

```text wrap
nemia programs restart <factory> <program>
  start a factory's program again: the one that runs is stopped, and a new one
  starts within seconds of its end, with the values its Secrets hold then. One that
  is down starts too. What it printed before goes: read nemia programs log first.
  One factories share starts again for all of them, so it takes a role over every one
```

## nemia proposals approve

Approve a waiting proposal, where your roles grant it.

Flags: `-n` or `--namespace`, `--own`, `--word-of`

```text wrap
nemia proposals approve <name> [-n <factory>] [--own | --word-of <user>]
  approve a waiting proposal, where your roles grant it: it applies
  once approved, or once its run has succeeded. Prints its name, its phase
  and whether it widens access; nemia get proposals -n <factory> lists them.
  --own: say that you decided it; --word-of <user>: that you pass on
  that user's word. One or neither: with neither it reads as not said.
  It is your statement, kept beside your name, and no proof
```

## nemia proposals decline

Decline a waiting proposal, where your roles grant it.

Flags: `-n` or `--namespace`, `--message`, `--own`, `--word-of`

```text wrap
nemia proposals decline <name> [-n <factory>] [--message <words>] [--own | --word-of <user>]
  decline a waiting proposal, where your roles grant it: nothing of it is
  applied, and who declined it is recorded, with why where --message says
  it, which its proposer reads on it and on the feed. Prints its name and
  its phase.
  --own: say that you decided it; --word-of <user>: that you pass on
  that user's word. One or neither: with neither it reads as not said.
  It is your statement, kept beside your name, and no proof
```

## nemia propose

Propose the objects a file holds to a factory, for a person to approve.

Flags: `-f` or `--filename`, `-n` or `--namespace`, `--at`, `--title`, `--body`, `--objects`, `--undo`, `--dry-run`

```text wrap
nemia propose -f <file|-> --title <line> [-n <factory>] [--at approval|run-end] [--body <text>] [--dry-run]
nemia propose --objects '<json>' --title <line> [-n <factory>] [--at approval|run-end] [--body <text>] [--dry-run]
nemia propose --undo <proposal> [-n <factory>] [--title <line>] [--body <text>]

Propose a change of a factory's definitions — workflows, agents, skills, hires, MCP servers, the factory — for the person (or an agent
whose roles let it) to approve. The file is read as nemia apply -f reads it; each object is sent at the resourceVersion served
now where the file says none, and made where none is served. To change a few lines of a workflow, an agent or a skill, an object may
carry edits in place of its spec: each names a step or a file (neither: the definition's page), the old text, which must stand there
once, and the new; nemia factory search finds the lines. With --undo, propose the objects back as they stood before the proposal
named applied, and the removal of each it made. Prints the proposal's name, its phase, whether it widens access, and the line that approves it.

  -f, --filename <file|->      the file to read, - for stdin
  -n, --namespace <factory>    the factory proposed in; else the one the file names; default where neither does
      --at <when>              approval (the default): applied once approved; run-end: once the proposing run has succeeded
      --title <line>           what the proposal changes, in one line of 120 characters at most (needed, but with --undo)
      --body <text>            why, in your words, as Markdown, shown beside the change
      --objects '<json>'       the objects themselves, as JSON or YAML on one line, for a session that writes no file
      --undo <proposal>        propose undoing a proposal that applied
      --dry-run                check the proposal as filing it would, and file nothing; not with --undo

    kind: Workflow
    metadata: { name: build }
    edits:
      - { step: review, old: 'skills: look', new: 'skills: look, shadcn' }
```

## nemia prune

Free the space runs that are over hold.

Flags: `--unmerged`, `--artifacts`, `--strays`, `--yes`

```text wrap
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
```

## nemia record

A run's record and what is kept beside it, as YAML.

Flags: `--include`, `--json`

```text wrap
nemia record <runId> [--include <parts>] [--json]
  a run's record and what is kept beside it, as YAML; --include <parts>,
  comma-separated: record (the default), lines (the decide and refresh lines,
  each step's, the card it came from), concluded (what a run started with
  --from <runId> would be handed of it), timeline (where its time went: each
  round, the run in total, each step's tries) and changed (the files and lines
  each branch of its result changed, merged or not); --json: as JSON
```

## nemia refresh

Take the new revisions.

Flags: `--base`, `--message`, `--off`

```text wrap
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
```

## nemia release

Let go every run that waits on this one — `--after`, hold `--until` and a card's after.

```text wrap
nemia release <runId>
  let go every run that waits on this one — --after, hold --until and a
  card's after: alike — as if it had succeeded. For a run that will not
  succeed on its own: one that failed or was cancelled and whose work you
  merged by hand. Written once, never taken back. Refused of a run
  that has already succeeded or been released.
```

## nemia repo files

The files of a factory's repository.

Flags: `--match`, `--ref`, `--run`, `--limit`, `--continue`

```text wrap
nemia repo files <factory> <volume> [<path>] [--match <glob>] [--ref <ref> | --run <runId>] [--limit <n>] [--continue <token>]
  the files of a factory's repository: one folder's, the root's by default, or
  with --match <glob> every file it names (src/**/*.ts); at the base branch, or
  at --ref <branch, tag or commit> or --run <runId>, a run's branch
```

## nemia repo lines

The lines of one file of a factory's repository, at the base branch, `--ref` or `--run`.

Flags: `--ref`, `--run`, `--from`, `--limit`

```text wrap
nemia repo lines <factory> <volume> <file> [--ref <ref> | --run <runId>] [--from <n>] [--limit <n>]
  the lines of one file of a factory's repository, at the base branch, --ref or
  --run; --from <n>: from that line; --limit <n>: that many
```

## nemia repo log

The commits of a factory's repository, the latest first, those that touched \<path\> alone where one is given.

Flags: `--ref`, `--run`, `--limit`, `--continue`

```text wrap
nemia repo log <factory> <volume> [<path>] [--ref <ref> | --run <runId>] [--limit <n>] [--continue <token>]
  the commits of a factory's repository, the latest first, those that touched
  <path> alone where one is given; back from the base branch, --ref or --run
```

## nemia repo search

The lines of a factory's repository that match \<pattern\>, as path:line:text, at the base branch, `--ref` or `--run`.

Flags: `--fixed`, `--ignore-case`, `--match`, `--ref`, `--run`, `--limit`, `--continue`

```text wrap
nemia repo search <factory> <volume> <pattern> [--fixed] [--ignore-case] [--match <glob>] [--ref <ref> | --run <runId>] [--limit <n>] [--continue <token>]
  the lines of a factory's repository that match <pattern>, as path:line:text, at
  the base branch, --ref or --run; the pattern is git's extended regular
  expression (no \d, no lookaround), or with --fixed the text itself;
  --ignore-case: any case; --match <glob>: only the files it names
```

## nemia resend

Send a run that no card started on.

Flags: `--workflow`

```text wrap
nemia resend <runId> [--workflow <w>]
  send a run that no card started on: file its brief as <run>-resent, handed
  the run, queued on --workflow or, with none, for its factory's card triggers;
  the run is cancelled when it waits on you. A run a card started: nemia inbox resend
```

## nemia resume

Resume the store.

```text wrap
nemia resume
  resume the store: each session parked goes on as the same try, and the
  next pass files what waits
```

## nemia retention

How long the finished runs of a factory keep their work folders, worktrees and transcripts, and set it.

Flags: `--succeeded-days`, `--failed-days`, `--transcripts-days`, `--dry-run`

```text wrap
nemia retention <factory> [--succeeded-days <n>] [--failed-days <n>] [--transcripts-days <n>] [--dry-run]
  how long the finished runs of a factory keep their work folders,
  worktrees and transcripts, and set it: days from 0, never to keep them,
  or server to follow the server. With no clock it changes none and says
  what holds, who set it and what is past it already. --dry-run says that
  of the days given. Only you set them
```

## nemia retry

Try a step waiting on you again, once, on the next tick.

Flags: `--continue`, `--fresh`, `--recheck`, `--model`, `--check`, `--round`, `--off`, `--message`, `--answer`, `--own`, `--word-of`, `--budget`

```text wrap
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
```

## nemia route

Route a condition by hand.

```text wrap
nemia route <runId> <condition> <route>
  route a condition by hand: the next tick takes your route over the
  condition's own answer, for the try it is on, and files the nodes
  that route starts in its routes. Refused once a node after it is filed or sent:
  nemia cancel <runId>, and start again.
```

## nemia say

Tell a step's running session something, through its harness.

```text wrap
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
```

## nemia series

The system's series over a range.

Flags: `--range`, `--json`

```text wrap
nemia series [--range 24h|7d|30d|all] [--json]
  the system's series over a range: a pass's time and its phases, its
  journal reads, the runs in the store, the sessions queued and admitted
  and the longest wait, the load, and the quota used. --range: 24h (a
  point a minute, the default), 7d or 30d (an hour), all (a day);
  --json: the whole answer
```

## nemia server

The server's release, folders and progress.

Flags: `--include`, `--json`

```text wrap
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
```

## nemia server scan

Size, in the background, what Nemia's work fills outside the store.

Flags: `--stop`, `--json`

```text wrap
nemia server scan [--stop] [--json]
  size, in the background, what Nemia's work fills outside the store: each
  factory's volumes there, the runtime's own store where it is apart, and the
  command line's cache. It reads names and sizes, and writes nothing there. Your
  home folder is never walked whole, and a harness's own folder (~/.claude) only
  where a factory mounts it. One runs at a time, and typed again it says where
  that one is; nemia server --include scan follows it, and says what the last
  whole one found. --stop: stop the one that runs, and keep what the last whole
  one found; as YAML, --json: as JSON
```

## nemia server upgrade

Upgrade the server the context in use names, through its api, or take it back a release.

Flags: `--back`

```text wrap
nemia server upgrade [<tag> | --back]
  upgrade the server the context in use names, through its api, or take it back a release
```

## nemia service addresses

This machine's addresses, loopback first, one a line.

Flags: `--json`

```text wrap
nemia service addresses [--json]
  this machine's addresses, loopback first, one a line: the address, its
  interface and its kind (loopback, private, shared, link-local,
  unique-local, public), so --bind takes a private one; --json prints
  {"addresses":[{"address","interface","family","kind"}]}
```

## nemia service install

Install the daemon as a login service.

Flags: `--env`, `--size`, `--bind`, `--public`, `--name`, `--take-over`

```text wrap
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
```

## nemia service restart

Restart the service's daemon on the code it runs.

Flags: `--name`, `--timeout`

```text wrap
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
```

## nemia service status

The login service and the lease.

Flags: `--name`

```text wrap
nemia service status [--name <name>]
  the login service and the lease: whether it is installed and runs,
  the checkout it runs, who holds the store, and lingering
```

## nemia service uninstall

Stop the login service, disable it and remove its file and the sessions' slice `--size` auto wrote.

Flags: `--name`

```text wrap
nemia service uninstall [--name <name>]
  stop the login service, disable it and remove its file and the
  sessions' slice --size auto wrote; a daemon started by hand is left
  alone
```

## nemia skills add

A skill installed from its source into your library.

Flags: `--skill`, `--ref`, `--commit`, `--dry-run`

```text wrap
nemia skills add <source> [--skill <name>] [--ref <ref>] [--commit <commit>] [--dry-run]
  a skill installed from its source into your library: its whole folder at
  one commit, scripts and pictures too, with its license, pinned. The source
  is owner/repo on GitHub, a GitHub folder URL, a page of skills.sh
  (https://www.skills.sh/<owner>/<repo>/<skill>), a git URL, or the absolute
  path of a git repository on this machine. With --dry-run it prints the
  commit and license an install would pin and writes nothing; --commit
  refuses the install where the ref names another commit now. Use it in a factory with
  nemia skills use <name> --gets named --factory <factory>
```

## nemia skills drop

Forget a factory's row of a skill.

Flags: `--factory`

```text wrap
nemia skills drop <name> --factory <factory>
  forget a factory's row of a skill: an added skill leaves its list, and a
  skill of its folders goes back to its starting value
```

## nemia skills update

An installed skill updated to the commit its ref names now, listing the files it changed.

Flags: `--discard-edits`

```text wrap
nemia skills update [<name>] [--discard-edits]
  an installed skill updated to the commit its ref names now, listing the
  files it changed. A skill you edited is kept, and the update refused,
  unless you add --discard-edits. With no name, lists each installed skill
  and what an update would change, and writes nothing
```

## nemia skills use

Say who gets a skill in a factory.

Flags: `--gets`, `--repository`, `--factory`

```text wrap
nemia skills use <name> --gets <every-run|one-repository|named> [--repository <volume>] --factory <factory>
  say who gets a skill in a factory: every-run, one-repository (with
  --repository <volume>, for a skill no repository stores) or named, which only
  a step or an agent that names it gets. A library or Nemia's own skill is
  added to the factory's list by it; a skill of its folders is there already
```

## nemia start

Start a run of a workflow from a brief, a text, or a card of the inbox.

Flags: `--workflows`, `--repo`, `--after`, `--from`, `--input`, `--card`, `--gate`, `--model`, `--label`, `--brief`, `--factory`

```text wrap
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
```

## nemia stats

What every run in the store adds up to, by UTC day.

Flags: `--view`, `--from`, `--to`, `--by`, `--tally`, `--agent`, `--step`, `--factory`, `--workflow`, `--repo`, `-l`, `--line`, `--json`

```text wrap
nemia stats [--view <view>] [--from <day>] [--to <day>] [--by <key>] [--tally <key>] [--agent|--step|--factory|--workflow|--repo <value>] [-l <key>=<value>] [--line|--json]

The flow numbers of every run in the store, of every factory and repository: the runs finished and merged, the rounds
a loop took to its approval, the share of merged runs that merged on their first try, the cost and time of a merged
run, and per step its tries, their time and cost, its checks' verdicts and its waits at a gate. It prints tiles, the
range (--from, the first day with a fact by default, to --to, today by default) against the same number of days just before it, a row per UTC day, and a row per
step and agent. --view asks for one view instead: headline, factories (every factory side by side, with the machine), or a tab of the Stats page (overview, steps, agents,
skills, checks), printed as JSON, each against the days before it; the overview carries the Insights its fixed rules find.
--view idle says how long no session and no check was at work, all factories together and each on its own, and why: nothing queued,
waiting on a person, waiting outside (CI, a program, another run) or held (paused, or short of memory). Its share is of the time
measured, so time the daemon was down is in neither; only --factory filters it, and it is printed in words, a line per factory. A number nothing measured is
absent, "—" in words and null in JSON, never 0. A tally that counts each value of a key keeps the 10 most counted
values of each step, and says how many it left out; --tally answers one key whole, and only the whole read (--view all)
carries tallies.

  --view      what to answer: all, headline, overview, factories, steps, agents, skills, checks, idle; all by default, and only all takes --by and --tally
  --from      a day, YYYY-MM-DD in UTC: the first day counted
  --to        a day, YYYY-MM-DD in UTC: the last day counted
  --by        what the rows go by: agent, step, factory, workflow, repo
  --tally     a tally key, such as workedOut.topic: every value of it, not only the 10 most counted
  --agent     an agent's name: only the steps it fills
  --step      a step's name: only that step
  --factory   a factory's name: only its runs
  --workflow  a workflow folder's name: only its runs
  --repo      a repository's path, as a run's record names it: only its runs
  -l          the runs whose labels it takes, given again for another (-l team=core)
  --line      one line, for a recap
  --json      the whole answer, as GET /api/stats gives it
```

## nemia status

Nemia, the store's own agent.

```text wrap
nemia status
  Nemia, the store's own agent: where she is, how to reach her, and each
  binding that names her (the factory and the role). A factory she is bound
  to nothing in is left alone; edit lets her act and asks you what waits on
  you; admin lets her answer too, under the rules you confirmed
  (nemia policy <agent>). Her session stops once no binding names her
```

## nemia step

What a step's try signed off with.

Flags: `--try`, `--include`, `--keys`, `--fields`, `--body-from`, `--body-limit`, `--files-from`, `--files-limit`, `--json`

```text wrap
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
```

## nemia template export

Write a template from a repository and a factory, and say where each part came from.

Flags: `--from`, `--factory`

```text wrap
nemia template export <folder> --from <repo> [--factory <name>]
  write a template from a repository and a factory, and say where each
  part came from
```

`nemia template export --help` says more.

## nemia template lint

Check a template's or an add-on's folder or archive.

Flags: `--template`

```text wrap
nemia template lint <folder|archive> [--template <template>]
  check a template's or an add-on's folder or archive: every problem at once,
  each at its file and line
```

`nemia template lint --help` says more.

## nemia template pack

Pack a template's folder that passes its check into one archive, and print the digest of its content.

Flags: `--out`

```text wrap
nemia template pack <folder> [--out <file>]
  pack a template's folder that passes its check into one archive, and print
  the digest of its content
```

`nemia template pack --help` says more.

## nemia template unpack

Write the folder a template's archive holds at \<dir\>/\<name\>, each file's bytes and mode as packed.

```text wrap
nemia template unpack <archive> <dir>
  write the folder a template's archive holds at <dir>/<name>, each file's
  bytes and mode as packed
```

`nemia template unpack --help` says more.

## nemia tick

Run one pass of the tick.

Flags: `--stats`

```text wrap
nemia tick [--stats]
  run one pass of the tick: file what became ready — refused while a
  daemon (the api, or a nemia up) ticks the store, since it runs the same
  pass (daemon.json);
  --stats says after it what the pass cost, phase by phase
```

## nemia token add

Mint a token under a name, printed this once.

Flags: `--user`, `--expires`

```text wrap
nemia token add <name> --user <user> [--expires <when>]
  mint a token under a name, printed this once: the store keeps only its
  digest. A request presenting it, as Authorization: Bearer <token>, is
  the user --user names: owner for your own device, or another user held
  to the roles bound to it (nemia apply -f). --expires 8h, 30d, <n>h,
  <n>d, YYYY-MM-DD, YYYY-MM-DDTHH:MM or never (the default) says when it
  stops working.
  nemia token rm frees it
```

## nemia token ls

The tokens, by name.

```text wrap
nemia token ls
  the tokens, by name: the user each signs in, its roles, who minted it,
  when it was minted and when it expires. Never a token itself
```

## nemia token rm

Retire the token named \<name\>.

```text wrap
nemia token rm <name>
  retire the token named <name>: a request presenting it is refused
  from then on
```

## nemia up

The headless daemon, where no board is served.

Flags: `--stats`

```text wrap
nemia up [ms]
  the headless daemon, where no board is served: the same pass on a
  timer (4000 unless given; whole ms, 1 to 2147483647), holding the
  store. The api's process (npm start in apps/api) is the daemon where
  one is: one store takes one, and each is refused while the other
  ticks. It takes the store over once its holder's process is gone or
  it has been silent for 10 intervals, at least 15 minutes; it writes
  WF_ROOT/daemon.json — who holds it, pid, start, last pass, and a beat
  each interval;
  once a minute, a line of what its passes cost; the
  store's pause once it is put, again each time it says another thing
  (Pausing: N finishing, then Paused), and once it is resumed.
  nemia up --stats: what the last pass cost, phase by phase — read, not
  run, so it fits while a daemon holds the store; where none does,
  nemia tick --stats
```

## nemia upgrade

On an archive install, download the tag's archive (the newest where none is named), check it against its SHA256SUMS and run its nemia version, into the store's releases/\<tag\>.

Flags: `--repo`, `--name`, `--timeout`

```text wrap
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
```

## nemia version

This nemia's release, an install's tag or a checkout, and its folder.

Flags: `--json`

```text wrap
nemia version [--json]
  this nemia's release, an install's tag or a checkout, and its folder;
  the release the store's releases/current names; and the release the
  daemon runs, from its lease, and whether it promises to keep a running
  session on its files; and the sessions at work by release and harness
  version, off their records; and a newer release, where the daemon's
  release check read one. --json: the whole answer
```

## nemia views catalog

The parts a closeout's or a gate's view is drawn with, their props and whether a view may write them (a field is placed as field:\<name\>), and the shapes of x-shape, as YAML.

Flags: `--json`

```text wrap
nemia views catalog [--json]
  the parts a closeout's or a gate's view is drawn with, their props and
  whether a view may write them (a field is placed as field:<name>),
  and the shapes of x-shape, as YAML; --json: as JSON
```

## nemia views preview

A view filled before any run, as a closeout would serve it, or a step's gate (`--gate`).

Flags: `--schema`, `--view`, `--gate`, `--output`, `--json`

```text wrap
nemia views preview --schema <file> [--view <file>] [--gate] [--output <file>] [--json]
  a view filled before any run, as a closeout would serve it, or a step's
  gate (--gate): the view of --view, or Nemia's default, over the output
  of --output, or one made from the schema. Each refusal says its place
  and its fix, exit 1. One file may be -, stdin. Nothing is written
```

## nemia wait

Wait for the feed's next line `-l` takes, and print it with the cursor after it.

Flags: `-l`, `--from`, `--for`, `--dry-run`

```text wrap
nemia wait [-l <key>=<value>]... [--from <cursor>] [--for <duration>] [--dry-run]
  wait for the feed's next line -l takes, and print it with the
  cursor after it: from --from (a cursor a wait or nemia watch printed),
  else from the feed's end now. It ends on the first lines -l takes, or
  after --for (4m by default, at most 270s) with none, and prints the
  cursor either way: wait again from it and no line is lost.
  -l: as nemia watch -l takes it, given again for another; none takes
  every line. --dry-run: check these and wait for nothing: a bad one is
  refused, else the cursor the wait would start from is printed at once.
```

## nemia watch

The feed's lines, followed as the tick writes them, until ^C, and a daemon down line when nothing ticks the store, daemon up when it does again.

Flags: `--once`, `-l`, `--cursor-file`, `--json`

```text wrap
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
```

## nemia workflows keys

Every key a workflow's step takes, its kind and what it means, as YAML.

Flags: `--json`

```text wrap
nemia workflows keys [--json]
  every key a workflow's step takes, its kind and what it means, as
  YAML; --json: as JSON
```
