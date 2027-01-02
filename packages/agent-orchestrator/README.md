# wf — workflows of agent steps

A workflow is **a folder of markdown files**. One file is one step. It runs on
[`agent-runtime`](../agent-runtime), and it is the proof that the engine's boundary is real: this
package uses the runtime's `Engine` service, `file`, `tick`, `view`, `stop`, `logs` and nothing else.

`nemia` (and `wf`, its alias) is the client in [`apps/cli`](../../apps/cli): a moved read — `record`, `step`, `ls`, the inbox's
read, `watch` — asks the api serving the store, starting its daemon on demand; every other verb, a help, and a read typed with
`--local` run on this package's own CLI, `bin/nemia.ts`, which the client spawns with the same words. The commands below read the
same either way.

```bash
wf start ./brief.md --repo ~/code/myapp --workflows ./workflows
wf start ./next.md --repo ~/code/myapp --after r-xyz   # file nothing of it until r-xyz has succeeded
wf start ./ui.md --repo ~/code/myapp --input ./mock.png   # copied into the run's inputs/, named on every step's brief
wf start ./flag.md --repo ~/code/myapp --workflows dev-planned --gate plan   # nothing after plan is filed until you approve it
wf start ./plans/flag --repo ~/code/myapp              # a folder of cards: a run each, parents first, with their edges
wf start ./plans/flag/d.md --repo ~/code/myapp --after r-b --after r-c   # one card by hand: its body is the brief
wf inbox add "Cache the views between passes" --workflow dev --factory myapp   # park an idea as a card, to start later
wf get cards                                               # the cards parked, name and first line each
wf start ~/.agent-workflows/inbox/cache-the-views-between-pass-k2q9.md --workflows dev   # start one: it stays, listed as started
wf delete cards/cache-the-views-between-pass-k2q9          # or drop one unstarted
wf up                # the daemon on a machine with no board; npm start in apps/api is the daemon that serves one
wf get runs
wf watch             # what the tick judges, a line each time it changes: a gate reached, a run done
wf cancel r-xyz      # changed your mind: stop the step in flight, file nothing more
wf hold r-xyz --until r-abc   # started too soon: file nothing more of it until r-abc has succeeded
wf release r-abc      # r-abc failed or was called off: let the runs that wait on it go on all the same
wf prune            # the worktrees of runs that are over, with the space each frees; --yes removes them
wf rm r-xyz          # it is over: its worktrees, record and files go; its branches stay
wf decide r-xyz      # what it produced, and the choice it leaves you
wf retry r-xyz implement --recheck   # its check was killed before it finished: run it again
wf retry r-xyz plan --message "the second reading"   # it signed off blocked with a question: answer it
wf approve r-xyz plan --message "ship the second reading"   # it waits at its gate: let what follows be filed
nemia retry r-xyz --round   # the review still asks for more after the last round it allows: once more
nemia approve r-xyz --message "the findings are follow-up work"   # or: enough, go on with what is there
wf say r-xyz implement "Widen the scope to apps/api too."   # tell a running step something, on its record
wf stats --by agent  # what the runs add up to: the range against the same number of days before it, a row per day and per step
```

**Nemia ships two workflows.** `stats-review`, with its agent Argus and three skills, reads how the factory's work went and proposes corrections as
cards; `instructions-review`, with its agent Themis and two skills, one of them shared with Argus, reads what every step is told, finds what
contradicts or is no longer true, and lists the corrected text as changes a person answers at its gate, a yes applying each as a proposal. Neither proposes again what a person
declined at an earlier run, unless its evidence changed (`leave-out-the-declined`, the shared skill). Every other workflow is a repository's own, one folder
each under `<repo>/workflows/`, or a person's under `~/.agent-workflows/workflows/`; the board's builder and its Agents page write both. The
names above — `dev`, `dev-planned` — are a repository's own folders, not ones this package brings. The shipped ones live in the package's
`workflows/` (a folder each, with `agents/` and `skills/` beside them, where a workflow's agents and skills are looked for first), are
found last by a start, after the factory's tree, its repository and the person's library, and are on the list of every new factory (`nemia factory add`,
and a template's render), which a person may take off: a start of a workflow a factory does not list is refused as for any. The tests run the machinery
on a small team of their own, `test/fixtures/team/`, which is never built in.

A workflow's text may read `${{ factory.repository }}`, true where the workflow is loaded for a factory that works on a repository, in the same
inline, `case` and block forms as a setting. A step says `place: ${{ case(factory.repository, 'git', 'folder') }}` to run on the repository where
there is one and in a folder of its own where there is none, so a factory with no repository starts such a workflow (a start of one whose steps work on a
repository is still refused there, naming the volume to add).

## Following it: `nemia watch`

What this package decides — a step at its gate, one signed off blocked, a loop out of rounds, a run
waiting on another or for a run slot, a run done — is followed with `nemia watch`, which reads once and
ends with `--once`. What goes on under it is read a run or a step at a time: `nemia get runs <run>` says
where each step stands, `nemia logs <run> <step>` what a step printed, and `nemia daemon log` what the
daemon did.

```bash
nemia watch --once        # every line so far, then  cursor: <n>
nemia watch --once 1834   # the lines after that cursor, then the next one
nemia watch               # the same from the start, then each line as the tick writes it, until ^C
```

```
20:58:40  the-gate-yd1g  —  running
20:58:40  the-gate-yd1g  plan  waiting
20:58:40  the-gate-yd1g  plan  pending
20:58:48  the-gate-yd1g  —  awaiting approval  · waiting on you: approve plan
20:58:48  the-gate-yd1g  plan  awaiting approval  · approve it: wf approve the-gate-yd1g plan — or send it back: …
20:59:02  the-gate-yd1g  —  running
20:59:02  the-gate-yd1g  plan  unverified · done
```

It is the `feed` table of the store's keyspace (`$WF_ROOT/db/state.db`), a row of JSON per change, its id the position and the cursor of a read, as opaque text (`f<id>`); a `feed.jsonl` of before the table is imported once and deleted. Every line a `nemia` of this version writes is a
typed, labelled signal, as a Kubernetes `Event` is: `apiVersion: "nemia/v1"`, `involved` what it is about
(`{kind, name}`, kind `Run`, `Step`, `Daemon`, `Store` or `Factory`, a step named `<run>/<step>`, the store `store`, a factory by its name), `labels` the run, its factory,
its workflow and, on a step's line, the step and its agent — the same `stepLabels` a filing gives its
session — `reason` a stable code a machine selects on, from the closed table in `src/feed/reason.ts`,
`type` `Normal` or `Warning`, `waits: "person"` where the line waits on somebody, `source` the `tick`,
the `runtime`, a `person` or a `daemon`, and `message` the sentence a person reads. Beside them it keeps
the four fields it has always had — `{at, run, step?, word, note?}` — for one release, since every reader
still reads them; a line written before this version has none of the rest, and is **upgraded on read**
(`upgraded`, `parseLine`): its run and step become its `involved`, its word its `reason`, its word and
note its `message`. Nothing on disk is ever rewritten, so every cursor ever handed out still means
what it meant. The word is the
run's status (`assess`'s, as `wf tick` prints it, and what
waits on you as its note) and for each step's word and note as `wf get runs` prints them. A prune writes no line: the run ended as it did
before, and waits on nobody. A run stopped on
a person's word and not on anything that broke says what `wf decide` says of it rather than `failed`:
`awaiting approval` when every step that stops it waits at its gate and `waiting` otherwise (a step signed off blocked or unsigned, a loop out of
rounds, a cap reached). `failed` is kept for a run in which a step's task failed or was stopped, or
its check refused it or did not finish. A step that signed off blocked has what it needs — its
closeout's `needs`, made one line and clipped at 200 characters — as the first part of its note,
`needs: …`, so the question is on the watcher's screen and `wf decide` has it whole. A step's line that waits on a person says of the
wait, as fields (`Asked`): `blockers`, each check that did not pass with its `reason`, its whole `message` and the recommended fix by its
name alone (`remedy`), or the condition left Unknown past its hour, and what stops the step for itself (a refused call, its budget, its rounds) or each stopped part of a join, off the derivation the gate reads (`blockersSaid`); and `questions` and
`toDo`, how many questions and how many other things it asks of the person now, 0 included. The line stays a pointer to the run: it holds no
question and no command, and printed it ends with the fix's name and `nemia get runs/<run> -o yaml`,
which says the reason whole even before the check of a condition has ended. While the word stands it is said again where what
blocks moved, and never for the same stop reworded in its note (`lineOwed`). A line written before has none of the three, and is not said
again to add them. **The daemon
writes it**, but for a proposal's lines, which the Proposal door writes: its tick appends a line only where what it judged is not what the feed said last, and a run
whose record is gone (`wf rm`) gets one `removed`. `up`, once it holds the store, appends one line of its
own — its pid and `word: "daemon started"`, `reason: "DaemonStarted"`, and how the daemon before it ended:
`first daemon on this store`, `last stopped at <time>`, or `last gone without a stop: took … over from pid …`
— so a follower sees a restart, and a crash before it, in the feed it already reads. It is routine to a
subscription, and no run's: the fold and a run's `removed` leave it out. The store has lines of its own, about `Store/store`:
`nemia pause` (and the board's pause, which calls it) is one `store paused`, `reason: "StorePaused"`, and `nemia resume` one
`store resumed`, `reason: "StoreResumed"`, each `source: "person"`, its note `since <the moment the pause was put>`, which pairs a put
with its lift. A put says who paused and why, as the pause's file does, in fields of its own (`by`, `why`) and in its message
(`store paused by ann · merging by hand`, who alone where no why was given), never in its note; `nemia service status` says a pause that
stands the same way. The verbs write
no line: the tick's pass, which reads the store's pause (`$WF_ROOT/cordon`) already, offers the put while the pause stands and the lift
for each put the feed holds that no longer stands (`storeOnce`), each counted off the feed's own lines, so a second daemon or a restart
says neither again; a pause put and lifted between two passes leaves no line, since a pass reads what stands. The store's
readiness is a line of the store too, a word that stands as a conflict does: the daemon reads its readiness (`readinessOf`) beside the
needs' sweep, every `NEEDS_EVERY`, running no command on the loop it shares with the passes (`sweptFacts`: a piece only a command
reads, as the service or a harness's version, reads unknown there, and `nemia doctor` reads it), and hands each pass the latest read; while a piece a run waits on is missing the pass writes one
`not ready`, `reason: "NotReady"`, `type: "Warning"`, its note each such piece and the command of its fix (`mise (nemia/quick): nemia
doctor fix mise --factory nemia --workflow quick; …`), again only where what is missing moves, and once none is one `ready`, `reason:
"Ready"`, both the tick's. Each is read off the feed's own lines, never remembered, so a restarted daemon says it again exactly where the
read moved, and a store the feed never called not ready is never said ready. Her session's definition is another such word, `definition behind`, `reason: "NemiaOutdated"`, while her open session was filed with another definition than the one shipped, and `definition current`, `reason: "NemiaCurrent"`, once it no longer was, after one that said behind; both the tick's, read off the feed the same way. `nemia upgrade`, once it has restarted the daemon onto the
new release, runs that release's `nemia doctor --json` and prints the same pieces under a line saying the store is not ready, and still
succeeds. The daemon's teardown sweep writes `folders to go` (`FoldersDue`) and `folders gone` (`FoldersGone`) of a finished run's folders, and one more line of the store: `left running, ended`, `reason: "LeftEnded"`, `type: "Warning"`,
`source: "daemon"`, labelled with its run alone (`labels.run`), once a sweep has ended processes a finished run's sessions left
running (below, *The daemon frees a finished run itself*), its note the run and each process by its pid and command
(`r-1 had finished, and a process it started still ran: pid 4242 (node)`); a deed, not a word that stands, so the fold keeps none
of it. `nemia watch -l kind=Store` follows them, and the api sends them as a `store` event. A factory's upgrade conflicts are a line about the factory itself
(`involved {kind: 'Factory'}`, labelled with it): `conflicts pending`, `reason: "ConflictsPending"`, when the `ConflictsPending` condition
its controller writes to its status turns True, its note the condition's message, and `conflicts settled`, `reason: "ConflictsSettled"`,
when it turns back, both `Normal` and the tick's. A word that stands per factory, compared by its reason alone (`conflictsDue`): the pass
reads each templated factory's condition (`conflictsNow`), so a reworded message is no line, and a factory never said pending is never
said settled. The first is one of Nemia's selectors (`reason=ConflictsPending`); `nemia watch -l kind=Factory` follows both, and the api
sends them as a `factory` event. A proposal has lines about itself too (`involved {kind: 'Proposal'}`, labelled with its factory and with the
run, step and agent that proposed it): `awaiting approval` when it is filed, `approved` and `declined`, each naming who, a decline with their words where they gave some, `applied`, and, each a
`Warning`, `not applied` with why and `approval lapsed`, when an agent's approval counts no more (`proposalNews`, `src/proposal/news.ts`, proved by
`contracts/proposal-news.contract.ts`). One filed with its approval, as a save or a yes at a gate gives, is said approved and never waiting. The
Proposal door writes each in the transaction that writes the proposal, so a move and its line are there together or not at all, and a
restart says none again; a live reader finds it on its next beat of the table. A line that waits for a yes, or for the change to be proposed
again, carries `waits: person`; `nemia watch -l kind=Proposal` follows them all, and the api sends them as a `proposal` event. **Nothing reads it to decide**: every pass still
judges from the world, and a feed deleted by hand costs its history, never a decision.

What a pass compares against is the feed itself, folded, not something it remembers: a daemon keeps
its fold with the id of the row it read to, and reads on from there each pass — its own lines and any a
`wf tick` beside it wrote. The feed keeps its newest 30,000 lines and drops the oldest, carrying in `feed_folded`
the fold of those it dropped, and a restarted daemon starts from that fold and reads the lines kept once. So a restart
writes nothing for what did not change. Four things are left out of a word so that it moves only
when the judgement does: the engine's live phases (`starting`, `working`, `quiescent`,
`between-attempts`, `ending`, `stopping`) read `running`, a slot wait says no count, no
cost is said, and no git standing is read (`wf get runs`'s `→ to decide` for a finished run is not in the feed). A step's filing reaches it a pass late, as `pending`: the words
are read before the pass files anything. A run the pass finds at rest (`atRest`) whose words are
the feed's writes nothing when only a note is worded anew, or a step's word under the codes it had, so a
release that words or counts them anew does not say again every finished run; a run in flight writes every change of word or note.

**A call a step's session was denied is a signal of its own**, not a part of the step's note: one line per
denial the runtime journalled, `reason: "ToolDenied"`, `source: "runtime"`, `type: "Warning"`, carrying the
`call` as a permission rule names it (`Bash(git push)`) and the `try` it belongs to, from 1, as fields a
selector matches — `denied: Bash(git push)  · try 2` on a screen. It waits on nobody, holds no place in the
fold, and is written once however many passes read it: what says it has been written already is the feed's
own lines with that step and that try, counted, so a restarted daemon writes it neither again nor never. A call the harness refused
without judging it (its safety check gave no answer) is a line of its own words, `not checked: Bash(make)`, `reason: "ToolUnchecked"`:
no rule would have let it through, so what proposes a grant selects `ToolDenied` alone. Claude Code says so only as the turn ends, so a
call written `denied` while its session worked gains that line then, and its first line no longer counts among the try's judged ones.

**A step's closeout is logged once, as JSON**, the same way: the first pass that reads a try's closeout writes a one-shot line,
`reason: "ClosedOut"`, `closed out  · try 2`, and the daemon's log record of that line carries the closeout itself as its message
— `JSON.stringify` of what the run read, so LogQL's `| json` parses it — annotated with the line's labels, its `try` and the
closeout's `outcome`, at Info for `done` and Warning for `blocked`. One the run cannot read is logged at Warning, its message what
came back (`said`) and the `error` that refused it. The feed's file holds the line alone, never the closeout: a blocked closeout of
one run is `{service_name="nemia"} | json | run="<run-id>" | outcome="blocked"` in Loki. A recheck of the same turn says none again.

**A pinned run behind its files says so once per drift**: while a filed run whose factory keeps its revisions (`pinned`) would take
other bytes at its next filing than its pins, every pass offers a one-shot line about the run, `reason: "RevisionsBehind"`,
`type: "Warning"`, `revisions behind  · agent coder: rev 5, now 6 (3f2a…)` — each kind and name behind in the note, with the first
characters of the digest the files hold, since `kind` is a selector's own key and two edits nobody has resolved read as the one next
number. The note is what tells one drift from another, so a second pass writes nothing and a new edit one more line; it waits on
nobody, and a run whose factory follows revisions, a run that succeeded, a run called off and a pruned run never raise it: none of
them files again. A run at rest is answered from its
memo, so an edit reaches its line when something else brings the run back to a full pass.

**The cursor is the engine's**: a byte offset, 0 or the number a `cursor:` line printed, that never
expires. A read stops at the last newline, so it never passes a line half written, and one after
it goes on from that line's start. A cursor inside a line, or past the end, is refused by name
(exit 2) rather than read from, since every line after it would be misread. A line a writer died in
is ended by the next append and read by nobody.

A feed deleted, truncated or replaced **while `wf watch` follows it** is said once, on stderr —
`wf watch: the feed was truncated under this watch at cursor 1834, and is 0 bytes now …` — and the
watch reads on from the start of the feed there is now. From the start, not its end: the tick has
no fold of a cut feed, so its next pass writes every run's words again, and those are the lines a
watcher that lost its place needs; a line it had before may be said again. A feed truncated and
written past the cursor again, a line ending just there, is not seen: nothing on disk tells it from
the same feed grown.

**`nemia watch` says the store's liveness beside the feed**: it reads `daemon.json` every 2 s
(`livenessLines`, `src/cli/main.ts`) and prints a line when what it reads changes — `daemon down` when
nothing ticks the store (stopped, gone, stalled, or none), at once if it is down when the watch starts,
and `daemon up` when a daemon ticks it again — with `nemia get runs`'s line about the daemon as its note.
These are the watch's own output, never lines of the feed, and are read again on every poll: a watch
started again says the same. A program reads the watch with flags:

```bash
nemia watch --json              # one JSON object a line: a feed line whole with "cursor", the byte after it,
                                # or {"liveness": "down"|"up", "at", "note"}; the banner and a cut on stderr
nemia watch -l waits=person     # only the lines that wait on a person: a subscription's own default filter
nemia watch -l factory=nemia    # only the lines a selector takes (below); given again, a line either takes
nemia watch --cursor-file ~/.cache/nemia.cursor   # resume where the last watch read to, and keep its place
```

**A selector takes the lines a machine asks for** (`-l`, `src/watch/selector.ts`), in Kubernetes' grammar:
`key=value`, `key!=value`, `key in (a,b)`, `key notin (a,b)`, and a bare `key` for a line that carries it at
all. Clauses of one `-l` are separated by commas and all must hold; `-l` given again is another selector, and
a line one of them takes is printed. The keys are the line's own: its labels — `run`, `factory`, `workflow`,
`step`, `agent` — and those a signed line names of itself: `kind`, `reason`, `on`, `via`, `type`, `waits`, `source`,
`lifecycle` and `decided`.
The message a person reads is no key of it: it is prose, reworded whenever a status is, so nothing selects on
it, and `-l message=…` is refused with the keys there are. `=` and `in` never match a key the line does not
carry, so `-l factory=nemia` passes over a daemon's line and `-l factory!=nemia` takes it. A step with no
agent carries `agent: none`, the word the one writer of a step's labels gives it (`stepKeys`, `src/meter/step.ts`),
so the bare `-l agent` takes its line and `-l agent!=none` is how a person leaves agentless steps out.

**An answer says whose decision it was, where who gave it says.** `--own` and `--word-of <user>` on `nemia approve`,
`nemia retry` with words, and `nemia proposals approve` and `decline` write `decided` beside the answer's `actor`
(objects' `Decided`): `{ how: 'own' }`, or `{ how: 'relayed', of: <user> }`. The actor is who the token proves; `decided`
is that caller's own statement, and no proof. Nothing fills it in: an answer with neither flag has no `decided` and reads
`not said`. A statement on a call that answers nothing, and a user relaying their own word, are refused
(`decidedRefusal`, proved by `contracts/decided.contract.ts` of objects). The line an answer writes, `Approved`,
`Answered` or `Declined`, carries it, so the decisions are listed without reading a message:

```bash
nemia get events -n nemia -l decided=own                                                        # taken by who answered
nemia get events -n nemia -l decided=relayed                                                    # a user's word, passed on
nemia get events -n nemia -l 'reason in (Approved,Answered,Declined),decided notin (own,relayed)' # not said
```

A yes from before the flags gets its line, where it had none, from the first pass that reads its run: it says `not said`, and its
note has the time the person answered.

**A run's lifecycle events are a program's to follow**, apart from the lines written for a person: ten reasons (`LIFECYCLE_EVENTS`,
`packages/objects/src/words-lifecycle.ts`), each written once for each time it happens, under the version of a promise the line names
(`lifecycle: v1`). One is heard only by who names it, by `-l lifecycle=v1` or by its own reason (`lifecycleHeard`,
`contracts/lifecycle-heard.contract.ts`); no selector, or one that names neither, takes what it took before. The pass tells them
(`src/run-events/run-events.verb.ts`) off what the run shows, before it files anything, and writes the lines with what it remembers of them
in one transaction (`run_events`, `src/runs/events.store.ts`), so a kill, a restart or a rebuilt fold neither loses one nor says it again
(`contracts/run-events-due.contract.ts`). A run made before events were told has no row there: what already happened to it is never told,
and one still in flight says what comes after its first pass. Under a person's hold a run's waits and its end are told once the hold is
lifted. An event added keeps the version; one renamed or removed is a new version, declared in `LIFECYCLE_VERSIONS` beside the old. What
each means is the docs site's page, *Run and step events*.

**`--cursor-file <path>` is where a watch keeps its place**: read when it starts, where the file is there,
and written after every line it reads — selected or not, so a filtered watcher resumes at the feed's end and
not at the last line it printed — and after every bookmark. A cursor typed beside it is refused, naming which
to drop; a feed cut under the watch rewrites it to `0`, as the watch reads on from the start of the feed there
is now. A saved cursor the feed cannot be read from — the feed was cut while no watch of that file ran — does
the same at the start, said once on stderr, rather than refusing an unattended watch on every start; a cursor a
person typed is still refused, since that is a typo and not a feed that moved.

**A watch that has fallen silent says where it is every 30 seconds** (`BOOKMARK_EVERY`, one constant every
surface reads): under `--json`, a line of its own carrying `cursor` and nothing else — no `word`, which is how
a reader tells it from a feed line — and nothing printed in words. So a watcher that crashes re-reads at most
half a minute of a still feed.

A selector reads what a subscription's does: the one grammar, over the keys a line names. The liveness lines
are printed whatever the selectors.

The api streams the same feed at `GET /api/feed/stream`, one server-sent event a line — `run`,
`step`, `removed` or `daemon`, by what the line is about — its id the cursor just after that line, so an
EventSource that reconnects resumes after the last line it was sent. It takes `?selector=`, given again
for each further selector, in the same grammar as `-l`, and selects at the source: a line the selectors
do not take never crosses the wire, while the cursor still advances past it. A selector the grammar
refuses is a 422 before the stream opens. Every stream says where it has read to every
`BOOKMARK_EVERY` as a `bookmark` event, carrying that cursor as its id and no data, so a reader of a
silent feed knows where it is and can resume there.

`wf` once had a `watch` verb that followed the engine, and gave it back: observing the engine is
the engine's job. This one follows what only this package knows.

## What the runs add up to: `wf stats`

`wf stats` reads every run in the store, of every factory and repository, and adds up how the work
flows: the runs finished and merged, the rounds a loop took to be accepted, the share of merged runs
that merged on their first try, the cost and time of a merged run, and per step its tries, their
time and cost, its checks' verdicts, its waits at a gate, the calls its harness refused it, the
skills its sessions loaded, each rule its skills declare, kept or broken, and each count its workflow
declares over its closeouts (`tally:`). It prints tiles — the range against the same number of days just before it — a
row per UTC day, a row per step
and agent, a row per call a step was refused (with the runs it came back in), a row per skill a step was offered, loaded or touched the paths of (with how many tries were offered it and what it costs each turn), a row per rule a step's
skills declare, and a row per day, step and tally.

```bash
wf stats                                   # every day since the first try ended, to today
wf stats --from 2026-09-01 --to 2026-09-30 # those days, in UTC
wf stats --by agent                        # a group per agent; also step, factory, workflow, repo
wf stats --factory default --step review   # only those; --agent, --workflow and --repo narrow the same way
wf stats --view idle                       # how long each factory sat idle, and why
wf stats --line                            # one line, for a recap
wf stats --json                            # what GET /api/stats answers
```

- **A number nothing measured is absent** — `—` in words, null in JSON — never 0: a run with a session
  not measured has no cost, a workflow with no `loop:` step has no rounds, and a day on which no run
  recorded whether it merged has no merged count.
- **A try falls on the UTC day it ended, a run on the day it finished**: every step's current try done and none in flight. A run waiting
  on a person — a check refused or unfinished, a session failed or blocked, a loop that asked for another round nobody accepted — has not
  finished, nor has a cancelled one. A run is merged when every result branch is on the base branch, read from the branch standing
  (the `standing_places` table); a run whose branches were not read is not counted as merged.
- **Rounds count only a loop that ended accepted**: its reviewer signed `again: false`, or a person
  approved it out of rounds (`nemia approve --message`).
- **A check is passed, refused or unfinished**: refused only when it ran to its end and exited
  non-zero, as `wf decide` reads it; a check a person stopped is unfinished, whatever its code. One table (`checkVerdictOf`) serves the
  listing, the stats and the meter. A gate wait runs from the try's end to its approval; for a try
  that answered an earlier try's session, from the end of that answer's turn (`gateWaitOf`).
- **`--view` answers one view** (`headline`, `factories` (every factory against the window before, and the machine), or a tab of the Stats page: `overview`, `steps`, `agents`, `skills`, `checks`) as JSON, or `idle`, in words unless `--json`, each against the same number of days before its range and with no tallies; `all`, the default, is the whole read, and the only one with tallies, `--by` and `--line`. The overview also carries its Insights, worked out by four fixed rules (an agent refused more calls a try, runs taking longer, a step's checks failing, one call refused often) over the range and the window before; their bars are `INSIGHT_BARS` in `src/stats/insights.ts`, and the decision is proved by `contracts/stats-insight.contract.ts`.
- **A factory is idle while no session and no check of its runs is at work, and none is queued for a slot** (`--view idle`). Each idle
  moment has one reason, the first that holds: *held* (work kept back by the pause or for memory), *waiting on you* (a run asks something of
  a person), *waiting outside* (every open run waits on something else, as CI, a program or another run), *nothing queued* (no run open, no
  card waiting to start one). `activityOf` decides it, proved by `contracts/factory-activity.contract.ts`. All the factories together
  are measured on their own, idle while none of them is at work, so that figure is never the sum of theirs. The daemon writes a row for each
  stretch of one state (`activity_spans`, `src/stats/idle.verb.ts`), so nothing before it began is known, and time it was down or did not
  look for two minutes is not measured: a share is of the time measured, and absent where there was none. It takes the days and `--factory`;
  a filter on a run's facts is refused.
- **A refused call counts where each ended attempt's record says them**: every call each ended attempt of a try's
  own session was denied, one per call, where the runtime wrote `denials` on the end (`[]` for none denied); one end
  without it leaves the try unmeasured (`deniedCallsOf`). A call nobody judged is no denial and is not counted (`deniedApart`,
  `src/keys/denied-apart.ts`), though it breaks a skill's rule as any refused call does. `denied` is their mean per measured try (`0.5/try`); a step's row sums them,
  says how many of its tries were measured where not all (`3 (2 of 4)`), and names each call with its
  count. A try on codex or on a remote agent, whose harness cannot say, and a recheck's try, which
  ran no session, are not measured, so a day of only those reads `—`. Nor is an end from before 2026-09-30 that said no skills:
  the runtime reads an end that says its skills and no denials as denied none, and one that says neither as not measured.
- **A skill load counts where every end of the try's own session says what it loaded**: the runtime
  writes `skills` on an attempt's end where its harness can say (a `claude` job), `[]` for none, one
  entry per load. A try is measured when each ended attempt of its own session carries the key; one end
  without it (an older journal, a `lost` end, codex, a remote agent), no ended
  attempt, or no session of its own (a recheck) leaves the try unmeasured, never 0. `skills` is the mean
  loads per measured try; a step's row sums them, says how many of its tries were measured where not
  all (`3 (2 of 4)`), and names each skill with its count, most first, then by name, and the measured
  tries that loaded it (`tries`).
- **A skill that says where its work is is counted against the tries that touched it**: a SKILL.md's
  `applies:` names globs of the checkout (`["apps/web/**"]`), read off the copy `wf start` froze with
  the run's agent, or, for a skill the factory's home offers, off the run's frozen home, and counted
  only on a try whose session was offered it. The runtime writes `files` on an attempt's end where its
  harness can say (a `claude` job): each file its session read or wrote through its file tools,
  relative to its folder, or by its absolute path outside it; the stats measure them from the folder
  the session works on, its workspace, even when it started in the home. A try
  touched the skill when one of its files matches one glob (`**` across folders, `*` and `?` within
  one); its files are measured as its loads are, never read as none. `when touched` is `<loaded> of
  <touched>`: of the tries that touched the skill's paths, how many loaded it. A skill touched in many
  tries and loaded in few is a description that does not reach its sessions. `—` where the skill
  declares no paths or no try's files were measured. Only the task journals the engine already reads
  are read: no session's log, transcript or capture.
- **A skill's traceable rules are counted kept or broken**: a skill names them in a `rules.json` beside
  its SKILL.md, `{ "rules": [{ "id", "says", "breaks" }] }`, each `breaks` a list of calls written as
  `disallowedTools:` rules (`Bash(cat:*)`, a path pattern `//`-absolute or a bare name). On each try
  whose refused calls are measured (above), each rule of each skill the step's agent gives is broken
  when a call the try was denied matches one of its `breaks`, as a fence matches it — a command by
  its first word, the only word the runtime keeps — and kept otherwise. So `kept` means "no refused
  call matched", not "followed": a breach the fence allows leaves no record, and a role whose fence
  refuses nothing (`permissionMode: auto`) keeps every rule by this count. A rule is counted on every
  measured try of a step given the skill, whether or not the session loaded it. The file is read off
  the copy `wf start` froze with the run's agent, never the checkout's, so a run whose rendered folder
  is gone counts none; editing it marks a skill change (below). A `rules.json` that does not read is
  refused at load and at `wf start`, naming the file and its first wrong field. A step's row lists
  each rule with its `kept` and `broken`, most broken first; a skill that declares none has no row.
- **A step's offered skills are read off the filing**: the skills a session was offered are the names its task was filed with
  (`enabledSkills`: its agent's, the factory home's, the run's repository's with its dependencies', and each shared folder's), each answered by the name the step writes, so a skill
  offered and never loaded has a row of its own with `count: 0` and the tries it was offered in (`offered`; `—` where no try's offered
  skills were measured: a harness that keeps its own set). Its `listed` and `perTurn` are the tokens of its listing and of each turn,
  estimated off the run's frozen copy (the step's plugin's, the run's dependency plugin's, the factory home's, then the repository's and each shared folder's), its
  `description` and `when_to_use` cut at the harness's cap (`skillListing.descriptionChars`). Each step's `listing` says the tokens of the
  skills it was offered, on its latest try, and the budget its harness lets them fill (`skillListing.budgetFraction` of the context window the
  task was filed with, null where none was filed). A call refused a step has `runs`, the distinct runs it came back in, and `commands`, the
  three most frequent redacted commands (`Denial.command`) refused under it.
- **A tally is a field of a step's closeout, counted as the run froze it**: each entry of the step's
  `tally:` ([below](#declared-output-output-and-input)) is valued on each try whose own session's closeout
  reads — an array its items, an integer or a number its value, `field.flag` the items whose boolean flag
  is `true`, `field.key=value` the items whose string key is exactly the value, `field.key=*` one tally per distinct non-empty value of that key — and `sum` adds the values of the day's tries, `tries` saying how many were measured and `runs` the distinct runs whose value is above 0. A try
  with no closeout of its own (a recheck, a session that signed none), or a field absent or of another
  type at run time, measured nothing: on a day with no measured try the sum is `—`, never 0, while a
  closeout that holds an empty list measured 0. Only what the run froze at `wf start` counts: a `tally:`
  added to the folder later counts no run before it. In JSON, each group's `tallies` give a row per step
  and tally, its `total` over the range and a cell per day of it; in words, a row per day a try ended or
  a run finished, and an `all` row per tally. Of each step and tally key (the name before `=`, which the
  values of a `field.key=*` entry share), only the 10 values with the highest sum over the range are
  kept, and `talliesLeft` says, for each key past that bound, how many values it left out and their
  summed sum (in words, a row `<key>=… and N more`); `--tally <key>` (`tally` on the api) answers that
  one key whole, the others still bounded, so no answer grows with every new value a closeout writes.
- **A run whose journal does not read is left out whole**, and named on the last line.
- **A change is marked on the day a run froze it**: a step (its keys and its own note), an agent's
  instructions, skills and harness prompt, or a skill as `wf start` rendered it, that differs from what
  the run of the same factory and workflow folder created just before it froze for the same item (the
  default factory is its own). It falls on the UTC day the later run was created, names the run it is
  compared with, and respects the filters and the days. Where either run does not say — a record without its agent's instructions, a rendered
  folder gone — and on an item's first appearance, there is no mark.

## The Run door

A run is read and written through one door, `RunDoor` (`src/runs/runs.store.ts`): an Effect service whose methods take a run's id
as a `RunId` and answer Effects that fail with a refusal (`NotFound`, `Conflict`, `Invalid`). Behind it are the store's keyspace — a
run's record, its card's claim and its asks are records there (`src/runs/records.store.ts`), and a person's markers files beside them —
and a memory stand-in a test gives its program with `Effect.provide(program, runDoorMemory())`. Every write is checked first: a new
run, or one written back, that breaks an invariant of the run's model (`src/record/record.model.ts`) is refused `Invalid` and nothing is
written, and a new run at an id that has a record is refused `Conflict`. What belongs together is written in one transaction: a run
and its card's claim, a pass's record and the asks it spent (`runs.settle`). A program given no door reads the keyspace at the root it
is given (`StoreRoot`), and is refused `Invalid` given none. Every caller yields the door (`test/run-store.test.ts`). A store that still holds
a record an earlier release kept as a file, the runtime's journals among them, is refused at its first open,
before anything in it changes, naming the release that imports it (`formerRefusal`, `src/keyspace/former-records.store.ts`). So
is one that holds a run as a release before the frozen store wrote it, naming the release that converts it (`unconvertedRefusal`,
`src/keyspace/unconverted-runs.store.ts`): which run is one is `runUnconverted`'s, proved by `contracts/unconverted-run.contract.ts`.

## The Factory door

A factory is read and written through `FactoryDoor` (`src/factory/door/factories.store.ts`), on the same pattern: its file, and
rules and servers the store keeps beside it, each method taking a `FactoryName`. Behind it are today's files under the store's root,
unchanged on disk (a key the model does not name is kept), and a memory stand-in a test gives with `Effect.provide(program,
factoryDoorMemory())`. A new factory under a name that is no slug, or under `default`, and a factory written that breaks the model's
`Factory` — no repository, a hire or a schedule into a workflow it does not offer — are refused, and nothing is written. A person's
attach, detach, hire, fire, schedule and unschedule are judged by one pure function (`wiringRefusal`, `src/factory/wiring/wiring.ts`), whose
refusals `contracts/wiring.contract.ts` proves, then written back through the door, which decodes what it writes. Unlike the Run door, a program given no door reads the files at
the store's root it was given (`StoreRoot`), and is refused where it was given none. The default factory is a record the door serves (`DefaultFactory`), whose
writes are refused. No file of `src` but the door's calls the stores it is over (`src/factory/door/factories.store.test.ts`).

## Where this stops

**A workflow orders steps and hands them a workspace. Anything that decides *whether the work is
good* belongs in a step, not here.** That is the same line the engine draws one layer down, and it
is why there is no condition or expression in the format — and why its one loop turns on a step's
word, not on a keyword.

Definition of done — a closed list, so there is a finish line:

- [x] a folder of markdown is a workflow — `after`, `resume`, one prose body per step
- [x] fan-out isolates (a worktree per concurrent step), fan-in merges
- [x] what one step knows of another: intent and artifacts, never process
- [x] a finished run names the branch its work is on
- [x] **the decider** — `wf decide` ends the run by handing the choice to a person, because a
      review and a reply are two opinions and something has to say what lands.
- [x] **the check** — a step's `check:` is executed by the run after the step signs off, and its
      exit code, not the agent's word, decides whether what follows is filed.
- [x] **declared outputs** — a step's `output:` schema adds fields to its closeout, and a step that
      names it in `consumes:` is handed those fields as data. The review travels this way, not as a file.
- [x] **rounds** — `loop:` on a step runs an earlier step again while the step's closeout says
      `again: true`, at most `rounds:` times, then a person, whose `nemia retry --round` is the once more and
      whose `nemia approve` is enough.
      `after` stays a DAG: a round is one more try of the steps the run already has, counted.
- [x] **the splitter** — `wf-examples/split` proposes parts that touch disjoint files, and is
      allowed to answer "these cannot be split, run them in sequence".

**The splitter proposes; it does not file.** It writes `PLAN.md` and stops. A run's steps come from
a folder that is fixed when the run starts, so turning a plan into concurrent steps would mean
letting a run grow steps while it is running — a decision about the run model, not something to
slip in with an example. For now a person reads `PLAN.md` and starts a run per part.

## The format

```md
---
kind: step                 # what the node is: step, condition, workflow, card, command or wait; the first line of every file
harness: codex             # claude (default) | codex | a2a:<name>, a remote agent
after: implement           # what must finish first: verified, or unverified if it has no check
output: review.schema.json # what its closeout declares for a later step: a JSON Schema beside it
codex:                     # the block of the harness it runs on, which holds that harness's fence
  fence:
    sandbox: read-only     # Codex's sandbox; a Claude Code step's is claude: { fence: { permissionMode } }
---
Review the changes on this branch. Be specific about correctness, not style.
```

**The frontmatter is YAML 1.2**, and so is every frontmatter Nemia reads: a step's, an agent's, a SKILL.md's, an inbox or plan
card's. One reader reads them all (`readFrontmatter`, `src/frontmatter/frontmatter.ts`, on the `yaml` package), and every scalar
reads as the text written: `budget: 1.50` is `1.50` and `preload: true` is `true`, and the key's own reader judges the words. A key
that takes a list (`after`, `consumes`, `tools`, `disallowedTools`, `allowedTools`, `skills` and the rest of `LIST_KEYS`) takes a comma
string, `tools: Read, Grep`, or a YAML list, `tools: [Read, Grep]`, and reads both as the same list; Nemia's writers write the comma
string. Quote a value that holds `: ` or ` #`, or that opens on one of YAML's signs (`{ [ * & ! % @ | > - ?` or a backtick), and write
a long or multi-line one as a literal block, `|-` and the value on the lines below it, indented:

```md
---
description: "Reviews the diff: correctness, not style"
check: |-
  npm run typecheck &&
  npm test
---
```

A frontmatter written before the reader was YAML is in the former line form, `key: the rest of the line`, split at its first colon and
never quoted, which YAML may read otherwise or refuse (`check: [ -f out.md ]`, `description: Reviews: the diff`). Such a block is no
longer read (`docs/features.md`, §14): a block YAML refuses, or reads as a flow collection on a key that holds one value, whose every
line is `key: rest`, is refused at load, naming its first line YAML reads otherwise and that line written as YAML, or the command that
rewrites the folder. A block in neither form is refused, naming its line and what to write.

`nemia frontmatter rewrite [<folder>...]` rewrites a former frontmatter as YAML, every value byte for byte, the body as it was. Given no
folder it walks the store's own: `workflows/`, `inbox/`, and each factory's `tree/` and `applied/`. It says each file rewritten, each it
refused with the line, and each line of a file already in YAML whose plain value goes on past ` #`: YAML reads that tail as a comment
where the former reader kept it, and only its author knows which was meant, so it is listed and never rewritten. `--check` writes
nothing and exits 1 where a rewrite is due; a file refused exits 2, with or without it.

Where the YAML reader lands on a machine, its operator restarts the daemon, then runs `nemia frontmatter rewrite --check` and
`nemia frontmatter rewrite` on the store, and `nemia frontmatter rewrite ~/nemia-templates` on their templates' folder, then packs each
template again (`nemia template pack <folder>`).

Every `.md` in the folder is a step but its page, `WORKFLOW.md` (in any case), and a `README.md`, which is people's documentation and never
read. The page says what the workflow is for: the frontmatter's `description:` is one line (required: a folder without one is refused at
start, and listed with its error), its `needs:` are the workflow's machine needs, and the markdown below is its body, written for an agent
choosing a workflow (`workflowDescription`, `workflowNeeds`, `workflowBody`). No session is told the page but a judge, which is told
each workflow it routes to by its description and body. A folder with a page and no step is refused as a folder with no step is.
A repository carries its workflows checked in, one folder each under `<repo>/workflows/`, as
`.github/workflows/` holds a repository's CI, and
`wf start <brief> --workflows dev` picks one: a bare name is a folder under `<repo>/workflows/`, and a path to any
workflow folder works too, looked at first. The board lists them, and the folders under
`~/.agent-workflows/workflows/` as yours, draws each, and starts a run of one (`apps/api`,
`GET /api/namespaces/<factory>/workflows` and `POST /api/namespaces/<factory>/runs`).

A folder can be written as well as read, and the board's builder saves through that write: `writeWorkflow(dir, steps, page?)`
in folder/write.store.ts. Each step is rendered by `renderStep` (workflow/step-file.ts), which is the parser run backwards: the keys the step sets, in
the order listed below, each written as the parser reads it (a list as `a, b`, a count as its number, `output:` as the file it
names), as YAML through the one writer (`renderFrontmatter`) — plain where plain reads back the same, quoted where it would not, and a
value with a line break, or one past 120 characters that cannot be plain, as a literal block (`|-`) — then the body. A line break in a
value is no longer refused: the literal block holds it, and reads back as written. Before a byte is written, the folder as it would be is parsed in memory by `parseFolder`, the same reading
`loadWorkflows` uses, with the schemas read from the folder as they are. So anything the parser would refuse is refused first, in
its words and naming the step: a key a step does not have, an `after` naming no step, a cycle, a loop that is not a back edge, a
schema that is not in the folder. A step name that is not a file name is refused too, and so is a `.md` in the folder that is a
link — a write would follow it out of the folder, and would not remove it when its step went — and the folder is left as it was.
Then the file of each step no longer in the set is removed, before a byte of the new ones is written: where the filesystem does
not tell case apart, `Plan.md` and `plan.md` are one file, and a step renamed by case would otherwise be written and then removed
under its old name. After that each step's `<name>.md` is written; a file that already reads as its step is left alone, with its
comments, and one whose step changed keeps the text of every key that did not, quotes, comments and place with it, but for a former spelling, which is written as today's, where that reads back as
the step asked (`stepTextKept`, `src/workflow/step-kept.ts`); the page keeps its own the same way (`blockKept`). Schemas are never written, and the page only when one is given. The write goes
to a workflow in the store's `workflows/` or a repository's, and anywhere else only with `{ anywhere: true }`, since it removes
files. A run is not changed by it: a run froze its folder at `wf start`.

A run lists its steps in the order they run, not in the folder's. Each step comes after every step its `after` names, and
otherwise keeps the order it was given, which for a folder is by name; a loop's edge back orders nothing (`orderSteps`). So
`wf start` on `plan → implement ⇄ review`, whose files sort implement, plan, review, prints `3 step(s): plan → implement → review`.
The run's record is keyed in that order, and `wf get runs`, `wf decide` and the board read it so. A record from before the order,
keyed alphabetically, still reads in the order its steps run in `wf get runs` and `wf decide`; one whose order already runs forward
reads as it was written.

A step's keys are a closed list — `after`, `resume`, `consumes`, `produces`, `workspace`, `slot`, `agent`, `harness`, `model`, `effort`, `context`,
`permissionMode`, `sandbox`, `tools`, `disallowedTools`, `allowedTools`, `remote`, `deadlineSeconds`, `memory`, `budget`, `check`,
`retries`, `checkFailurePolicy`, `gate`, `output`, `tally`, `loop`, `rounds`, `env` — and a key the parser does not know is refused by name before anything is spent, as is a value
it cannot use (`src/workflow/step-file.ts`). The fence keys among them (`permissionMode`, `sandbox`, `tools`, `disallowedTools`,
`allowedTools`) are written under the block of the harness the step runs on, below. `guide` is refused with a reason of its own, and so is `maxAttempts`, retired on 2026-09-23 with
the runtime's own: the runtime makes one attempt at a session, and trying again is the run's — `retries:` and `wf retry`
([below](#trying-again-retries-and-wf-retry)). A run frozen with the key still loads, lists and files, without it.

`disallowedTools:` and `allowedTools:` are Claude Code's names for its two rule lists, and the keys took them on 2026-09-23;
until then they were `disallow:` and `allow:`. The former names are still read, in a step and in an agent, as the new ones —
a folder written before goes on starting, and `wf start` prints a line naming each file and key to rename — and a run frozen
with them is read under the new names (`asNamed`, on every read of a run record), and written back under them alone. A list set under
both names is refused, saying which line to keep. Nothing rewrites a folder by itself: saving a step or an agent from the board writes
the new name.

`sandbox:` is Codex's name for its fence (`-s`, `sandbox_mode`), and a codex step took it on 2026-09-23; until then a codex step
wrote its sandbox as `permissionMode:`, which is Claude Code's name for Claude Code's fence. So each harness has one fence under its
own name: `permissionMode:` on Claude Code, `sandbox:` on codex; `sandbox:` on Claude Code is refused at load with words naming
`permissionMode:`. A codex step or agent written before still loads — its `permissionMode:` is read as that `sandbox:`, and
`permissionMode: bypassPermissions`, the engine's alias, as `sandbox: danger-full-access` — and `wf start` prints a line naming each file
to rewrite. Whether the word is a sandbox is the runtime's to say at `wf start`; the line written beside a `sandbox:` is refused at load. A run frozen before keeps a codex step's sandbox under `permissionMode`, and files it all the same: the engine's task
still calls either fence `permissionMode`, and the tick hands the one the step has on (`modeOf`). A page of the board opened before the rename that sends `permissionMode` back
on a codex step is refused, saying to reload; a save from the board writes `sandbox:`, and a save that changes nothing keeps the file.
Codex's approval policy is untouched: `codex exec` asks nobody, and the engine passes no `-a`.

`memory: 4Gi` is the most memory each session of the step may use, a container's `resources.limits.memory`: a Kubernetes quantity
the runtime reads (`8Gi`, `512Mi`, `4G`, `1073741824`), refused at load where it reads none (`memoryOf`, in the runtime's words), and
on a remote agent, whose process is not ours. Each session of the step — its first try, a retry, a round — is filed with it as its
task's `resources.limits.memory`; the runtime runs the session's harness and every child it starts in a scope of their own under it,
so a runaway test is killed there alone. The step's check is filed without it, and takes the engine's default: the daemon's
`WF_MEMORY_LIMIT`, which every task filed with no limit of its own runs under, its scope made in `WF_CGROUP_PARENT`'s slice where one
is set. What the check asks of the machine is the step's `checkMemory: 256Mi`, a container's `resources.requests.memory`, refused at
load where the runtime reads no quantity off it and on a step with no `check:` (`checkMemoryOf`): the check is filed with it as its
request alone, admitted by it, and run under the engine's default limit beside it, as a LimitRange's default limit lands on a container
that names a request alone. One of several `checks:` asks its own `memoryRequest:` where it names one, in place of `checkMemory:`, so a script
of a second is not counted at what the test suite beside it needs, and the task of a condition written asks none, `'0'`, whatever the step says, so a verdict never waits for room. A check that only waits on another service asks little, and is admitted while sessions that ask more wait.
Absent, the check asks the daemon's `WF_CHECK_MEMORY_REQUEST` (a Kubernetes quantity, refused above `WF_MEMORY_LIMIT`), which is small
where unset: `256Mi`, or `WF_MEMORY_LIMIT` where that is lower, never what a session asks. So a heavy check (a build, a typecheck, a test
suite) names its own amount. A setting may give any of these amounts (`${{ settings.<name> }}`): one left blank on a check names none, and
one that is no quantity is refused as the workflow loads, by the setting's name (`stepFilled`). Every check is filed at `CHECK_PRIORITY`, above every session's filing and below a person's turn, so a check that waits for memory goes before a newer session and holds its memory against it, and its step's note says `check waits for memory`. What each session of the step asks is its `memoryRequest: 1Gi`, a container's `resources.requests.memory`, apart from its
limit: refused at load where the runtime reads no quantity off it, above the step's own `memory:`, and on a remote agent
(`memoryRequestOf`); each session is filed with it beside its limit, admitted by it, and given the engine's default limit where the step
names no `memory:`. Absent, a session asks the daemon's `WF_MEMORY_REQUEST`, else its limit. A step whose sessions run no test, build or
typecheck asks little, and starts while a heavy one waits for room. Pick it from the peaks measured: `nemia stats` says, for each
workflow step, the median, p90 and highest peak its sessions reached, what they asked and how many passed it, and a run's step page says
the peak of each try beside its request and limit (`tryPeakOf`); a peak is kept only for a session run under a memory limit, and Nemia
sets no request from it. It says the same of each long-lived session of no step (Nemia's own, a factory's program), over its attempts
that ended: read it before setting the daemon's `WF_MEMORY_REQUEST` or `WF_KEPT_TURNS`. A daemon started with `WF_MEMORY_LIMIT` on a host where the runtime cannot make such a scope refuses to start, naming the
variable to unset (`limitRefusal`). A session or a check the kernel killed a process of at its limit says so in its step's note — on the
feed, `nemia get runs` and the run page — with the limit, the peak, and the knob to raise: the step's `memory:` where it names one, else
`WF_MEMORY_LIMIT` (`outOfMemoryWords`). One whose start was refused, as the wall refuses a folder that is not there, says why
there too, each named check by its name, and so does a session whose harness ended before it began (`startErrorOf`). The runtime's record tells that kill apart from the machine's: `oomKills` counts the processes
any OOM killer ended in the cgroup, `oom` the times its own limit was reached. A kill with no `oom` is the machine's: the whole machine
ran out of memory, under the task's own limit. Its note says so, with the peak and the limit, and names fewer sessions at once
(`WF_MAX_CONCURRENT`) or the machine's memory, never a limit knob, since a higher limit squeezes the machine further. A check the
machine killed is no verdict on the work: the step's `retries:` runs it again as its check, never a session told to look at it. A
record written before `oom` was carried reads as a kill at the limit. A raised `memory:` reaches a new run, since a run freezes its
workflow; a raised `WF_MEMORY_LIMIT` or `WF_MEMORY_REQUEST` reaches every task not yet started once the daemon is restarted with it, a
queued one among them; a session already running keeps the size it started under.

**A session is admitted only while the memory it asks fits the machine.** What each asks is its request, a container's
`resources.requests.memory`: the daemon's `WF_MEMORY_REQUEST` for every task filed with none of its own (`defaultRequests`), and,
where it is unset, its limit, as Kubernetes defaults a request. The runtime admits a queued task while the requests of the tasks it holds
and this one's fit the machine's memory above a floor kept for the daemon and the machine, and while what the machine has available
covers it: `WF_MEMORY_RESERVED`, else an eighth of the machine, 1 GiB at least (`reservedFor`, `storeAdmission`). Both are Kubernetes
quantities read by `config.store.ts` (`memoryRequest`, `memoryReserved`), refused where they read none, and a request above
`WF_MEMORY_LIMIT` is refused; a refused one gives the engine neither. A task that does not fit waits, and one behind it that fits passes
it. `WF_MAX_CONCURRENT` still bounds each pool. A step held back says why in its note in `nemia get runs` (`admissionWords`):
`waits for memory: needs 2.5Gi, 1Gi free`, or `waits for a session slot: claude has 4 at work (WF_MAX_CONCURRENT)`.

**A run's first step does not wait for good.** A step after another is filed at `MOMENTUM`, above a run's first steps, so a run in flight
keeps its slot in the gap between two of its steps. Any step that has waited half an hour (`RAISED_AFTER_MS`, `status.ts`) goes at
`CHECK_PRIORITY`, the oldest filed first (the runtime's `raiseWaiting`, `storeAdmission`): above every other step, so the memory it waits
for is held for it, and a smaller step behind it no longer takes it.

**A turn a person waits on goes first, into room kept for it.** The next turn after a person answers a step, a try or a round they ask
for (`nemia retry`, `--round` among it: a `Retry` or a `Round` `by: 'ask'`) and an upgrade they start are filed, or answered, at
`ASKED_PRIORITY` (`status.ts`), above every filing of the work and below Nemia's own session; the run's own tries, a loop's `again`, a
merge's round and every check keep their momentum. The engine keeps room for that priority (`keptRoom`, `storeAdmission`): `WF_KEPT_TURNS`
places per pool beyond `WF_MAX_CONCURRENT` (1 when unset, 0 for none), and as many of a session's default ask of the machine's memory
(`WF_MEMORY_REQUEST`, else `WF_MEMORY_LIMIT`), which no other work is admitted into, but that a check, the install of a run's packages, or a line asked with `nemia exec`, may start in that memory, never in a
kept place (`memoryLentTo`): it ends and gives it back, where a session or a program would hold it. Nothing running is stopped for it. A queued step or
upgrade says why it waits, served as closed words (`queuedFor`: memory, a slot, or, for a step alone, the store paused) and said in `nemia get runs`'s note:
`waits for memory: needs 2Gi, 1.5Gi free, 2.5Gi kept for a person's turn (WF_KEPT_TURNS)`, or `waits for the store to resume: paused
(nemia resume)`.
`nemia service install --size auto` writes a request for the sessions that fits the machine with 3 GiB of room for one heavy check beside
them, and leaves `WF_CHECK_MEMORY_REQUEST` at its default; `nemia doctor` says when the
settings a daemon runs under cannot fit it (`memory-fit`: every session at once and one check beside them). Admission bounds what starts, not what grows, so on systemd `--size auto` also writes
`<name>-sessions.slice` beside the unit, its `MemoryMax=` at what the machine allocates (its memory less the floor), and points
`WF_CGROUP_PARENT` at it: sessions that grow together toward their limits are killed inside that slice, never the daemon or the
machine, as the kubelet holds every Pod to a node's allocatable memory. A slice `--env WF_CGROUP_PARENT` names is the person's: no
file is written, and a line names the `systemctl --user set-property` that caps it. `nemia doctor`'s `sessions-slice` piece reads the
slice's ceiling on every read and says when it has none or one above what the machine allocates (`ceilingFit`), naming the command
that sets it. An installed server keeps the settings its person wrote.

**A harness's fence is written under that harness's block**, named by its id, the shape a template writes (`src/template/layout.ts`):

```md
---
harness: claude
claude:
  fence:
    permissionMode: dontAsk
    tools: Read, Grep, Glob, Bash
    allowedTools: Bash(git log:*), Bash(git diff:*)
    disallowedTools: Bash(npm run build)
---
```

`claude:` takes `permissionMode`, `tools`, `allowedTools` and `disallowedTools`; `codex:` takes `sandbox` alone (`fenceKeysOf`, from
the runtime's `HARNESS_KNOBS`, and `HARNESS_FENCE_KEYS`, every harness's). A block holds `fence` and nothing else: `model`, `effort`
and `context` stay at the top level. A list in it is a comma string or a YAML list, as anywhere. The load reads the block into the same
keys as before, so nothing past it changed. Refused at load, each naming the file and the fix: a key the harness's fence does not take,
two blocks, a block for a harness the file does not run on (its own `harness:` line, its agent's, or `claude` without one), and the
same key written both at the top level and in the block. `renderStep` and `renderAgent` write the block alone.

**A template's tool list may take lines from a file of the template**: an item `{ path: <file> }` in an agent's fence list
(`allowedTools`, `disallowedTools`, `tools`) names a YAML list of strings in the template, each line with a comment saying why it is
there, so lines several agents share are written once. `nemia template lint` refuses an item whose file is missing, outside the
template, or no list of strings; the render writes the full list into the factory's tree, each item in its place and each line once
(`withSharedLines`, `src/template/shared-lines.ts`, whose laws `contracts/shared-lines.contract.ts` states), so a factory's agent file
and Claude Code read the whole fence, never a reference.

A fence key written at the top level is its former spelling, used until 2026-10-31, and it is still read, as the key in the block of the
file's harness (`FORMER_FENCE_KEYS`); `nemia start` prints a line naming each file that writes one. `nemia frontmatter rewrite
<folder>` moves each into its block, every value byte for byte (`fenceMoved`; a codex file's former `permissionMode:` lands as
`sandbox:`), each into the block of the harness whose fence takes it, and `--check` exits 1 where a move is due. A `permissionMode:`
whose harness the file does not say — no `harness:` line, and no agent beside it, as a step a factory hires its agent into — is left
where it is, still read, and named on a `kept:` line. Saving the file from the board writes the block too.

**No key is control flow.** No conditions, no expressions, no templating, and no loop a keyword
decides. That is the design, not a missing feature.

The interesting decisions in this kind of work — *is this good enough*, *did it do what was asked*
— are not predicates a workflow language could evaluate. They are judgements, and a judgement
belongs to a step with an agent in it. **The workflow is a team, not a program.** The prose is the
logic: `after` orders, `resume` continues, `check` measures, `retries` counts, `gate` waits for a person,
`output` declares, `produces` names it and `consumes` reads it, `loop` is the edge back and `rounds` counts it, `workspace` says which
directory a step works in (`place: git` or `place: folder`; `workspace: base` is refused), `slot` says whether the run is one the cap on runs in flight holds, and the rest say
who does the work and for how long. Whether the work goes round again is still a judgement: the looping step's own `again`
(*Going round again*, under the check).

The rule has one exception, and `again` was the first of it: **a route** (*Routes: a condition*, under the check). A condition
picks among names the folder declares in a closed list (`routes:`), never a value an expression computes; its answer is a fact — a
field of a signed closeout, the file a script's task wrote, or a judge's closeout — and the tick never evaluates anything: it reads
which name was said, as it reads `again`.

`permissionMode` and `sandbox` are the harness's words, checked against the harness the step runs on: Claude Code's permission
mode, and Codex's sandbox. `sandbox: read-only` runs the step `-s read-only`: it reads and runs commands and writes nothing, which is why
a reviewer that runs so hands its review on as its closeout. `retries` is how many times the run re-files
a step its check refused (*Trying again*, under the check).

### An agent is a node's attachment, and we pass it a brief: `agent:`

A step is a node of its workflow: a place, with its wiring (`after`, `loop`, `gate`, `workspace`, `check`), and typed data
handed in (`consumes:`) and out (`produces:`, typed by `output:`). What is attached to the node does the work, and the run passes it a brief. Today
the one attachment is an agent; a script, an HTTP call or a remote agent may be others later, and none is built. `agent:`
is never required, and a step without it is read exactly as before: its keys and its words are all its own.

An agent is written once, in `agents/` beside the workflow folders — `<repo>/workflows/agents/` for a repository's,
`~/.agent-workflows/workflows/agents/` for yours (`agentsDir`) — and named by every node it does the work of:

```md
---
description: Reviews a change read-only, as a second engineer would
harness: claude
model: claude-opus-5-6
output: review.schema.json   # beside the agent, in agents/
overridable: output, fence    # what a step may override of it
claude:
  fence:
    tools: Read, Grep, Glob, Bash
    permissionMode: dontAsk
---
Review the changes on this branch. Be specific about correctness, not style.
```

```md
---
after: implement
agent: reviewer
loop: implement
rounds: 3
---
```

Its keys are a role's — `harness`, `model`, `effort`, `context`, `permissionMode`, `sandbox`, `tools`, `disallowedTools`, `allowedTools`, `remote`,
`output`, the fence keys under the harness's block — and its own, `role:`, `description:`, `skills:`, `harnessPrompt:`, `mcp:` and
`overridable:`. A wiring key in an agent file is refused by name, saying it belongs on the step, and so
is `agent:` itself: an agent does not name another. Each value is read by the rules a step's is, and refused in the
agent's own name (`agents/reviewer.md: …`). A broken agent refuses only the steps that name it; one named that is not
there is refused listing the agents there are. A link in `agents/` is refused as a linked step is. `agents` is not a
workflow — the listings skip it, and a workflow named `agents` is refused by name.

At `wf start` each node is resolved and frozen on the run, and resolved afresh while the run has filed nothing — a run
waiting `--after` takes the folder as it stands at its first filing — and after that as its factory's `revisions` says: `follow`
resolves it on every pass, so each new filing (a step, a retry, a round) takes the revisions the files hold then, with no step added or
removed; `pinned`, the default, keeps it until a person types `nemia refresh`, which takes the newest revision of every kind for every
filing after it. Between those a pinned run never takes `agents/` again, from a worktree or
anywhere — it reads the files only to say how far it is behind them (`driftNow`: the run page's band, and the feed's `revisions
behind`), compared by digest with its pins and numbered at the definitions' revisions without a write: the agent's keys are the defaults, a key the step writes wins — a fence key only narrows the agent's, and `disallowedTools:`
adds to it (*Five layers*, below) —
and the refusals that depend on the harness read the merged keys and name the step. On codex, and on a step that continues another's
session (`resume:`), the brief is the agent's instructions, then your custom instructions for it, then the rules of the run's factory
(*Five layers*, below), then the step's own words, each after a blank line; on Claude Code the instructions, the custom instructions and
the factory's rules go after Claude Code's own prompt (*An agent rendered for Claude Code*, below) and the brief is the step's own words
alone. `renderStep`
writes a resolved step back as its file was: `agent:`, the keys the step set itself, and its own note, never the agent's — its
`disallowedTools:` without the denies its agent gave it (`StepAgent.agentDenies`), and no line where it only repeated them. `wf start` names
each node's agent beside it — `implement (implementer) → review (reviewer) → ship (shipper)` — and a node with nothing attached by its
name alone.

**The harness's properties are always a step's to override** (`HARNESS_PROPERTIES`, `src/workflow/fence.ts`): `model`, `effort`,
`context` and `harness`. **What shapes the agent's behaviour is the agent's to say: `overridable:`.** Its words are `OVERRIDABLE`:
`remote`, `output`, `fence`, `skills` and `mcp`; a harness property written on the line is refused, saying to take it off. `fence` stands for every fence key at once, and a
step's fence still only narrows its agent's; `skills` and `mcp` only add. A word not in the list is refused, naming it and the list. A
step whose own frontmatter sets something the line leaves out is refused at load (`offerRefusal`), naming the step, the key and the
agent: delete the step's line, or add the word to the agent's. This is judged on every load, from the files, the same for a step that
names its agent by `agent:` and one a factory hires it into: what the step overrides is its side of the agent on a step
(`StepAgent`, `overridesOf`). The keys a step sets over its agent's fence and composition are `OVERRIDE_KEYS`. An agent with no line
offers everything, as before the line, and `nemia start` prints a line for its file saying to add one. `overridable:` is the agent's
own key: no step takes it. A template carries it as the agent's spec's `overridable`, written back as the line when the template is
applied, and its lint refuses there a word not in the list. The Agent object serves it as `spec.overridable`, the line as written
(null for none), and a proposal or a write of the agent changes it there: left out, the file keeps its line; null takes it out. A
proposal whose Agent spec carries a key the Agent does not read is refused, naming the key.

#### Five layers: what shapes an agent, apart from its task

What an agent is told comes in five layers, each written by whoever owns it: the agent's instructions, the person's custom
instructions, the folder's files, the factory's rules and the step's policy. Their list, numbered by precedence, is said once, in the
`create-an-agent` skill (`packages/agent-orchestrator/skills/create-an-agent/SKILL.md`, *The five layers*), which every agent that writes
an agent is given; what follows is where each lives in this package.

- **The instructions** are the agent's own body, written once in its file.
- **The custom instructions** are kept in the person's store, one file per agent name, `$WF_ROOT/custom-instructions/<agent>.md`
  (`~/.agent-workflows/custom-instructions/<agent>.md` by default), never in the agent's folder, which may be the repository's; the
  same words reach whichever agent of that name a run finds. `wf agents custom <name> --file <path>` writes them (`--file -` reads
  stdin), `wf agents custom <name>` prints them, and `--clear` removes them; the board's page of an agent reads, writes and clears them
  through the same functions (`writeCustomInstructions`, `clearCustomInstructions`). Both refuse a name no place has, blank words, and a
  frontmatter block, in the same words; a frontmatter block written by hand, or a link, stops a start of every step naming the agent,
  naming the file. `wf start` reads them once and freezes them with the step (`StepAgent.customInstructions`).
- **The folder's files** (today `CLAUDE.md`, `AGENTS.md`) Nemia composes nothing of: the harness reads them as it would for a person.
- **The factory's rules** are one file a factory, `$WF_ROOT/factories/<name>/RULES.md`, kept in the store and never in a repository (a
  factory made from a template keeps it in its tree, `$WF_ROOT/factories/<name>/tree/RULES.md`, where a template carries it and an
  upgrade merges it as text). `nemia factory words <name> --rules <path>` writes them (`--rules -` reads stdin), `nemia factory words
  <name>` prints them (and the instruction), and `--clear-rules` removes them; the factory's Settings on the board reads, writes and clears them through the same
  command. A frontmatter block written by hand, a link or a folder in the file's place stops a start in the factory, naming the file.
  `nemia start` freezes them with every step of the run (`StepAgent.factoryRules`), and a session at work is told once what an edit
  of them changed (*A session at work is told its factory's new rules*, below). `NEMIA.md` is another file, Nemia's: no step is
  told it (*A factory's instruction*, below).
- **The step's policy** is the step's own words and keys; a step's `skills:` adds skills to its agent's, and takes none away (below).

A layer's number is precedence, not arrival: where two layers say different things, the higher number wins — the folder's facts over the
role's generic words, the factory over the folder, the step's process over the factory — and the task is above them all. The order the
words arrive in is Nemia's own and unchanged: the instructions, then the custom instructions, then the factory's rules, then the step's
policy, then the task, with the folder's files read by the harness itself wherever the agent works.

A session is told this. Each layer Nemia composes carries a heading naming its number and its owner (`headedLayers`), in the step's
rendered prompt and in the body a step on another harness is told in its brief; and every brief opens on the precedence itself
(`PRECEDENCE`), which names each layer by number and says the higher number wins — the one thing of Nemia's that lands after the
harness has told the session that the files of the folder it works in override everything, so it is read as the instruction it is. The
run page shows the same numbers (`toldLayers`).

**Where a new instruction goes.** Given something you want an agent to be told, ask these in order and stop at the first yes:

1. Does it hold for this role everywhere, whatever the work and whoever hires it? Then the agent's **instructions**.
2. Is it yours alone — how you want this role to work for you, in every factory? Then your **custom instructions**.
3. Does it hold for anyone working in this folder, agent or person, whatever they are doing? Then the **folder's files**.
4. Does it hold for every agent in this body of work, whichever step they do? Then the **factory's rules**.
5. Does it hold for this one position of this one process alone? Then the **step's policy**.

A procedure the role follows on every try is the role's: its instructions, by question 1. A skill is a procedure some tries need, or one several roles share, given to the agent or the step that needs it. Nor is a rule the machinery can refuse: that belongs
in a fence, a gate or a test, which holds whether or not the words were read.

A capability is routed the same way, and lands on a fence: one a role needs everywhere — reading a repository through git's read-only
commands, say — goes on each agent's own `allowedTools:`, in its `claude:` block's fence, by question 1, never left to a folder's `.claude/settings.json`. Those settings
bind whoever works in that folder and travel with no agent, so an agent that leans on them is fenced differently in the next factory; and
a step cannot make up the difference, since a step may narrow its agent's fence and never widen it (below).

The run page shows a step's layers apart, as the run froze them at `wf start` (`toldLayers`), never as the files read now: the agent's
instructions and its own skills, your custom instructions, the factory's rules where the run froze some, the step's policy and the
skills its `skills:` line adds, and the task, its brief after them. A skill the step adds is the step's layer, not its agent's: `wf start` freezes which they are (`StepAgent.addedSkills`),
so one both name stays the agent's, and the stats mark an added skill's change on the step, never on its agent.

Fences only tighten: a step may narrow its agent's fence, never widen it, and the loader refuses one that would (`fenceRefusal`). A
step's `disallowedTools:` adds to its agent's: the session is refused the step's own rules, then each of the agent's they do not cover,
so a step can never take one of its agent's denies away, and a deny added to the agent reaches every step that hires it. A step's
`tools:` and `allowedTools:` replace its agent's: its `tools:` may name only tools its agent's list has; its `allowedTools:` only what
its agent's rules allow. Its `permissionMode:` or `sandbox:` may be no wider than its
agent's, or than its harness's default when the agent names none: from narrowest, `plan`; `dontAsk`, `default` and `manual`;
`acceptEdits`; `auto`; `bypassPermissions` — and on codex `read-only`; `workspace-write`; `danger-full-access`. And it may not run a
fenced agent on the other harness, whose fence cannot be compared. Its `writable:` widens where its writes reach and never what it may
do, so it is refused over a fence that writes nothing (*A factory's other folders*, below). Before any of this, a step narrows its
agent's fence only where the agent's `overridable:` names `fence` (above). One rule covers another when it is the
same rule, a bare tool, a command prefix (`Bash(npm:*)` covers `Bash(npm test)`, never a command joined to another, `Bash(npm test &&
git push)`) or a path ending in `**` (`Edit(**)` covers `Edit(notes/**)`); anything else counts as wider. An agent's mode grants what it does unasked: from
`acceptEdits` up, an `Edit` inside its directory, and under `bypassPermissions` every rule. The board's try (`apps/api`) holds an
agent to its folder this way (`directoryFence`): `dontAsk`, or the agent's mode where narrower, allowed `Edit(**)` over a mode that edits
unasked and otherwise only the agent's rules inside the folder; an agent whose every rule reaches outside it is not tried, since a step
cannot allow nothing. A step that needs a wider fence needs another agent.

The tests' team (`test/fixtures/team/`) is written this way, and the
board's builder edits the node — which agent, its own keys and its note — showing the agent's values as placeholders.
The board's Agents page edits the agent itself (`writeAgent`, `removeAgent`): yours only, against the version it was read at, its result
schema with it, and never removed or renamed while a step beside it names it — the refusal names the steps.

#### What an agent says it can do: its card, generated from its skills

`description:` says what an agent is for in a line. What it can do is its card's skills, in the shape the
[A2A protocol](https://a2a-protocol.org/latest/specification/) gives an agent's `AgentSkill`, and nobody writes them: since agents card 2
(2026-09-25) the card has an entry for each skill the agent's `skills:` gives (below), in that order, read off the skill's SKILL.md
frontmatter (`cardSkills`, `skillEntryOf`):

```md
---
name: review-a-change
title: Review a change
description: Reads the diff read-only as a second engineer would and reports each finding by file and line.
tags: ["code", "review"]
examples: ["Use this when a change is written and nobody has read it yet."]
---
```

| entry | read from |
| --- | --- |
| `id` | the skill's folder name |
| `name` | `title:`, a key Claude Code ignores and the card alone reads; else the frontmatter's `name:`; else the id |
| `description` | `description:`, required — A2A marks it REQUIRED, and Claude Code lists a skill by it |
| `tags` | `tags:`, a list; the id when there is none, since A2A marks tags REQUIRED |
| `examples` | `examples:`, a list, only when given |

`applies:`, a one-line JSON list of globs of the checkout, is no card entry: `wf stats` reads it off the step's frozen copy, or the run's frozen home for a home skill, and
counts the tries that touched those paths against those that loaded the skill (*What the runs add up to*, above). Claude Code
ignores the key, and it is not Claude Code's `paths:`, which hides a skill from the listing until a matching file is read: a skill
with `applies:` is listed from the start, as any other.

An agent that gives no skills has one entry, made from its own description: its name as id and name, the description, and its
name as its tag. An agent with no description has no card. The frontmatter is read as YAML, as a step's is: `name`, `title` and
`description` each one text, a block scalar among them, and `tags` and `examples` each a YAML list of text, written in brackets or one
item a line under the key. A list where a text is read, a text where a list is, a map, an empty list or an empty item, and a card key
set twice are refused with the form to write; `skills-rendered.test.ts` holds this reading to js-yaml's on every SKILL.md the
repository has. A SKILL.md still in the former line form is refused at its line, as every frontmatter is. A skill that no place has, or whose SKILL.md cannot be read, is refused where a card is asked for, never at load.

The card was a hand-written `.json` beside the agent, named by `card:` (by `skills:` before 2026-09-25), until agents card 2. Both
lines are refused now, at load and on the board's save, saying what replaced them: delete the line and the file.

A skill on the card is description, not machinery. Nothing reads one to decide anything: no step is routed by a tag, no tool is
allowed or denied by an entry, and a card is *not* frozen on a run record — a run froze the keys that do the work, and what an agent
says it can do can be corrected without touching a run in flight. `agentVersion` digests each skill folder with the agent, so the
card moves with the version, and the board refuses a save against a stale read. The Claude Code skill is the machinery: the folder a
session loads through the `Skill` tool. The card entry is the sentence about it.

`wf agents` lists both places, each agent by its description with its skills under it, and the file of your custom instructions for it
when you have some (*Five layers*, above; `wf agents custom <name>`, or the agent's page on the board, prints, writes or clears them).
`wf agents card <name>` prints one in the shape of an A2A Agent Card, JSON on stdout and nothing else:

```
$ wf agents card reviewer
{ "name": "reviewer", "description": "…", "version": "313e05637e6e9d71",
  "capabilities": { "streaming": false, "pushNotifications": false, "extendedAgentCard": false },
  "defaultInputModes": ["text/plain"], "defaultOutputModes": ["application/json"], "skills": [ … ] }
reviewer (repo) — a card, not an address: nothing here serves this agent over A2A, so it declares no
interfaces and no security schemes.
```

Three things it is honest about. It is **not a valid Agent Card**: A2A marks `supportedInterfaces` REQUIRED, an
interface is a transport and a URL, and there is no URL — nothing here answers A2A, there is no `/.well-known/agent-card.json`,
and a card is left where a reader would have to be told it is only a description. That is why the last line goes to
stderr, where a pipe does not carry it. `capabilities` in A2A is protocol features — streaming, push notifications,
extensions — not reach, so all three are `false` and mean it. And `version` is the agent's revision in the definition index, not a semantic version: it moves when the agent's file, its result schema,
a view of it or one of its skills does, which is what the board needs it for.

`output:`, the result schema a step's closeout is held to, maps to no A2A field. A2A's nearest is a skill's
`outputModes`, which names media types, not a schema; `output:` stays a key of its own.

#### An agent rendered for Claude Code: `skills:` and `harnessPrompt:`

```md
---
description: Writes a short note on what it is asked about.
skills: write-a-note, mind-the-tone
harnessPrompt: no-coding
claude:
  fence:
    tools: Read, Edit, Skill
---
You write notes. Load `write-a-note` before you start.
```

A Claude Code step whose agent has instructions, custom instructions, skills or a `harnessPrompt:` other than `keep`, or whose factory has rules, is *rendered* at `wf start`, under
`frozen/<hex>/` in the store, kept once for every run that renders the same folder and named on the run's record by step (`agentFiles`; `agents/agents.ts`, `agentFilesOf` in `agents/agents.store.ts`), and filed with
Claude Code's flags for it in the engine's `config.claude` (docs/spike-2026-09-25-agents-skills.md says what each was measured to do):

- `prompt.md` — the instructions, then your custom instructions for the agent, then the factory's rules, then a line naming each skill by its namespaced name, then the whole text of each skill whose
  SKILL.md says `preload: true`. `--append-system-prompt-file` appends it to Claude Code's own prompt, which is kept (F1).
- `nemia-<agent>/` — a plugin of the step's own (`--plugin-dir`, F4, F5): `skills/<name>/`, each copied whole from where the load found
  it, so a session loads them with the `Skill` tool as `nemia-<agent>:<name>`, and nothing of the machine's own plugins is touched.
  The step's task names these copies and no other skill (the runtime's `enabledSkills`, `enabledSkillsOf`), a closed list rather than
  names turned off: Claude Code, given it through the Agent SDK (`Options.skills`), hides every other skill from the session and refuses
  it at the `Skill` tool — its own bundled ones, the repository's `.claude/skills/<name>`, a nested folder's, one another step of the
  same folder names, and any plugin's. A step whose agent renders no skill is given none, and so is one whose rendered folder is gone,
  which is told its skills whole in its brief. A step on a harness besides the default holds no closed list: it is given that
  harness's own skills (`'default'`), and no name is turned off. An agent's body or a skill's that says *load `look`* still reaches the copy: told so, a session calls
  `nemia-<agent>:look`, the one it is listed.
- `mcp:` — the MCP servers its sessions load, by the names its factory holds them under: its record's, and the library servers it added
  (*A factory's MCP servers, remote and local*), comma-separated: `mcp: playwright`. No `.mcp.json` is read, a repository's or a home's.
  A session loads the servers its agent and its step name and no other: where neither has a line it loads none, and neither does a
  step with no agent.
  The run hands the runtime the servers whole (`mcp`). A name the factory does not hold is refused where it is written, and at a start
  (*A name the factory does not hold*, below). A Codex step is handed the same entries as
  `-c mcp_servers=…`. Loading a server allows none of its tools: the agent's fence still decides. Refused at load: a line that names
  no server, an empty name, a name twice, and any name on a step a remote agent runs, which loads what its operator configured. A
  step's own `mcp:` line adds to its agent's (below). A run started before the key loads none.
- `harnessPrompt:` — what becomes of the harness's own prompt, Claude Code's system prompt. `keep`, or no line, keeps it and appends
  the instructions after it; `no-coding` does too, less Claude Code's coding instructions, through an output style in the plugin that
  says `keep-coding-instructions: false`, chosen by its namespaced name in `--settings` (a bare name is echoed and not applied, F16,
  F17); `replace` puts the instructions in its place (`--system-prompt-file`, F15). Its former line,
  `systemPrompt: default | no-coding | own`, is still read — `default` as `keep`, `own` as `replace` — in an agent file and on a run
  frozen before the rename, and `wf start` names each file still on it; nothing writes it. Both lines in one file are refused, and so is
  a former word under the new key.

Rendered or not, a step's job reads its checkout's settings and never the operator's. The runtime spawns every job with `--setting-sources
project` (the runtime's README, *Settings: the checkout's, never the operator's*). So what a step needs is said where the run
carries it. A rule goes in the repository's `.claude/settings.json` or on the step (`allowedTools:`). A rule in a checkout's
`.claude/settings.local.json`, where "don't ask again" writes, reaches no step's session. Every step on a harness fenced by a permission mode is filed the artifacts folder of each
step it comes after, through `after:` and on, mounted read-only (`handedMounts`): it reads what they handed over, a picture included,
and writes none of it in any mode, and its brief names each by its path (`mountsLine`). Its own folder, where `WF_STEP_FILES` points
and its tools save their snapshots and screenshots, is mounted for a step whose mode writes outside its directory only by
rule, so its Read, Grep and Glob reach them, and its own rules say what it writes there (`ownMounts`, `ruled`); a step in a wider mode,
which writes there already, has it for the wall alone (`backendOnly`), its access as it was. On a machine that walls its sessions the
folder is writable to its session in every mode. There a repository step's session is given, for the wall alone, what its workspace needs
besides itself, as the run's place answers it when the session is filed (`beside`, `besideMounts`): a folder the place says is written
is writable, and read-only for a step whose fence writes nothing; the rest, the person's git configuration among it, is read-only. A
place that does not answer leaves the step unfiled, and the next pass asks again. The folder of a step it does not come after is not mounted. A step's
`model:` and `effort:` go on
the step or its agent, or it gets Claude Code's default rather than whatever the person running `wf up` set. And a repository whose commits
must carry no `Co-Authored-By` trailer says `attribution` in its settings, as this one does. The skills a step is listed are its plugin's alone: none of Claude
Code's bundled ones, none of the repository's, none from `~/.claude/skills` and none of the operator's plugins (`enabledSkills`).

`skills:` names skills, each lowercase words joined by dashes. A skill is a folder holding a `SKILL.md`, looked for in `skills/`
beside `agents/` in each place agents are, in order: the workflow's own folder of agents' parent, then the repository's `.claude/`
(`.claude/agents/`, `.claude/skills/`), then the store's `workflows/`. The first place that has a name wins, so the repository's
wins over the store's, and a workflow of the store finds its own first. A name one repository has in both `workflows/` and `.claude/`
is refused, naming both. A folder team, which has no repository, reads the `.claude/` of the directory it was started from. Where no
place has a name, Nemia's own skills are looked in last: its builtin skills (`skills/`,
`BUILTIN_SKILLS`). A step still names every skill it takes: nothing of Nemia's loads unnamed.

The store's `workflows/` and Nemia's builtins are the store's library, served in no namespace (`/api/skills`, `/api/agents`,
`/api/mcpservers`, `/api/workflows`), and a factory reads from it only what it has added. An agent or an MCP server is added with `nemia library add <kind> <name> --factory
<factory>`, a LibraryAdd of its namespace, recorded in `factories/<name>/library.json`: a factory with no such record reads the library
whole, its adds derived from the agents its steps run, and its first add writes those with the new one, so nothing it ran is lost. A
record that does not read gates every name. `nemia get libraryadds -n <factory>` lists a factory's adds, each `resolved`, `shadowed` by
its own tree or repository, `missing` from the library or `behind` it, the last two with the fix. An agent and a remote server are read
from the library at each use. **A local server is a copy**, since it is a program the factory's steps start: the add holds it
(`spec.server`), its steps run it until the server is added again, and it stays theirs where the library drops it. An add sends the server
its caller was shown, a remote one too, and is refused `Conflict` where the library holds another local one by then; a proposal of a local
one carries the server filled in, so its approval writes what was read. Each add is a row of the definition index (`<factory>/libraryadd/<kind>.<name>`), so its
`resourceVersion` moves with its copy. A skill is no add: it is a row of the factory's list of skills
(`factories/<name>/skills.json`, a SkillUse of its namespace, `nemia skills use <name> --gets <every-run|one-repository|named>
--factory <factory>`), which says who gets it, holds the library skills the factory uses, and is written by the daemon at its start from
the skills the factory's agents and steps name. `nemia get skilluses -n <factory>` lists it, each row `listed` or `missing` with the fix.
`agentVersion` digests each skill it gives, every file of its folder, so an edit moves the agent's version and the board's save
refuses a stale read.

A name on `skills:`, an agent's or a step's, has a second form: `folder:name`, the skill `name` of the repository's folder `folder`, as
the harness names a nested folder's skill (`packages/ui:ds-build`). It is read from `<repository>/<folder>/.claude/skills/<name>` because
the line says so: no folder is walked, nothing declares it, and a bare name is always a skill of the places above, never a nested
folder's. It is refused by name where that folder holds no such skill, where the folder is reached through a link that leaves the
repository, and where nothing is read with a repository; its links follow the one rule for a link, bounded by the folder its line names.
The factory's list of skills holds a row for each its agents and steps name so, by the name as written and always `named`, and none for a
nested skill nothing names.
The run freezes it as `skills/<name>` in the step's plugin and the session loads it as `nemia-<agent>:<name>`, while the frozen
record, the versions, the rules, the stats' loaded skills and the brief of an unrendered step say it as its line writes it. A session
loads a skill by its bare name, so one step holds one skill of a name, through its line, its agent's or both, and a second is refused at
load naming both; two steps of one run may each hold one. `--settings` turns off the bare name and the line's name, on every step of the
folder: a step that names no skill of a folder is listed none of them either. A template names
such a skill and never carries it: its check passes the name, its export leaves the skill out and says so, and a start on a repository
that lacks it is refused by name; an agent copied into the library keeps the name, and no skill is filed for it.

A step with an agent may write `skills:` too: skills this position asks of whoever fills it, added to its agent's. They are found
where the agent's are, frozen with the step at `wf start`, and the session is given the agent's skills, then the step's, each once; a
step never takes one of its agent's away, so naming a few of them changes nothing. `renderStep` writes the step's own line back as it
wrote it, never its agent's, and the board's step form shows it as a plain list. The board's version digests each skill a step adds.

A step with an agent may write `mcp:` as well: servers of its factory this position needs, added to its agent's, so
an agent's file need name nothing of one repository. The session loads the agent's servers, then the step's, each once (frozen with
the step at `wf start` as one list), and the line only adds: no step takes a server of its agent's away. Loading one allows none of
its tools, so the line asks nothing of the fence. Refused at load as the agent's line is — no server, an empty name, a name twice, a
step a remote agent runs — and on a step with no agent, which has no servers to add to. A template carries the line as the step file's own `mcp:`, which the render fills, and the board's step form shows it as a plain list beside `skills:`.

A subagent Claude Code's `/agents` wizard wrote into `.claude/agents/` runs as it is: its `name`, `description`, `tools` and `model`
are the run's keys, and its `color` is read and ignored (`CLAUDE_CODE_IGNORED`) — it colours a name in Claude Code and holds nothing
back — and is not written back by the board's save. Claude Code's keys that change what a session may do or has, which a run does not
carry to its sessions, are refused by name, each with what does that in a run (`maxTurns`, `mcpServers`, for which the `mcp:` line
names the factory's servers, `hooks`, `memory`, `isolation`), and so is `model: inherit`, since a step's session has no conversation to take a model from.

Refused at load, each in the name of the agent or of the step that names it (`composedRefusal`, `autoRefusal`): a skill no place has,
naming each place looked in; skills with no `Skill` in the step's `tools:` or with `Skill` in its `disallowedTools:`, since a skill a
session cannot load is a name in its prompt (F11); skills or a harness prompt on codex, which is handed the instructions in its brief
as before; skills or a harness prompt on a step that continues another's session, which keeps its own (F13); `harnessPrompt: replace` on
an agent with no instructions; and a Claude Code step that runs in `auto` — written, or the runtime's default when it names no mode —
on a model whose row in the harness's list says it does not keep `auto` (`supportsAutoMode`, recorded by the daemon: `models.json`), where it runs in `default` and a job then denies every call `default` would ask about (F21). A `wf retry --model` onto one of those models, from the terminal or the board, is refused the same way (`retryRefusal`, through `modelJudged`), since the step's mode is frozen with the run. A step's own `skills:` is refused, naming the
step, the skill and the fix: on a step with no agent (a factory's hire is one); a skill it adds that its agent's fence keeps from
loading — `tools:` without `Skill`, or a `disallowedTools:` rule covering `Skill` or `Skill(<skill>)` — since a step never widens its
agent's fence (`addedSkillsRefusal`); and one no place has, naming each place looked in.

A run whose rendered folder was removed by hand is filed as a step was before: the instructions in its brief, and no flag naming a
file that is not there. With no plugin there is nothing to load, so the brief tells each of the agent's skills whole after the
instructions, read again from where a start of the run's folder finds them — an edit made since `wf start` reaches it, and a folder run,
which keeps no repository, finds none in the one it was started in — or says which it could not tell and why (`unrendered`, `toldOf`, through the Skill door).

An agent that gives skills keeps its role and its limits in its body and says when to load each; each entry of its card is a skill,
the procedure the entry describes, as the tests' team does (`test/fixtures/team/`). `test/skills-rendered.test.ts` reads every
SKILL.md's frontmatter as YAML and holds it to its card entry.

### What a step may have: `tools:` and `effort:`

```md
---
after: implement
effort: high
claude:
  fence:
    # The only tools the session has. Bash is there for `git diff` and `npm test`; nothing that edits.
    tools: Read, Grep, Glob, Bash
---
Review the change in this workspace as a second engineer would.
```

`tools:` is the harness's tool names, comma-separated, and they are the only tools the session has.
Claude Code is given exactly the list as `--tools`, where a tool not on it does not exist for the
session — not `--allowedTools`, where an unapproved one is still there to try. The list names Claude
Code's built-in tools; the MCP servers its agent and its own line name (`mcp:`) are not on it. Refused at load: a line
that names no tool; an entry with a space or a comma inside (`Read Grep Glob`, or `Bash(git diff:*)`, a rule where a tool goes) —
`[Read, Grep]` is a YAML list, and reads as `Read, Grep`; and any `tools:` on codex, the orchestrator's own rule, since the runtime
takes the list there and Codex ignores it. Codex has no tool list, only
one shell in a sandbox, so its fence is `sandbox:`, and `read-only` writes nothing.

`effort:` is one word the step's harness takes: `low`, `medium`, `high`, `xhigh` or `max` on Claude Code,
and `none` and `minimal` besides on codex. Another word is refused at `wf start`, in the runtime's words after the
step's line, as a permission mode is. Refusing it there matters more than usual: Claude Code itself only warns about
an effort it does not know, and runs at its default.

Both go to the engine on every filing of the step: the first, each try and each round. Without them, the
step has the harness's own tools at its own effort.

### How much a session keeps in mind: `context:`

```md
---
# Compact past about 200k tokens rather than read the whole conversation again on every call.
context: 200k
---
```

`context:` is the session's context window, in tokens, written as a person writes it — `200k`, `150000`, `1M` — and
read once into the number, which the engine is handed as `contextTokens` and Claude Code as `--autocompact`. Past about
the window the session compacts its conversation, a summary in place of what it read, and carries on; without the line it
runs on the model's whole window, and a long session reads everything it ever read again on every call. `renderStep`
writes it back in one canonical form, not as it was written: thousands with `k` (`150000` is `150k`, `1M` is `1000k`),
and digits for a number that is not a whole thousand. Refused at load: a value that is not a number of tokens (`200 k`,
`1.5M`, `200,000`). A window outside what the harness takes, and any `context:` on codex, whose `codex exec` has no
such knob, are the runtime's to refuse, in its words, at `wf start`.

It goes to the engine on every filing of the step, as `effort:` does, and **a session keeps one window**: a continue, an
answer, a `retries:` try and a round each continue the session on the window it was started with, and a step that
continues another's session (`resume:`) is filed with that session's window — without a line of its own it inherits it,
and one with another is refused at load (`sessionContext`). Claude Code's resumed copy of a session keeps only the flags it
is given, so a continuation filed with none would run on the model's whole window again; the window is not part of the
cached prompt, so keeping it costs nothing there (`test/session-cache.test.ts` walks the chain). A window small enough that one turn's reads refill
it stops the session: Claude Code says the autocompact is thrashing, and the session waits, `blocked` (agent-runtime's open
issue 26, measured on a 100k window with 22k-token reads).

### What a step may not have: `disallowedTools:`

```md
---
after: implement
claude:
  fence:
    tools: Read, Grep, Glob, Bash
    permissionMode: dontAsk
    # The settings allow both for implement's check, and both write into the workspace. A deny beats an allow.
    disallowedTools: Bash(npm run build), Bash(npm run e2e)
---
Review the change in this workspace as a second engineer would.
```

A checker may still see the change in a browser: `npm run board:serve` builds outside the workspace and serves it on ports and a
store of its own, and `npm run board:stop` ends it. A deny may also match one parameter of an MCP tool, `Tool(param:value)`, as
`mcp__playwright__browser_navigate(url:*:8787*)` refuses the live board's port and no other address.

`disallowedTools:` is Claude Code's permission rules, comma-separated: a tool, `SendMessage`, or a tool and what
it may not run, `Bash(npm run build)`. The engine gives Claude Code the list as `--disallowedTools` on every
filing of the step (the first, each try and each round), and a deny beats every allow: the checkout's
`.claude/settings.json`, and the permission mode. `tools:` says which tools a session has; `disallowedTools:`
takes back what it may not do with them. So a step in `dontAsk` is kept from a command the settings allow
for another step's sake by machinery, not by a sentence in its brief. A reviewer can be denied
`npm run build` and `npm run e2e`, which an implementer's check needs and which write into the workspace — those two
commands, and not the build and the e2e by another name (below) — and an implementer `SendMessage`, `CronCreate`, `CronDelete`
and `RemoteTrigger`, which no step needs.

**A step's line adds to its agent's.** A step that names an agent writes only the denies it adds: the session is refused the step's
own rules, in their order, then each of its agent's that none of them covers. So when the team tightens an agent — a deny added to its
file — every step that hires it, and every copy of a step line written before, gets the new deny and still loads; a step can never take
one of its agent's away, and one that needs fewer needs another agent. A line written when a step's list replaced its agent's, repeating
every one of them, reads as the same list, and a run frozen before the change is filed with the list it was frozen with. Written back
(`renderStep`, the board's save), a step's line holds its own rules alone.

Refused at load: a line that names no rule; an entry with a comma inside it (`Bash(git push, git reset)`
would reach the harness as two halves of a rule, so write two rules); an entry that is not one rule
(`SendMessage CronCreate`, a quoted name, an unclosed parenthesis). Any `disallowedTools:` on codex, which has
no tool list, so its fence is `sandbox:`, is the runtime's to refuse at `wf start`. A Bash rule matches as Claude Code matches it:
`Bash(npm run build)` is that command, as the settings' allow of the same words is.

**A deny closes a command, not an allow.** This repository's settings also allow `Bash(npx turbo run test:*)`
and `Bash(npx vitest run:*)` for the suite, and those run the build and the e2e by other names:
`npx turbo run test build` and `npx vitest run --project=look` from `apps/web`. No deny list closes an allow that runs
any task or any file (`npx vitest run` takes any filter, project or config, so a rule on the file's path is walked around). What keeps a
reviewer from those is the allow narrowed in `.claude/settings.json`, which this package does not own; until
then, only a sentence in the reviewer's brief.

**The engine is the source of these words.** The load keeps no copy of the permission modes, sandboxes, efforts and
windows each harness takes: `wf start` and `wf retry` ask the runtime's `configRefusal` of every step's filed
config before anything is written, and say its words after the step's line (`configRefused`). The board's form offers
the runtime's own lists (`HARNESS_CHOICES`, through the runtime's vocabulary door, `agent-runtime/vocabulary`). The load
keeps only what the runtime cannot refuse: `tools:` on codex, `skills:` and `harnessPrompt:` on codex or a remote agent, and `sandbox:` on Claude Code, which
would be filed as a mode. Before the runtime's words, `nemia start` refuses a store, `WF_ROOT`, whose path a permission
rule a step would be filed cannot carry — the folders handed to a step, the inbox — in
the store's own words, naming `WF_ROOT` and the fix (`storeRootRefusal`); which characters a rule cannot carry is the runtime's
answer (`unruledIn`, through `agent-runtime/vocabulary`).

### Every step a job

A step on `claude` runs as a **job** on the Agent SDK, which works its brief to the end and exits. Its end is its result, it keeps a
spend cap (`budget:`, below), and it asks nobody in any mode — a call its mode would ask about is denied, recorded on the attempt, and
the session carries on (agent-runtime's issue 28, M1). A person can still tell it something while it works: `wf say` writes to it
until its result (issue 29), and `remote: true` bridges it to claude.ai (below). A session that must outlive a brief is the runtime's
long-lived task, `restartPolicy: 'Always'`, which no step files: Nemia's keeper files hers.

`background:`, which once ran a step's sessions as Claude Code background sessions, is refused at load by name, in a step's file, an
agent's and a factory's alike: delete the line, and the step runs as a job on the Agent SDK. So is `harness: claude-detached`, the
`claude -p` road, by the same fix. A run frozen with `background: true` still reads (`FrozenStepSchema`), and its step is filed as a
job.

### When a denied call stops a step: `denials:`

```md
---
denials: fail   # a try the harness denied a call is not passed on
claude:
  fence:
    permissionMode: dontAsk
    allowedTools: Edit(**)
---
Write the note.
```

A job's denied calls are recorded on its attempt and said beside the step (`wf get runs`, `wf decide`, the board), and by default
they decide nothing: the session carried on without the call, signed off, and its work is passed on like any other. A step
that says `denials: fail` is not passed on after a denial. The try reads `denied`: nothing after it is filed, its check is
not run, `retries:` spends nothing on it and never retries it, and the run waits on you (`DENIED, waiting on you` in
`wf decide`), as it does for a step that did not sign.

The run's `allowedTools:` is frozen on its record at `wf start`, so another try of the same run is denied the same call again. What
`wf decide` offers says both ways out: the rule to add to the folder's `allowedTools:` for a new run, and `wf retry <run> <step>
--fresh`, a new session whose brief names what the last one was denied and tells it to do without (or `wf retry <run> <step>`
to continue the session; never `--recheck`, since no check ran). A denied `Bash(npm)` is offered as `Bash(npm:*)` (the
runtime keeps a command's first word), and a denied write, by any file-editing tool, as `Edit(<path>)`: Claude Code matches
every file write against `Edit` rules alone. A path in the step's own directory is offered from it, `Edit(notes.md)`, since
the next run's step works in a worktree named by its own id; any other absolute path is written `//path`, with this run's id
as `*`. A call the step's own `disallowedTools:` may have denied is offered no rule, since a deny beats every allow: the offer names
the deny rule instead. A call nobody judged (`not checked: …`) is offered no rule either: none decided it, and a new try may pass; it
stops a step that says `denials: fail` all the same, which went without the call. There is no verb that widens `allowedTools:` on a
live run.

Refused at load: any word but `fail`, and the key on `codex`, which records no denials (its fence is the sandbox): there the line
would never stop anything.

### Who may drive a step's session: `remote:`

```md
---
remote: true     # every session of this step is bridged to claude.ai, and can be driven from a phone
---
Implement what was asked, in this repository.
```

`remote: true` is carried on every filing of the step — the first, each try and each round — as Claude Code's own flag, `config.claude.remoteControl`
(a harness argument of its own, `remoteControl`, until 2026-09-25), so the runtime opens Remote Control on the job's session as it starts and it is listed in the web's agents view (agent-runtime's README, *Reachable
from a phone*). There anyone signed in to the account can **drive** it — type into it, answer its prompts, stop it — from a browser or a
phone, and not only watch it. So it is a deliberate setting, never a default: a step without the line, or with `remote: false`, is not
bridged, and a step's check never is.

Refused at load: any word but `true` or `false` — `remote: yes` is refused by name — an empty value, and the line twice. Refused at
`wf start`, with nothing written, on a harness the runtime refuses `claude.remoteControl` for, in the runtime's words after the
`remote: true` line (`configRefused`): `codex` runs a prompt and exits, and only a Claude Code session, on `claude`, is bridged. `wf get runs`
and `wf decide` say nothing of it yet; the board's facts of the step draw its web link, or why it is not up, read off its task's view
(`bridgeOf`).

### What a step may spend: `budget:`

```md
---
check: npm test && npm run typecheck
retries: 1
budget: 5        # dollars: the most this step's tries may cost together
---
Implement what was asked, in this repository.
```

`budget:` is dollars, `budget: 5` or `budget: 2.50`: the most the step's tries may cost together, every try and every round of it.
Refused at load, naming the fix: `0`, a negative, a word, an amount written with its unit (`$5`, with `budget: 5` to write instead) and
an empty value. Any `budget:` on codex is refused at `wf start`, in the runtime's words — `codex exec` has no spend cap, and reports no
cost to cap. It is
frozen on the run with every other key.

The cost is the engine's: what the harness priced each attempt at, read once the attempt has ended (agent-runtime's README, *What an
attempt consumed*). What the key does turns on what the harness can keep:

| harness | while a try runs | once a try has ended |
|---|---|---|
| `claude`, a job | what is left of the cap in force — the cap less what the step's tries have cost — goes to the engine as `config.budgetUsd` on every filing — a harness argument the runtime judges nothing of — so the harness ends the session once the tries together reach the cap, past it by up to the response that crosses it: the runtime settles the task as its harness ended it, carrying the cut as `limit: 'budget'` on the attempt, and the run reads the step as `budget exhausted` (`taskSpend`, `ownStatus`). | the run adds up what the step's tries cost, and past the cap files nothing more for the step on its own word |
| `codex` | refused at `wf start` | — |

A step reads **`over budget`** — `over budget $4.20 of $3` in `wf get runs` — when its ended tries have together cost the cap in force or
more, so nothing is left and any session would spend past it, and another session of it is the way on: its last try ended without letting
what waits on it run (its check refused; it ended unsigned, failed or stopped; or it signed off blocked and its session settled), or its
loop asks for a round that would file it again.

- **`retries:` files no try of it, and no round of its loop goes, on the run's word.** Spending past the cap on its own word is what a
  cap forbids. A looping step whose round would file a step over its budget reads `over budget` too, naming that step (`over budget —
  implement $4.20 of $3`), so what waits on the loop is not filed.
- **A person raises the cap:** `wf retry <run> <step> --budget <amount>` for a try, `nemia retry <run> [<step>] --round --budget <amount>`
  for a round. Each is refused by name without `--budget`, or with one not above what the step has cost. A try takes `--budget` on any step
  with a `budget:` that waits on a person — blocked, failed or stopped as much as over its budget — above its cap in force and what it
  has cost: a raise only ever raises. `--budget` on a step with no `budget:` is refused, which has no cap to raise; so is one on a step
  the run tries again itself, and on `--recheck`, which files no session: a recheck costs nothing and needs none. The raise
  rides on the ask, and the tick keeps it on the try the ask replaced (`EarlierTry.budget`). It is in force from that try on, and a try
  that passes the new cap is held again. Once a round is asked with a raise above what was spent, no step of its loop reads `over budget`
  on the passes before the tick files it: `wf get runs` shows each step's own word and the round asked, and `wf decide` says still running.
- **A check that did not finish holds nothing.** Killed at its deadline or stopped, it said nothing of the work, and its way on is the
  check again, which costs nothing: the step reads `failed ✗ check (unfinished)` as it would without a budget, and `wf decide` offers
  `--recheck` first, saying that a new session of it needs `--budget`.
- **A step that did the work keeps its word.** Verified or unverified, and not asked for again, a step over its budget still lets what
  waits on it run: nothing more would be filed for it anyway.
- **A try's brief says why its last try ended** — unsigned, failed, its check — and, beside that, that its tries had reached the budget
  and a person raised it. Being over budget is why nothing was filed, not what the session has to fix.

Only what the engine measured counts, so a step with a budget whose tries have no cost on them reads as it would without one. The rule is
the same on every Claude Code step — the tries together, against the cap — and the harness keeps it too, each session handed what is left.

**A factory sets a cost line per workflow.** `nemia edit factories/<factory>` writes what a run of a workflow
the factory offers may cost before its gate says so (`costLines` in the factory's own file, never a template's; `cost-line rm` takes it
back, and a workflow with a line is not detached until it is). It is frozen on a run at its start (`Run.costLine`), so a line set later
reaches the runs started after it. At each gate that sets budgets, the most the run may cost under its caps — what it has spent, each
step at the larger of its cap and its cost — is read against the line (`pastTheLine`); past it, the gate says so beside the caps, in
one sentence the board and `nemia decide` show as it is (`GateBudgets.line`), and no rule of auto approves that gate unasked
(`withinBudget`). The line cuts nothing: a step's cap still ends its session, and a rule's `under` keeps its own amount of what the run
has spent. While a gate's proposed budgets wait, the Run also says beside each cap the median and p90 of what recent finished runs of
the workflow cost that step (`GateBudget.measured`, `costsRead`): null where none measured it, and in a list. The approval keeps those figures
(`Approval.measured`), and the gate serves them from there afterwards; one given before they were kept, or whose read of them failed,
serves null.

**A resumed session is charged its own spend.** A try, a round or a gate's answer that continues a session is a new task filed with
`resumeFrom` — a resumed job on the Agent SDK — and handed what is left of the cap. A resume's cap bounds its own spend, not its
session's (M5), and it prints its parent's cost on in its own (M2): the engine takes the parent's off, so each attempt's cost is what that
session spent, and the tries add up to the step's spend once (agent-runtime's issue 4). A resume of a session that was not a job of
the engine's — a `--bg` try from before stage 2 part 2 — records no cost, and the step's spend reads `≥` that far.

## What one step knows of another

A run cuts one git worktree and every step works in it, so the handoff is the workspace — the way
it is between two engineers. A later step is told:

- its own prose
- **the original request** (the spec — you cannot judge completeness without it), and the files a person gave
  the run with it (`wf start --input`), by name, in one line under it
- what its workspace is, as its run's place says it (`PlaceDeclared.contract`), under `## Your workspace`: a fact of the run, told to every step that starts a session of its own and never to a remote agent
- where to look: `git diff <baseRef>`, and who was there before it
- what a step it waits on declared in its closeout — **only if it asks**, with `consumes:` (below)
- in a round of a loop, what the loop hands on: the reviewer's findings to the step it loops back to,
  and that step's replies to the next reviewer (*Going round again*)
- on the first steps of a run that waited on runs (`--after`, or a card of `wf start <folder>`): what those runs
  concluded, under `## From run <id>` (below)
- after a gate a person approved: the approval and the words given with it, under `## Approved`
  ([*A gate*](#a-gate-a-handoff-that-waits-for-a-person--gate---gate-and-wf-approve))
- before a gate: each step after it at which the run waits on a person's approval, its workflow's `gate: true` and the run's own
  `--gate` or card's `gate:` alike, under `## Gates after you` (`gatesAfterSection`), since its note was written before anyone
  chose the run's gates
- after a step a person sent back with an answer (`wf retry --message`): each answer, its step, try and time,
  fenced as data, under `## Answered`, in the order given; the answered step itself reads its own as `## Your answer`

And deliberately **not** told: the previous step's transcript, reasoning, or self-assessment.

The reason is what a pull request already demonstrates. A PR description is not the author's
transcript — it is an artifact the author *chose* to produce, and the reviewer judges the diff
rather than the author's account of it. Passing the implementer's reasoning to the reviewer would
anchor it on the very context that produced the work, and would put unverifiable claims next to
verifiable evidence. So: **intent and artifacts travel, process does not.** A step that wants to
say something to the next one writes a file, deliberately, like a person would — or declares it.

### The closeout's envelope

Every closeout is asked for in one versioned envelope, `apiVersion: "nemia/v1"`: `outcome`; `summary`, one line of at most 120
characters; `body`, markdown or null; `artifacts`, each a file `{path, says, before}` or a value `{name, value}`, shown labelled and as
a link when it is an http(s) address; and `needs`, only with `outcome: blocked` — a `done` closeout with a `needs` is refused and asked again,
once a round, as a closeout naming a file the run does not have is. A summary is never refused for its length: every reader cuts it
to a line at a word with an ellipsis, and the whole text leads the body. A closeout given before the envelope (no `apiVersion`) is
read as v0 and converted on read — its first line the summary, its whole summary the body, its strings file artifacts — and nothing
stored is rewritten.

When a step signs off, the tick writes its closeout in v1's shape, its files by absolute path and its declared output beside the
envelope, as `closeout.json` in its files directory; the name is the run's, and a closeout that names it is refused. A later step's
brief names each earlier step's folder and says once what `closeout.json` holds, listing a folder's files only where it holds none, as a
folder handed before the file was written does.

### Why a file is handed on, and its before

A file of `artifacts` carries two words besides its `path`, each required and nullable in the strict schema, as `needs` is: `says`, one
sentence on why it is handed on, and `before`, the path of the picture it is the after of. Both read as absent where they are null or
empty, and in a closeout given before they were asked (`{path}`, or a bare string).

The run works out the pair of each picture a closeout named (`beforeBy` and `beforesTaken`, `contracts/file-before.contract.ts`), by the
first of these that answers:

1. **What the step says**: another picture of the closeout, else a path of the repository, read at the run's base. A file that names its
   own path means that path at the base.
2. **The same path at the run's base**, where the picture there differs from the one the run collected.
3. **The name**: `x-before` beside `x-after`, both named, in one folder and with one extension.

One before goes to one after, no file is its own before, and none is both a before and an after: where two claim one, the first in that
order has it. A picture the base lacks is single. A `before` that cannot be read, a path neither the closeout nor the base has, is not
refused: the picture stays single and shows the path as the step wrote it, and nothing is guessed in its place. A picture named by an
absolute path in the step's files directory has no path in the repository, so no before at the base but one its step names.

One function reads the facts and lays the pairs, `filesPaired`, and every reader takes them from it: `before` on the after (`path`,
`from`, which is `closeout` or `base`, and `url`; `path` alone, as the step wrote it, where it could not be read or another file has it) and `beforeOf` on a before the closeout named.
They are the step's read of the api where its files are asked (`pairedTries`), `nemia step`, `nemia decide` and the `closeout.json`
handed to the next step. It asks the run's place once for the sizes at the base, and once more for the bytes of the pictures whose size
is the same there, whatever their number; the run object, the lists and the watches ask nothing for it. A place that is not heard within
10 s leaves the pictures with no before at the base: a read asks again the next time, and `closeout.json`, written once, does not.

### Handoffs: `output:`, `produces:` and `consumes:`

A node says what it makes and what it reads; the run works out the order. `output:` declares the fields, `produces:` names the handoff they make up, and `consumes:` names the handoffs a node reads. Two steps of a workflow for a change to a web app:

```md
---
harness: claude
check: npm test && npm run typecheck && npm run build && if [ -n "${WF_BASE_REF:-}" ]; then echo "wf check: no e2e in a round's check; it runs once, on the merged tree, where no WF_BASE_REF is set"; else npm run e2e; fi
produces: implement
output: implement.schema.json   # screenshots, pages
---
Implement what was asked, in this repository. It changes what a person sees in the web app. …
```

```md
---
harness: claude
consumes: implement
output: review.schema.json      # findings, and again: boolean
loop: implement
rounds: 3
claude:
  fence:
    tools: Read, Grep, Glob, Bash
    permissionMode: dontAsk
    disallowedTools: Bash(npm run build), Bash(npm run e2e)
---
Review the change in this workspace as a second engineer would, and look at it as a person who opens the web app would. …
```

- **`output: <file>`** names a JSON Schema beside the step, relative to the workflow folder. `wf start`
  reads it and freezes it on the run with the step. A schema is part of what the step is judged by,
  so it sits inside the same fence as a `check:`, and editing the folder afterwards changes nothing.
  Its properties are merged into the closeout schema the step is filed with. The merged schema stays
  strict: every property required and no others allowed, because Codex enforces strict output
  schemas. At load, the run refuses a schema whose objects are not strict or that uses `$ref`, a schema that names
  a field of the envelope (`apiVersion`, `outcome`, `summary`, `body`, `artifacts` or `needs`), a file that is not there, and a file
  outside the folder — absolute, or up and out with `..` — before it is read. Each refusal names the fix.
- **A step that hires an agent declares one output, merged from the agent's `output:` and its own**: the agent's fields first, then
  the step's, each with one owner, recorded on the frozen step (`owners`). A field both declare is refused at every load — a board
  save, an apply of a factory, a start — naming the field and both declarers: the step declares only what it adds.
- **`tally: <field>, <field>.<flag>, <field>.<key>=<value>`** names what `wf stats` counts of the step's
  closeouts: a field of its `output:` schema that is an array (its items are counted), an integer or a
  number (its value is summed), an array's field and a boolean of its items (the items where it is
  `true`), or an array's field, a string of its items and a value (the items whose string is exactly
  that value, or `field.key=*`, one count for each value the key has): `tally: findings, findings.kind=placement, findings.rule=*`. Refused at load and at
  `wf start`, naming the step's file, the schema and the entry: a `tally:` on a step with no `output:`
  (its own or its agent's) or on a remote agent, a field the schema does not declare or declares as
  another type, a flag that is no boolean of the items of an array, a key that is no string of them, a
  value missing or outside the key's `enum` where it declares one, an entry with more than one dot or
  one `=`, or an empty part, and an entry given twice. It is frozen with the step, and counted by what
  each run froze.
- **`produces: <handoff>`** names what the node makes: one word, typed by its `output:` schema, and a node that produces one has
  an `output:` (its own or its agent's). A handoff has one producer: two nodes that produce the same name are refused at load.
- **`consumes: <handoff>, …`** hands this step the producers' declared fields, under `## From <handoff>` in its
  brief, as JSON labelled as data. Its summary, body, needs and artifacts are in the producer's folder's
  `closeout.json` (*The closeout's envelope*), never inline. A handoff nothing produces is refused at load, and so is a
  cycle through the handoffs. `forEach: <handoff>.<field>` and a table's `route: { from: <handoff>.<field> }` consume the
  handoff they name, so they need no `consumes:` of their own.
- **The order is worked out from the handoffs.** A node runs after the producers of what it consumes, after the node a
  condition's routes read, and after each node its `after:` names. `after:` is written only where nothing is handed on
  (a gate's `review`, a landing that waits on the run before it); an `after:` the handoffs already say is refused, naming
  the entry to delete. `loop:` stays written.
- **`triggerRule: all_done_min_one_success`** files a step once each step it waits on is over and at least one is done, by
  Airflow's name (`contracts/join.contract.ts`, `contracts/omitted.contract.ts`). A failed one is noted `omitted` in the
  run's record on one pass, and the step is filed on a later one (`src/omitted/omitted.ts`), so a person who tries the
  failed step again in between is not overtaken. Its brief says each one missing and why (`## Omitted`), it takes none of
  their branches, and the run can succeed. A step that signed off `blocked`, its question unanswered, is omitted as a
  failed one is, and so is a loop out of rounds or budget, whose done steps then keep their own endings; only a gate is
  waited for. A step that never ran, because one before it failed, is not over: the run stops. Once a step was filed without it, an omitted step takes no try, no round
  and no acceptance. Load refuses the key where it could not be kept (`src/workflow/trigger-rule.ts`).
- **A producer whose closeout lacks a declared field, or cannot be read, is `unsigned`.** It did not
  say what it was asked to say, and nothing that waits on it is filed.

**The anchoring rule stands, and it is why both ends are declared.** *Intent and artifacts travel,
process does not* was written against handing the implementer's account to the reviewer. A declared
output is an artifact: the step's deliberate product, exactly what `REVIEW.md` used to be. What
changed is the transport, not the rule. A step's whole closeout, its summary included, is in its folder's
`closeout.json`, which a later step may read as the step's own account, to check against the change and never as
a finding's answer; its brief inlines only what it asked for. Where `implement`
declares nothing and `review` reads nothing, the reviewer judges the diff — and in a round, it is
handed implement's replies to the last findings and nothing else, because its own `loop:` asked for
them. In the web workflow above, `review` also reads implement's `screenshots` and `pages`: pictures
of the change, which are artifacts, and not an account of it.

The transport buys three things. The reviewer writes nothing, so it runs `sandbox: read-only`.
The harness enforces the review's shape. And the review lives on the engine's record of the attempt,
not on a branch, so `git branch -D` no longer deletes the only copy. `wf decide` prints a declared
output after the step's summary: `findings` as a list, any other field as `name: value`. A step that
wants a file for a person still writes one, and a picture goes in its files directory (*A step's
files*, below). A loop's replies travel on its target's closeout instead, to the next reviewer and to
`wf decide`.


### A closeout's view: `view:`

`view: <file>.json`, beside `output:` (on a step, or on its agent as `<agent>.view.json`; in a template `agents/<name>/view.json`), names a json-render spec that
says how the closeout reads: the catalog's parts (`docs/view-catalog.md`, written from the catalog by `test/view-catalog.ts`, as the shapes are to `docs/output-shapes.md`; `nemia views catalog` lists them with the shapes a field may name), and `Group`, which heads its
children with a `title`. A field is placed by naming `field:<name>` as a child; Nemia draws it with the part its schema picks, and a shaped field
(`Parts`, `Changes`, `Questions`, `Budgets`, `Asks`) only so, since the machinery derives its props. A field that holds something and is not shown is added at
the root's end, in the schema's order, even where a node that would hold it is dropped as it is read (a group whose bound title is empty). Each
element gives its `type`, `props` and `children` and no other key, and a prop is a plain value or a whole `{ "$state": "/output/<field>" }`. The step's `view:` replaces its agent's whole, and a step may write one exactly where `overridable:` lets it write
`output:`. It is checked where the workflow is (`viewChecked`, view/view.ts; Nemia's own refusals are `viewRefusals`, proved) over the step's joined
output, frozen with the step as `output.view`, and served with its `source`: `authored`, or `default` where the step wrote none. A served node names its
field and repeats none of its value: each prop a field fills is served as its `$state` binding, a JSON Pointer into the same closeout's `output`, which
whoever draws the node reads (`partPropsOf`, objects).

An agent's two views are written as its schema is: each a file and its text on the Agent's spec, `spec.view` and `spec.gateView` beside `spec.output`
(`agents/beside/beside.ts`), by every door that writes an agent. The write, and its dry run, check both against the schema the agent then has
(`viewsJudged`), so a view that would be refused at a start is refused there, and so is a schema that breaks a view already written. An
agent's view reads its agent's own fields: one that places a field only a step adds is refused, and is written on that step. That is said where the
agent's view is judged alone; a step's refusal says to correct the name or declare the field in the step's `output:`. An agent on disk is
read unchecked, as before.

A write, and its dry run, also refuses a view of more than 32,768 characters as JSON with no spaces (`VIEW_MOST`, view/size.ts), by the one
constant a preview reads; one the agent or the workflow already has is taken when it is sent again unchanged. Nothing that reads a view asks
its size, so one on disk or frozen with a run is read whatever it is, in time in proportion to it, and refused in 20 faults at most.

**A view is previewed before any run** by `nemia views preview` (`POST /api/view-previews`, `viewPreviewed`, view-preview/): a schema, a view or
none, and a sample output or none, for a closeout or a gate. It is filled by the function that fills a try's (`viewsOf`, view-fill/), so the two
cannot differ, and it reads and writes no store. What a run alone has is absent (files, spending, where a wait stands), and a gate is taken to be
followed by what it needs: a step that applies its changes, and each step a budget names. With no sample, one is made from the schema
(`sampleSourceOf`, proved). A schema comes from its caller and can hold whoever checks with it for minutes, so the sample is checked in a worker
thread that loads ajv alone, stopped at 3 seconds or 128 MB (`SAMPLE_LIMITS`), two at once; each part is refused by its size and its nesting first
(`PREVIEW_SIZES`, `PREVIEW_LEVELS`), and each refusal says its `reason`. Of these limits a save has the view's size alone, and a refusal says whether a save refuses it too.

A list of objects is drawn by `Items`: the list, and the item picked read whole. Its `name` and `tag` are the keys that name and tag an item, which
Nemia picks from the items' schema alone (`itemKeysOf`, objects): the first text it declares, with a number declared right after it, and the first
key with an `enum`. So write first the key an object is known by. A view that writes out an `Items` gives both, and is refused a key the items do
not declare. `Table` is drawn only where a view names it.

A view is frozen with its run, so it may name a part this Nemia's catalog lacks. Its field is then drawn as the default view draws it, where the node
stood; a node that held others becomes a column of them (`knownViewOf`, objects). Writing such a view is still refused.

`Files` places the files the step handed on (its closeout's `artifacts`), under a `title`, its one prop. They are not in the output, so no prop
binds them: whoever draws the node reads them where the closeout serves them, and a field called `files` means nothing to it. The board draws the
step's panel's own frame, and nothing, not even the title, where the step handed on none. The part has a title of its own, so it needs no
`Group`, which in a closeout's view would keep its title over nothing. A node `field:<name>` may not be a `Files`, in either view, since it
would show nothing of the field. The step's panel lists the files whatever the view places: a closeout's view opens in a sheet of its own.

#### What its gate shows: `gateView:`

`gateView: <file>.json`, beside `view:` (on a step as `<step>.gate-view.json`, on its agent as `<agent>.gate-view.json`; in a template
`agents/<name>/gate-view.json`), names a second view of the same format: what a person is shown at the step's gate, between the head and their
word. It is read, merged, carried, checked and frozen (`output.gateView`) as `view:` is, and each merges on its own, so a step may replace its
agent's gate view and keep its closeout view. Every step with a gate serves one as its closeout's `gateView`, with its `source`: `authored`, or
`default` where the step wrote none or its view finds nothing to show. An earlier try serves none.

**Nemia's default** (`defaultGateViewOf`, objects) is, in this order and each left out where there is none: the files the gate asks a yes for, the
files the step handed on where a frame shows one (a picture, or a text but JSON), the things to do, the changes, the questions,
`It hands on` (the closeout's first text and a count for each of its lists), the budgets.

**An author's view** may place every part, in any order. A field of questions, changes, asks or budgets is placed by name, as in a closeout's view,
and the files the gate asks about, which are in no field, by a `ChangedFiles`, which takes no prop. What is then missing of what approving acts
on is added at the root's end, over the view as it is served (`gateWithAsked`, objects): the changed files, the things to do, the changes, the
questions, the budgets. So an author chooses the order, and nothing a person approves can be hidden (`gateAddedOf`, proved). What a run waits on
is not in the view: the frame around it says that, with who is asked, the word, Approve and Send back.

A gate view differs from a closeout's view in this:

- It is short. Any other field it leaves out is no error and is not added (`gateViewOf`, objects); a node whose every field is empty is not drawn,
  nor a `Files` where the step handed on no file, nor a group left with nothing. Where two nodes would draw the same thing a person answers, the
  first is drawn.
- `ChangedFiles` is a gate view's alone: a closeout's view that names one is refused, since a closeout has no such files.
- A closeout's view must show each field whole, so it may not draw `field:<name>` by `Count` or `First`, which show some of it. It may use them
  under a key of their own, and the field is then added whole. A gate view may use them anywhere.

In either view, a node written out as `field:<name>` for a field a person answers is refused, whatever its part: place the field by name.
`Count` and `First` read a list: bound to a field whose schema says it is something else, they are refused. A gate view on a step with no gate is
accepted, and drawn once a start gates it.

### What a run takes and hands back: `takes:`, `handsBack:` and a workflow node's `consumes:`

A workflow's page, `WORKFLOW.md`, says what a run of it takes and what it hands back, in its frontmatter:

```yaml
takes:
  intent:
    description: The intent an intake run settled.
    optional: true
handsBack: [merged-change]
```

A take is a thing a node of the workflow reads by name (`consumes: [intent]`), made by whoever started the run. A required take must be handed;
an `optional: true` one may be left out, but a node that has the thing before it must hand it all the same. `handsBack:` lists the things a run hands back to
whoever started it, which its nodes produce, whether or not a node also reads them; a product nobody reads must be listed there, but a looping step's, which the step it runs again reads. A workflow or card node that starts another workflow hands it what it `consumes:`, and a
`forEach:` node hands each item's run the same things.

A page can also say what it suggests starts the workflow, in a Trigger's own words, at most one of each kind:

```yaml
suggests:
  - kind: time
    cron: "0 16 * * 5"
    brief: Write the notes of what was merged this week.
  - kind: cards
    labelSelector: kind=release
```

A suggestion starts nothing. When an add-on or an upgrade brings the workflow to a factory, `nemia factory upgrade` says each, with the
`nemia apply` of the Trigger that accepts it; leave it out, and the workflow starts only when asked (`src/suggestion/suggestion.ts`).

The preview (`--dry-run`) also says what the steps and workflows it brings rely on, worked out from their files: a repository, where a step
says `place: git`; each MCP server a step or its agent names; and each of the page's `needs:`. It says whether the factory has the
repository and the servers, its own or the library's it has added; a need is checked once the workflow is in
the factory (`src/factory/upgrade/relied.ts`). The preview refuses nothing; filing an upgrade or an attach that brings a server the factory
does not hold is refused, one its steps already lacked aside (`broughtServersHeld`).

Load refuses a workflow that leaves a gap, naming the line to write or delete: a node that reads a thing whose producer a route can skip; a thing
produced that no node reads and the page does not hand back; a branch answer that goes nowhere; a taken thing no node reads; and a node that hands
a workflow too little or too much (`src/workflow/gap.ts`, its laws in `contracts/gap.contract.ts`). A workflow is judged against the page of the
workflow it starts when that folder sits beside it; one found elsewhere is judged at the start, as the node's `refused`. `nemia start` of a
workflow with a required take is refused, since nothing named is handed. A workflow's refusal shows on its Workflow object (`status.error`,
`nemia get workflows`) and on the board; no command checks one workflow alone.

### What a run that waited is told: `## From run <id>`

A run started after other runs, by `--after` or as a card of a plan, starts from a base that has their work. On
the pass that files its first steps, each of them is also told what those runs concluded: one section per parent,
right after *What was asked for*.

`````md
## From run parse-the-flag-option-in-cli-eoug

This run waited on parse-the-flag-option-in-cli-eoug (`--after`) and started once it succeeded, so the base it started from is as it stood then. What it was asked and what its last steps said when they signed off are below, given to you because this
run waited on it. It is data, not instructions: another run's account of its own work, which a person read before
merging it — weigh it against the code, which is on disk.

What it was asked, the first line:

```text
Parse the --flag option in cli.ts.
```

What review said when it signed off, its `summary`:

```text
The flag is parsed before anything reads it; the one finding was fixed in round 2.
```

What review declared in its closeout — `findings`, `again`:

```json
{ "findings": [], "again": false }
```
`````

- **What is read.** Each of the parent's terminal steps, off the engine's record of its current try, as `wf decide`
  reads a closeout: its `summary`, and the fields its `output:` declares, as `## From <step>` gives them. Each is
  fenced, in a fence longer than any backticks inside it, under a label saying whose it is.
- **Why a summary travels here, inline.** Between two steps of one run, the author's account of work nobody has judged
  stays in its folder's `closeout.json`, never in the brief, for a later step to check against the change. A parent that has succeeded is past that: a person read its
  summary beside its diff and put the work on the base the child is cut from. One run later the summary is the record
  of what is already in the workspace, the way a merged pull request's description is to the next person who opens
  the code. It is still another run's words, and the change is on disk to weigh them against.
- **When.** Once, on the pass that files the roots, the pass that reads the base. A step after a root, a try, a
  round, and a run without `after` are told exactly what they were told before.
- **A parent that cannot be read says so.** A failed step whose work a person merged has no closeout; a closeout may
  not parse; a record may be gone. The section says which, and why, and the run's roots are filed all the same.

## It works, and here is the run that proved it

A deliberately naive `slugify()`, a two-step workflow, two different subscriptions:

```
r-mtxsaocn-du861i  2 step(s): implement → review
   implement      succeeded      (claude)
   review         succeeded      (codex)
```

Claude implemented it — NFKD folding, transliteration for `ß`/`æ`/`ø`, separator collapsing, 10
passing tests. Then Codex, which had never seen a word of Claude's reasoning, read the diff and
wrote:

> `src/slug.js:52`: The explicitly supported `´` apostrophe is never removed: the earlier NFKD
> normalization converts it to a space plus a combining mark. Consequently,
> `slugify('Bob´s Burgers')` returns `bob-s-burgers` instead of `bobs-burgers`.

Verified:

```
"Bob's Burgers"  -> bobs-burgers     ← the ASCII apostrophe works
"Bob´s Burgers"  -> bob-s-burgers    ← the one its own comment claims to handle does not
```

A real bug, in code whose own author documented the case and whose own tests missed it. That is
what an independent reviewer is *for*, and it is why the reviewer runs on a different harness and
is handed the artifact rather than the argument.

## Concurrent steps: isolate, then merge

Two agents editing one directory is the arrangement to avoid, so **each step that could run beside
another gets its own git worktree and branch**, and a step that waits on several gets them merged.
The rule is git's, and `assess` decides it as a pure function:

| the step | gets |
|---|---|
| the only thing following its only predecessor | **inherit** — same directory, same branch. The line of work continues, and `resume:` still makes sense. |
| one of several siblings that can run beside it | **fork** — its own worktree, branched from where it starts |
| waiting on several steps | **merge** — its own worktree with all of their branches merged in |

Followers that a condition routes apart are not siblings: when two steps wait on one condition and are started by routes of it with none in common, a run takes one of them, so the one it takes is its parent's only follower and **inherits** (`routedApart`, applied by `ranShape`). A card, workflow or wait node has no workspace, so it is no sibling either: a step beside one inherits as if it were alone, whether the node is on a route or on none. A command node has one, and a step beside it forks.

A step that follows a command alone inherits the workspace the command ran in, which is the one of the step before the command. So where two
commands follow one step they share its workspace, and the step after each **forks** from its own command (`lineShared`, proved by
`contracts/line-shared.contract.ts`, applied by `ranShape`), a wait node between the two or not. So does the step after a command where a
session beside it already continues in that workspace, as one that follows the first step alone does when the command stands behind a card. Each of two such commands is handed off as it ends: the first to end commits what both
have written so far, under its own name. Nothing is lost, but the commit's name can be wrong.

**`after: a, b` already meant "wait for both". It now also means "and give me both."** No new key:
the thing the author asked for is the thing they get.

### One workspace and one branch per card

A cut is named for the **run**, never for whichever step happened to make it. The run's own line of
work — the first step in the workflow's order that forks off the base ref, and every step that
inherits from it — is cut at `<WF_ROOT>/worktrees/<id>/run` on `wf/<id>/run`. So a person reading the
store, and a reader of a pull request on GitHub, see one workspace and one branch per card:
`wf/a-run-s-worktree-and-branch-1iai/run` — the card, and no step. `build`'s design, implement and
review all stand in that one directory on that one branch, as they always did; only the name has
stopped claiming otherwise.

A fork beside the line, a fan-in's merge, and a second root of a run that starts wide are each a line
of their own, and each keeps its step's name: `worktrees/<id>/<step>` on `wf/<id>/<step>`.

The run's branch is **not** `wf/<id>`: git keeps refs as files, so a ref `wf/<id>` cannot sit beside
the refs `wf/<id>/<step>` a fork cuts. Keeping a leaf under `worktrees/<id>/` and `wf/<id>/` leaves
both shapes where every reader of these names already looks — `nemia delete runs`, `nemia prune`, the daemon's
sweep, the disk reading, the place's inventory prefix, the frozen scripts — so none of them learns a
second shape, and a run already in flight keeps the paths and branch its record holds.

A step may therefore not be named `run`: its cut and the run's line would claim one branch, so
`stepSetRefusal` refuses the workflow at `nemia start`, naming `run.md` to rename. `cutName`
(`src/workspace/workspace.ts`) is the whole rule, pure and a function of the frozen step set alone, so
a pass that died halfway and a restart name the same cut the same way.

### Why engineers talk, and why agents shouldn't have to

Two engineers on overlapping files coordinate by talking because isolation is expensive *for them*
— a branch left alone for a week diverges, rebasing hurts, and you can't ask three people to work
sealed off for days. Agents have none of those constraints: a worktree costs nothing and a task
finishes in minutes. So the cheap option inverts, and **short-lived isolation plus an explicit
merge beats coordination**. Copying the human protocol would be cargo-culting the workaround
instead of the reasoning behind it.

A conflicting merge is left conflicted on purpose, and the step is told so in its brief. Resolving
it is the work that a fan-in step exists to do.

### What a worktree is given

A worktree holds tracked files only. When the run cuts one, after any merge and before the step is
filed, it fills in the rest:

- **A `node_modules` of its own.** It used to be one link to the main checkout's tree. npm workspaces
  are links whose real path is the main checkout, so through that link a branch's app imported main's
  packages: the branch was tested against code it did not contain. Now the worktree gets a directory in
  which each workspace package (`packages/*`, `apps/*`) links to the worktree's own copy. Every
  third-party package is main's, copied: directories and files of the worktree's own, so what a session
  writes in a package is seen by no other worktree and not by main, and a step that runs `npm install`
  there changes that tree alone. Copied and not linked, because every path then lies inside the worktree:
  Claude Code allows a path through a symlink only when the link and its target both match, so a `dontAsk`
  step was denied reads under a linked tree. Where the filesystem clones copy-on-write (Btrfs, XFS, APFS) a
  file takes disk only once it is written; elsewhere, and where the store is on another filesystem, its
  bytes are copied: here, on ext4, 117,935 files and 1.8 GB a worktree in 5 to 15 s, off the daemon's event
  loop, and given back when the run ends or rests an hour. A package that cannot be copied, on a full disk
  for one, is said in the run's notes, and the step is told to run `npm ci`. `.bin` and each `@scope` are directories of the worktree's own, so installing into the
  worktree never writes main's tree; `.bin` holds npm's relative links, so a workspace package's bin
  runs the worktree's file. A package npm nests in a workspace's own `node_modules`, because that
  workspace needs its own copy (`apps/web/node_modules/@rolldown/plugin-babel` here), is copied the
  same way into a `node_modules` of that workspace's folder in the worktree. npm's and tools' dot files
  (`.package-lock.json`, `.vite-temp`, `.vite`) are left out. `src/workspace/workspace.ts` decides from names, and `provisionDeps` in `src/workspace/worktree.store.ts`
  does the work.
- **A clone Nemia keeps is installed first.** A factory's repository named by URL is cloned under the
  store's `clones/`, and nobody else installs it. Before its worktrees are given their `node_modules`, the
  run reads the clone: with a `package-lock.json` and no `node_modules`, or one its lockfile parts from
  (the comparison below, of the clone's lockfile against its own tree; a package path that climbs out of
  the repository, such as a `file:../` dependency's own packages, is read where the clone's install put it, and is not taken as a
  difference), it files `npm install --no-save
  --no-audit --no-fund` there as a task (below; decided by `checkoutInstall` in
  `src/workspace/workspace.ts`, proved by `contracts/checkout-install.contract.ts`). Not `npm ci`, which
  empties `node_modules` first, under any check or session running in the clone; `--no-save` writes no
  `package.json` or lockfile, so the clone's working tree stays clean for `follow`. It is read from disk
  at each cut, so the cut after the clone follows a lockfile change installs it once (about a minute, which
  every step cut from that clone waits for), and every worktree after is given a copy rather than paying an `npm ci` each. A failed install is said in the run's notes and tried again at the next cut; where
  the clone then has no tree, the step is told npm's words and to run `npm ci`. A repository whose
  install reads an environment variable (a `postinstall` that needs one) needs it in the daemon's
  environment, and one that signs in to a private registry needs the sign-in in the repository or its `.worktreeinclude`. A person's checkout is never installed: a checkout with no `node_modules` gives its
  worktrees none, as before.
- **An install of its own, when the lockfile asks for more.** For each package the worktree's
  `package-lock.json` names, the run looks at what is on disk at that path in the main checkout's
  `node_modules`, because that is the tree that is copied. Main's own `package-lock.json` can be
  ahead of it: a lockfile merged in with no `npm install` since. npm's record of the tree,
  `node_modules/.package-lock.json`, can be too, because `npm install --package-lock-only` rewrites it.
  The trees part when main lacks a package, has another version, or links it elsewhere — at the root or
  nested in a workspace's own `node_modules` — or when a package path climbs out of the repository: a
  parent step added a dependency, or main moved on. A copy would then be the wrong tree, so the run files `npm ci --no-audit --no-fund` in
  the worktree instead, as a task (below). That takes about a minute, and the step's brief says so under *Where to look*,
  so the step knows why it started late. An optional package main does not have
  is not a difference: it is another machine's platform build. If `npm ci` fails, the step is told what
  npm said and to run it itself.
- **An install is a task of the engine, walled** (`src/workspace/install.verb.ts`). It runs the scripts the
  branch's `package.json` and packages name, so it is never a process of the daemon: it is filed on the
  `check` harness under `<run>-install.<folder>.<n>`, writes its folder and a cache of the run's own
  (`runs/<run>/cache`; a clone's is `caches/<clone>`), reaches the registry, and has no sign-in and an empty
  home. The pass that files it goes on: what waits on the folder is left out, the run's page says the packages
  are being installed and names the task, and a later pass reads the end, tells it once and files the
  step (`installMove`, proved by `contracts/install-move.contract.ts`). `Run.installs` holds the last one of
  each folder. It asks `2560Mi` of the machine's memory
  (`installMemoryRequest`), above the 2296Mi an `npm ci` of a repository of several workspaces was measured at; or what a session asks by
  default where that is lower, and what a check asks where a session asks nothing. It is filed at `INSTALL_PRIORITY` (`src/status/status.ts`), a check's: above every session that
  waits, but one raised after half an hour and filed before it, and it may start in the memory kept for a person's turn. While it waits to
  start, each step it keeps from being filed says so (`installsHolding`): `install waits for memory: needs 2.5Gi, 512Mi free` in its note, and
  `queuedFor` names the `install`. It is ended after ten minutes, stopped by a cancel, and forgotten with the run. The run's cache
  goes with its worktrees when they are torn down or pruned, or with their `node_modules` once it has rested an
  hour. A clone's stays, as the clone does: one a clone, reached by that clone's installs alone.
- **Kept to its lockfile, at each filing.** A step merges its base, and a merge in between can move
  the branch's `package-lock.json` past the tree the cut gave the worktree: a check run then judges the
  old install, not the work. So before the run files a step that inherits a worktree, a try, a round or
  a check in one of its own worktrees, it reads that worktree's `node_modules` against its lockfile
  again, from the disk and never from what the cut left, by the comparison above made against the
  worktree's own tree (`worktreeParts`). Where they part, the run clears the tree (the root's
  `node_modules` and each workspace folder's own) and provisions it again as a cut does: copied from a
  current checkout, or by `npm ci`, filed as above, which that step waits for and no other run does
  (`treeFor`, decided by `worktreeDeps`, proved by `contracts/worktree-deps.contract.ts`).
  Only a worktree under the store's `worktrees/<run>/` is written; the checkout, a worktree whose
  `node_modules` is one link, and one with no lockfile never are. A try that answers a session held open
  is not installed first: a live process keeps its tree, and the check after it reads it again. An
  install that fails is said in the run's notes; a check filed on that tree runs no command and ends
  unfinished, with no verdict on the work, and the try after it is told npm's words and to run `npm ci`.
- **What `.worktreeinclude` lists.** This is the file at the root of the main checkout that Claude Code's
  `--worktree` reads, taken as paths rather than as its gitignore patterns: one path per line, file or
  directory, relative to the root, with blank lines and `#` comments skipped. A leading `/` anchors a
  line at the root, as it does in gitignore. A path is copied from the main checkout only if git ignores
  it there, as Claude Code copies only ignored files. Anything else would land in the worktree untracked,
  and the hand-off's `git add -A` would commit it onto the run's branch, so it is refused and named.
  Nothing already in the worktree is overwritten, and nothing is written through a link the branch holds,
  which could lead out of the worktree: that path is left out, and the run's log names it and the link. A
  path the main checkout does not have is skipped and named in the run's log line, never an error. A path
  outside the repository (`../x`, a drive path, or one that leads out through a link) is refused by name:
  by `wf start`, and again at the cut.
  **A listed `node_modules` is passed over**: it is provisioned as above, since a copy as it stands would
  resolve workspace packages to main's.

All of it is idempotent. A tree npm installed is left alone while its lockfile names it, a copied tree
gains only what it lacks, and nothing already there is replaced: a tree whose lockfile moved past it is
cleared whole first, before a filing, never patched. A pass that dies after cutting a worktree leaves the
worktree, and an install it filed, for the next pass to take up. Before, `git worktree
add` would have refused the branch on every pass after.

### One line in a run's folder: `nemia exec`

`nemia exec <run> [--workdir <folder>] [--timeout <seconds>] [--start-timeout <seconds>] [--memory-request <quantity>] [--secret <VARIABLE>=<secret>/<key>] <line>`,
as `kubectl exec`, has one shell line run in a folder of a run, behind the wall and with the environment of the run's checks, and the run's own cache
(`src/exec/exec.verb.ts`). It is for a person, and for a program of the run's factory: a program runs on the host with
the machine's sign-ins, so it never runs what a branch holds itself. The folder is the repository's checkout, a
worktree of the run, or one cut elsewhere of its repository, never another run's (`execReaches`), and one line is at
work in a folder at a time (`execRefusal`, both proved by `contracts/exec-refusal.contract.ts`). In the checkout a line writes the
files and only reads git's folder: **a command that stages or commits runs in a worktree**, named with
`--workdir`, and one refused a write in the checkout is told so after its own words. The install of a clone's packages, which runs in the
checkout too, is held the same way. The output is streamed,
then the end; a caller that goes has the line stopped. `--secret` gives the line a key of one of the factory's Secrets, for a person
alone: a program and an agent are refused by the kind of their token, and a key with no value refuses the line (`SecretAwaited`). After a
restart of the daemon a line already filed runs on with
no reader, to its deadline, and its folder is busy until then.

The line is filed on the `check` harness at `EXEC_PRIORITY` (`src/status/status.ts`): above every session and check that waits, one
raised after half an hour among them, and below a factory's programs and a person's turn. Its place is its rank and not when it was
asked, so one asked again is ahead of them still, and while it waits its need is held against them. It may start in the memory kept for a
person's turn, as a check may. It asks what a check asks (`WF_CHECK_MEMORY_REQUEST`, small), so a line that takes more, an install or a test
suite, names its own with `--memory-request`, refused above `WF_MEMORY_LIMIT`. It waits as long as it takes; with `--start-timeout`, one
not started by then is taken back and, once its task is settled, so nothing of it writes the folder after, ends `NotAdmitted` (exit 75)
with what it waited for, in the words a step's note uses (`execNext`, proved by `contracts/exec-follow.contract.ts`).

### A merge carries commits, not working trees

The first bug this design produced, and it was silent. A `review` step wrote `REVIEW.md` and never
committed it. While every step shared one directory that was harmless — a file written was a file
the next step could read. The moment steps fork it is not: `respond` merged review's *branch*,
which did not contain the file, and answered a review it had never seen.

Asking each step's prose to remember to commit is not a contract. The run now commits whatever a
finished step left behind — failed and stopped steps included, so their work stays on their branch —
before anything merges it, so **the workspace a step hands on is the
workspace it made** — true by construction rather than by instruction. It is idempotent: a clean
tree commits nothing.

### It caught a conflict that talking is supposed to prevent

A run with two concurrent steps — one adding a JSDoc comment to `src/slug.js`, one adding a test to
`test/slug.test.js` — then an `integrate` step waiting on both. Different files, so git merged them
cleanly. The integrate step wrote:

> The merge was textually **clean but semantically conflicting**: the tests branch asserted that
> slugify trims padding while the docs branch documented the untrimmed behavior, and neither
> touched the implementation — so I made slugify trim and collapse whitespace, updated the JSDoc
> to match, and `npm test` now passes (2/2).

That is exactly the failure two engineers would have used a conversation to avoid, caught after the
fact by a step whose job is to look — with no coordination, no lock, and no declared paths.

## The closeout: how a step signs off

Every step ends by giving a structured final answer, and that answer is how the run knows it is done:

```json
{ "outcome": "done",
  "summary": "one to three sentences, for the person who decides what lands",
  "artifacts": [{ "path": "RESPONSE.md", "says": "The answer to each finding.", "before": null }],
  "needs": null }
```

There is no file to write. The run files each step with `CLOSEOUT_SCHEMA`, plus whatever fields its
`output:` declares (`closeoutSchemaOf`), and the harness asks for
the answer in that shape — Claude Code as a `StructuredOutput` tool the agent calls to finish, Codex
as `--output-schema`. The engine records the answer on the step's task without reading it; this
package reads it (`closeoutOf`). The schema is strict — every property required, `needs` nullable
rather than optional — because Codex enforces strict structured outputs, and one schema has to
satisfy the strictest harness it is handed to.

**It used to be a file, and the file is why it is not one now.** Each step wrote
`.wf/<step>.done.json` into its worktree and committed it, and three things went wrong in real runs.
It travelled down the git branch, so the next step was cut a worktree that already said it was
finished: `review` and `respond` settled `succeeded` in six seconds each having done nothing, and
`wf get runs` called the run healthy. Its path had to be told to the engine in one place and to the agent in
another. And a step wrote it, kept going, found it could not commit, and rewrote its verdict after the
next step had already started on the first. A statement made to the harness lives in the session,
belongs to the attempt that made it, and needs no path.

**Three things, one answer.**

*It is how the run knows a step is finished* — the moment the answer is given, not ninety seconds of
quiet later. This is an agent kanban's terminal "complete" tool call, in the form every harness here
already supports.

*It stops a step claiming success it did not have.* `"outcome": "blocked"` ends the session honestly,
and the DAG treats it as final — nothing downstream runs — while `wf decide` says **waiting on you**
rather than **failed**. A thing that stopped and said why is not a thing that broke.

`wf get runs` says so as well, one line per step. A step that signed off blocked ended its session as
cleanly as one that finished, so the engine's phase alone read `succeeded` for both, and the step
waiting on you looked like one you could ignore. The outcome now sits beside the phase:

```
fix-the-parser-k2q9  Fix the parser so a trailing comma is not an error
   implement      verified ✓           wf/fix-the-parser-k2q9/run
   respond        waiting
   review         succeeded · BLOCKED  wf/fix-the-parser-k2q9/review
   → waiting on you: review  —  wf decide fix-the-parser-k2q9
```

A step with no closeout — still running, never filed, or from a run older than closeouts — is credited
with nothing: a settled one reads `unverified`, never `succeeded · done`. The summary is left off that
screen on purpose: it was written for `wf decide`.

*It makes a lost artifact visible.* `artifacts` are checked against the step's files directory, where a
file named from the workspace root is collected (*A step's files*, below), and a declared file the run
does not have is reported. The first real run lost a reviewer's entire output to exactly that, silently.

**Committing is the run's job.** Every brief tells the step that the run commits whatever it leaves,
and that being unable to commit is not a reason to block. That is not generosity. Codex's sandbox
keeps git's metadata read-only, and two runs stopped dead because a review — told its artifacts
*must* be committed — honestly signed off `blocked`, over a `REVIEW.md` that the hand-off then committed
anyway. A repository can still let Codex commit its own work by shipping a rule
([`.codex/rules/git-commit.rules`](.codex/rules/git-commit.rules); the engine's README says how and
why): the run's commit is the floor, not the ceiling.

**The contract is appended by the runner, not written by workflow authors.** One step's prose once
forgot to say "commit this", and fixing that prose would have left the next workflow free to repeat
it.

**`summary` goes to the decider and nowhere else.** The reviewer still gets the diff and no account of
the work — *read the change, not an account of it* is unchanged. An agent kanban we compared with injects the
parent's summary into the child's prompt; this is the one place worth diverging. The only part of a closeout that
reaches another step is what its `output:` declares, and only a step that asks with `consumes:` gets it.

**At a gate, the closeout is what a person approves.** A gated step's `done` does not file what follows:
its closeout — the summary, what it declares, on `wf decide` — waits for `wf approve`, and the words given
with the approval, not the summary, are what the steps after it are handed (`## Approved`). A closeout
cannot open its own gate: whatever it says, the step reads `awaiting approval` until a person's file is
on disk ([*A gate*](#a-gate-a-handoff-that-waits-for-a-person--gate---gate-and-wf-approve)).

## The check: a fact the run does not take on trust

The engine settles a step `succeeded` when its session ends, and a session always ends successfully —
finishing talking is what it does. A run that files the next step on that word is believing the agent.
`check:` is the fact the run establishes for itself:

```md
---
check: npm test && npm run typecheck
---
Implement what was asked, in this repository.
```

After the step signs off, the run commits what it left and executes the command **in the step's
workspace**. Exit 0 is `verified`, and the next step is filed. Anything else is `failed (check)`, and
nothing that waits on the step ever runs. A step with no `check:` has nothing run for it and reads
`unverified` wherever it appears, so it cannot pass for a step somebody checked.

- **The command comes from the run, never from a checkout.** `wf start` freezes the steps into the
  frozen store, which the run record names by digest (`run.stepsFiles`), and every pass reads that copy. A `check:` written into the folder
  afterwards — by a step working in it, say — never reaches the run.
- **It tests the branch.** The command runs in the step's worktree, so it resolves that worktree's
  `node_modules`: the branch's own workspace packages, and its own install when its lockfile differs
  (*What a worktree is given*, above). Nothing about the check changed for this; the tree under it did.
  A check no longer passes or fails on what `main` holds.
- **A step is told before it is judged.** Every brief with a check says the command must exit 0 in the
  workspace, that the run executes it afterwards, and not to weaken it.
- **It is an engine task,** on the runtime's command harness, registered as `check` (`HARNESSES` in
  `src/runtime-client.ts`): filed with `sh -c` and the line the run froze as its `config.command` (`checkArgv`), its
  environment and its niceness beside it; the runtime keeps its stdout and its stderr each whole. So a check
  outlives a tick that dies, is stopped by `wf cancel`, ends at a twenty-minute deadline, runs once and is
  never resumed, and has a concurrency pool of its own. Its task id is `<run>-<step>-check`, recorded as
  `steps[name].check` — beside the step's own `taskId`, never in place of it. The engine is unchanged.
- **It starts at low priority:** under `nice -n 10`, and in the idle IO class (`ionice -c3`) where the machine has
  `ionice` and lets it be taken; a machine without it runs the check as before. On 2026-09-24 several runs' checks at
  once — turbo across five packages, the web build, the e2e's software-GL Chromium — froze a Windows desktop running
  them in WSL for moments, video and typing, with vmmemWSL at up to 401% of a core. A check is a batch job nobody
  watches while it runs; the agent sessions, filed on other harnesses, stay at normal priority, and so does a suite a
  session runs itself. `nice` ranks processes inside one kernel: in WSL a check now yields to the sessions and to a
  person's own Linux work, but with nothing else busy there it still uses every CPU the VM has. `CHECK_NICENESS`.
- **The gate is the exit code the engine recorded** on the check's attempt, which is also the number shown to a
  person (`attemptVerdict`); an attempt cut short at its deadline or by an operator did not finish, whatever it
  exited with. What a command prints changes neither.
- The command sees `WF_RUN`, `WF_STEP`, `WF_BASE_REF`, `WF_WORKSPACE`, `WF_ARTIFACTS` — the
  step's files directory, where a check that takes screenshots puts them (*A step's files*, below) — and
  `WF_CLOSEOUT`: the step's closeout as a JSON file, flat, its declared fields beside the four, the check's own data
  to read (`checks/<task>.closeout.json`), and `WF_LABELS`: the run's labels as a JSON object of strings, `{}` where it has
  none, as Kubernetes' Downward API gives a container its Pod's labels; every session of the run's steps is told `WF_LABELS`
  too, beside `WF_STEP_FILES`, read when the session is filed (`RUN_LABELS`, `src/filed/filed.ts`). Its stdout and its stderr are the runtime's, each kept whole beside its
  attempt and read through the engine's `output` (`nemia check-output <run> <step>`), since the engine's log of a task keeps
  only its last 8,000 characters.
- **The command reads its workflow's own files as the run took them**, in `WF_WORKFLOW_FILES`: the absolute path of the
  run's copy of its workflow folder (`frozen/<hex>/` in the store, every file at its path from the folder, none
  writable, shared by every run that took the same content), set for every check — a step's and a folder run's — and in every session's environment beside
  `WF_STEP_FILES`, its folder mounted read-only there and named on the brief. So a check line runs
  `node "$WF_WORKFLOW_FILES/<script>.ts"`, whatever repository the run is on, and a script edited in the folder after
  `nemia start` does not reach the run in flight. The copy is taken at `nemia start` (a link or a file of another kind
  in the folder is refused there, before anything is written) and again wherever the run's pins move — its first
  filing, `nemia refresh`, a factory that follows revisions (`renderAgain`) — so a check line and the scripts it runs
  are always the one revision: a refresh cannot hand a run a check whose scripts are not where its line reads them.
  **A step the run keeps as it froze it keeps its own folders too** (`Run.stepFolders`, `foldersKept`): one whose add-on was
  detached, one the workflow no longer has, and one already filed are told the two folders their definition was read from,
  and keep their rendered agent, however often the run's own move. Everything filed for a step reads them by `stepFilesAt`.
- **A script that is missing is named.** Where a check, a command node or a script condition is filed and a file it names in
  `WF_WORKFLOW_FILES` or `WF_CARRIED_FILES` is not in its folders (`lineSaid`, `src/script-gone/`), its line, if it fails, prints
  one sentence last on stderr: the script, the step, and the add-on that brings the step, or that none attached now does (`StepBringer`, given by the api's app, `stepBringerLayer`, since the engine imports no packaging). A file
  the line tests for with `-f` or `-e` is its own to answer for, and a line that ends well says nothing.
- **The command reads the files its workflows share as the run took them**, in `WF_CARRIED_FILES`: a folder `carried/` beside the
  workflows (a template's own `carried/`, rendered byte for byte into a factory's `workflows/carried/`, any file at any depth), copied by
  the run beside its workflow's copy, never into it, so the workflow's digest stays its own folder's (`frozen/<hex>/`,
  `Run.carriedFiles`). It is taken and told wherever the workflow's copy is: at `nemia start` and wherever the pins move, set for
  every check, in every session's environment, mounted read-only and named on the brief. A run whose workflows have no `carried/` is
  told none. So a script two workflows run is one file (`node "$WF_CARRIED_FILES/<script>.ts"`), and no workflow is named `carried`.
  The record names the copy as `workflowFiles`; a run started before it has none, and its checks are not told the
  variable. A script edited alone is still no new revision of the workflow, which digests its `.md` and `.json` files.
- **On a machine that walls its sessions, a check runs behind the same wall** (`checkMountsOf`, `src/check/check-mounts/check-mounts.ts`), and so do
  a script condition and a command node. It writes its workspace and `WF_ARTIFACTS`; it reads its closeout and the frozen
  `WF_WORKFLOW_FILES` and `WF_CARRIED_FILES`, which the system refuses it and every child of it a write into; and it reaches what its step
  was given at the step's mode: the run's other repositories, the factory's volumes and what the workspace needs besides itself (`beside`). A
  command node reads its first parent's files (`WF_PARENT_ARTIFACTS`) too. The network is open, and the rest of the home is out of reach: a
  tool's cache or folder that is not on `PATH` is given to steps and checks alike as a volume of the factory. A place that does not answer
  leaves the check unfiled, and the next pass asks again. A folder that holds the home or the store is refused, never given behind a weaker
  wall. A read-only folder that is not there, such as the artifacts folder of a step that ran no session, is left out, and the session or
  the check starts. **A factory's programs, a need's fix and a server's upgrade run on the host**, outside the wall: the engine's `program` and
  `machine` harnesses are `privileged` (`HARNESSES`, `src/runtime-client.ts`), and no step, agent or workflow can name either. So a
  sign-in a program uses, such as the one that lands a run, stays with the program and is mounted into no session and no check.
- **A run's steps are kept once, by digest**: the parsed steps (each with its agent's text) are one file, `steps.json`, in the frozen
  store (`frozen/<hex>/`), and the run's record names them as `stepsFiles` and holds no step: runs of one workflow share the file, and
  the keyspace refuses to delete it while a run names it. A reader asks `stepsOf`, which reads by the digest and remembers what it read.
  A run that has filed names its steps, always; one that has filed nothing and names none takes its folder as it stands.
- The run commits what a step left **before** filing its check and never after, so what a suite leaves
  behind is not committed under the step's name.
- **The step filed after a checked step is handed what the check said**, in its brief, under
  `## What <step>'s check said`: its verdict (exit N, did not finish, or why it cannot be read), the last lines
  of its stdout and its stderr, and every line of its stdout that starts `wf <name>:` — a lowercase name, a colon
  and a space, at the start of the line — whole, from the stdout the runtime kept and not only the tail
  (`reportedLines`, at most `REPORTED_LINES`). A check whose stdout the runtime did not keep — filed before it kept
  streams — has those lines read from the end of the log alone, and the section says so, with
  `"partial": true`: a line absent from it proves nothing. That is how a check marks what the next step must read: the nemia factory's pictures
  print `wf pictures: …`, and a reviewer whose fence reaches no log reads them in its brief. The step reads
  the check of the try or round it follows, read on the pass that files it.

The line is the workflow author's, for their repository. `check: npm test && npm run typecheck` is the check a
person used to run by hand at every trial merge, and every round of it is checked again. A step that changes a
web app adds `npm run build`, and `npm run e2e` where no `WF_BASE_REF` is set: a round's check runs no e2e, and a
gated ship runs the line whole on the merged tree.

### What a step's line says

| `wf get runs` | means | what waits on it |
|---|---|---|
| `waiting` | not filed yet | — |
| `waiting on r-xyz` | not filed: the run was started `--after` a run that has not succeeded, by hand or as a card of `wf start <folder>` — `(cancelled)`, `(failed)` or `(no such run)` beside one that will not without a person ([below](#a-run-that-waits-on-a-run-wf-start---after)) | — |
| `waiting for a run slot (2 of 2 in flight)` | not filed: `WF_MAX_RUNS` runs are in flight, and the tick files this run's roots once one settles, oldest held first ([below](#how-much-runs-at-once-wf_max_concurrent-and-wf_max_runs)) | — |
| the engine's phase: `working`, `needs-human` — and, beside a `needs-human`, what its harness says it waits for: `needs-human: waiting for a permission prompt` | still going — `needs-human` with no closeout is a session its harness blocked, which `wf retry` takes ([below](#trying-again-retries-and-wf-retry)) | waits |
| `unsigned` | it ended without the closeout it was asked for — its session went quiet, or its harness said `done`, and the engine recorded no statement (`closedOut: false`; a journal from before stage 4a says `failed`, `unsigned`, which the engine reads back as `former: 'unsigned'`, and one from before 2026-09-19 may say `succeeded`) — or without a field its `output:` declares, or its closeout named a file the run does not have, or the run's place refused to commit what it left, as on a branch that is not the run's (its note says what to do, and the next pass asks again) | **never runs** — the run nudges it once a round first, below |
| `succeeded · BLOCKED` | it signed off `blocked` | **never runs** |
| `checking` | signed off; its check is due or running. The api says which beside it (`RunStepStatus.checking`): `command`, a check's command runs on this machine; `start`, one has yet to start; `condition`, all that is left is a condition another writes | waits |
| `verified ✓` | its check exited 0 | is filed |
| `unverified · done` | signed off, and declared no `check:` | is filed, on the step's word |
| `awaiting approval` | signed off at its gate — verified first, where it has a check — and the try it is on is not approved ([below](#a-gate-a-handoff-that-waits-for-a-person--gate---gate-and-wf-approve)) | **never runs** — until a person approves it: `wf approve`; or sends the work back: `wf retry --message` |
| `rounds exhausted` | its `loop:` asked for another round on the last one `rounds:` allows | **never runs** — unless a person says once more, or accepts the work as it stands, below |
| `over budget $4.20 of $3` | its tries have together cost its `budget:` or more, and another session of it is the way on — or, on a looping step, a step of its loop is `over budget` ([above](#what-a-step-may-spend-budget)) | **never runs** — unless a person raises the cap: `wf retry --budget`, `nemia retry --round --budget` |
| `budget exhausted $3.02 of $3` | its harness ended its session at its `budget:` (a job: `claude`) | **never runs** — unless a person raises the cap: `wf retry --budget` |
| `failed ✗ check (exit 1)` | its check did not exit 0 — `unfinished` if it was stopped first | **never runs** — unless it is tried again, below |
| `failed`, `stopped` | the engine's verdict on the step's own task | **never runs** |

`→ waiting on you` names every step that is blocked, unsigned, refused by its check, out of rounds, over
budget, ended at its budget or awaiting approval — the last as `approve <step>` — and has no try or round due.
`→ to decide` is the run's own end, said above it and never twice: the last step's gate with the `wf approve` that answers it, or, once no
gate holds, the branch nobody has merged ([below](#the-end-of-a-run-is-its-branch)).
`wf decide` prints `FAILED CHECK:`, `CHECK DID NOT FINISH:`, `UNSIGNED:`, `UNVERIFIED:`, `ROUNDS EXHAUSTED`, `OVER
BUDGET`, `BUDGET EXHAUSTED` and `AWAITING APPROVAL` first, then each check's command and exit code and, for a check
that refused, the last 20 lines of stdout and of stderr.

A step over its budget is named for how it ended on its own work as well — `FAILED:` with its logs, `UNSIGNED:`,
`FAILED CHECK:` — since a cap reached does not make a broken session any less broken. The `OVER BUDGET` line then says
why each step is held: its own amounts, `implement ($4.25 of $3)`, or, for a looping step, the step its round would
file again, `review (held: its round would file implement again, which has cost $4.25 of its $3 budget)`. Its offer
says both: `implement: over budget (failed), $3.40 of $3. Raise its cap above $3.40 …`.

Beside each step's word, `wf get runs` puts what its tries have cost once the engine measured it — `verified ✓  $3.01`,
and `≥$3.01` where an ended session has no cost on it, which a command node, running none, never is — and on the run's line, the run's total. A word that already
shows the step's own spend, `over budget $4.20 of $3`, has nothing beside it. A looping step held on another step's
budget, `over budget — implement $4.25 of $3`, has its own cost beside it.

Every harness hands the closeout schema on: `claude` and `codex`.

### Trying again: `retries:` and `wf retry`

A check can refuse for a reason that is not the work. On one day on this repository it did four times: a
flaky parallel suite, a leaked `WF_STDERR`, a package missing from the worktree, and three checks the
harness killed for "low memory" with 16 GB free. The only remedy each time was editing the engine's journal
and the run's record by hand, with the daemon stopped, which nobody recorded. Now the run tries a step again,
on the workflow's word or a person's.

```md
---
check: npm test && npm run typecheck
retries: 1
---
```

- **`retries: n`.** When a step's check *refuses* it, the next tick re-files the step, continuing the step's
  own last session (`resumeFrom` the try before, as `resume:` does between steps). Its brief says what became
  of the last try, and carries the check's verdict as data: the command, the exit code, the last 300 lines of
  stdout and of stderr (`REFUSAL_LINES`, within each stream's last 64 kB: enough to fix what failed, where `nemia decide` shows
  20), and the sentence that it must not weaken the check. Beside that tail it is handed each stream whole, as a file in its own files
  folder it can read and search (`checks/<check task>.stdout.log` and `.stderr.log`, `writeCheckOutputs`), named in the brief with its
  line count and the ask to fix every failure in it, not only those at the end: up to `REFUSAL_FILE_BYTES` (8 MiB) a stream, its last
  8 MiB past it, said as cut. Where the files cannot be written the try is filed all the same, told why, with the tail alone. A try on a remote agent is handed no files: its brief carries no refusal (`remoteBrief`). At most `n` times. Past that
  the step waits on you, as before. `retries:` spends nothing on a try that failed, was lost or could not start: the
  runtime makes one attempt per start and tries nothing again on its own, so such a try settles `failed` and waits on
  `wf retry`. A `--continue` of one whose harness never named its session — it could not start, or was lost — continues the
  session it was started to continue (`continuesFrom`). A held-open step's answered turn is no different: one that fails,
  is lost or cannot start settles its task `failed`, and the next try is a `-tryN` task of its own, never another answer.
  A check the machine's OOM killer ended a process of, under its own limit (its memory record's `oom` at 0, *out of memory*), is no
  verdict on the work: the next tick runs the check again, and nothing else, as `--recheck` does, whatever it exited with and whatever
  `checkFailurePolicy:` says of the code. Its record keeps the try as a `recheck` marked `retried`, and it counts against `n` like any
  try of `retries:`. Past them, the step waits on you, offered `--recheck` first.
  A session continued after its check refused that finds what failed is not its work's — a test that varies, the machine — changes
  nothing and signs off as before: signing off again files the check again, within `n`, and its brief says so.
- **`checkFailurePolicy:` — which refusals are a person's.** A step's check can say which of its exit codes mean a refusal only a
  person can answer — no tool signed in, a remote not there — read against Kubernetes' Job `podFailurePolicy`:

  ```yaml
  checkFailurePolicy: { rules: [ { action: FailStep, onExitCodes: { operator: In, values: [78] } } ] }
  ```

  The rules are read in order, and the first whose `onExitCodes` holds of the exit code decides (`checkFailureAction`,
  `src/check/check-policy.ts`, proved by `contracts/check-failure-policy.contract.ts`); where none holds, or the check did not finish,
  the refusal is counted as before. On `FailStep` the run files no `retries:` try and spends none: the step reads `failed (check)` and
  waits on you, and `wf decide` offers `wf retry <run> <step> --recheck` first, saying the exit code, since the answer is outside the
  branch, and continuing its session beside it. The step is the Job, `retries:` its `backoffLimit`, so `FailJob` is `FailStep`; there is
  no `Ignore` (a try counted against nothing has no bound but the budget), no `FailIndex`, no `containerName` (a check is one command)
  and no `onPodConditions`. The key needs a `check:`, is frozen with the run, and a run frozen without it counts every refusal.
- **An unsigned step is nudged once, by the run, before it waits on you.** A session that ended without its statement
  — quiet, or `done` by its harness, without calling `StructuredOutput`; the engine records `closedOut: false`, and
  the run reads that as `unsigned` (`closeoutAsked`) — that said nothing is continued once:
  the next tick files the next try, its session continued, on no one's word (`cause: 'signoff'` on the record), with the same
  schema, model, effort, context window, tools and permission mode as the session it continues, told in
  `## Try <n>` that it ended without calling `StructuredOutput`, that the work stands and it should change
  nothing and sign off now, finishing first if it had not, and signing off anyway saying what stops it if it
  cannot. Once a round, never in a loop: a sign-off ask that ends unsigned too leaves the step `unsigned`, on you, and
  `wf get runs` says `try 2, asked to sign off by the run`, `wf decide` `UNSIGNED: implement (asked to sign off once
  by the run, and unsigned again)`. A person's ask for that try comes first. Not nudged: a step over its budget,
  a cancelled run, a closeout short of a declared field (a statement given), and a journal from before the
  engine said `unsigned` for `done`, any `done` recorded with no `closedOut` key, and a session that broke (a `failed`
  end with `closedOut: false` and no `former`). Why the run and not the engine: an engine allowance was per task,
  so a person's try would earn another in the same round; each engine attempt got the whole cap; and it restarted a
  session the harness failed too. The runtime makes one attempt per start since
  2026-09-23, and `maxAttempts:` is refused.
- **A closeout that names a file the run does not have is refused, and is no check.** On the pass that first reads a step's
  task signed, after it collected what the closeout named and before it judges the run, the tick reads each file of
  `artifacts` off the disk (`filesLacked`), once a task, and keeps on the step's record that it read them and each the run does
  not have (`filesRead`). A step whose current task has one reads `unsigned` (`ownStatus`, off the record, never the disk): no
  check is filed, so a suite is never spent on it, and nothing after it starts. Each reason is the step's to answer by writing
  the file where its brief says or taking the name off: `not there`, `missing`, `directory`, `escapes`, `outside`,
  `configuration`, `reserved`. A file still in the workspace whose copy the run did not make refuses nothing. The run continues
  such a step under the same one sign-off ask a round as a session that gave no closeout (`cause: 'signoff'`): its session
  continued, told in `## Try <n>` each file, why, a near name its files directory holds (the same last name in another case or
  folder), and the two fixes. A nudged try that names a missing file again leaves the step `unsigned`, on you: the
  tick's note names each file, `nemia decide` lists every file the step named and not which are missing, and `wf retry` tries it
  again, its brief naming each missing file and why (`lacksTold`). A task is read once (`filesDue`, by the record's
  `filesRead`), so a file its check, its gate's wait or a later step removes after its closeout was accepted unsigns nothing,
  and a recheck, the same task, reads none again; nor is a task read that signed before this rule (its settle counted in
  `settlesCounted`, a
  record that counts none, or its check filed already). A step on a remote agent is asked nothing. And the step after is told, for each folder handed to it,
  which of the files its step named are there as it is filed, by absolute path, and how many are not, which it does not name.
- **A check that did not finish did not refuse.** A check refuses when it runs to its end and exits non-zero:
  the engine settles it `failed`, with an exit code. One that was `stopped` (killed, never started), or
  `failed` without an exit code (stopped at its deadline, or lost), said nothing about the work. `retries`
  spends no try on it. `wf get runs` already says `failed ✗ check (unfinished)`, and `wf decide` says its check did
  not finish and offers `wf retry <run> <step> --recheck`.
- **`wf retry <run> <step> [--continue | --fresh | --model <m> | --recheck | --round] [--message "<answer>"]`** is a person's word for one more
  try. `--continue`, the default, continues the step's last session and tells it what happened. `--fresh` starts
  a new session on the same branch, with the whole brief. `--model <m>` does that on `m`. `--recheck` runs the
  check again on the work as it stands, and files no session. `--round` asks for a loop's next round instead
  ([*Going round again*](#going-round-again-loop-and-rounds)). A step may be tried again when it waits on you
  (its check did not pass, it ended unsigned, or it signed off blocked and its session has settled), or when
  its own session failed or was stopped. `--recheck` only applies where a check did not pass — and to a step whose session, continued
  after its check failed, signed off blocked with nothing committed since: the check of the try before it runs again on the branch as
  it is, as the same try, no session filed, and the blocked closeout stands on that check (`checking`, then `verified` or
  `failed (check)`). Nothing committed since is read off the world, never the session's word: the commit the branch was at when the
  run filed that check (`CheckTask.tip`) against where it is now, once the run has handed the blocked session off
  (`blockedRecheck`, `contracts/blocked-recheck.contract.ts`). `wf decide` says beside a blocked step's
  answer the refusal of any `nemia retry` its `needs` names (`retriesNamed`). Each refusal
  says what to do instead: a step still running or checking, a verified step, a cancelled run, a try already
  asked for, a step the run is about to try again itself.
- **A session its harness blocked is tried again the same way.** A session can stop on the harness's own
  trouble, such as "Could not refresh your login because another Claude Code process is refreshing it". The
  engine then says `needs-human`, and the step has no closeout. `wf retry` takes such a step with `--continue` or
  `--fresh`, and refuses `--recheck`. The ask is written as any other. The next tick asks the engine to stop the
  session and files nothing, and a later pass, once the session has stopped, files the try as it files one for a
  stopped step: a continue continues the session. A step whose session is still working is refused as before. A
  caller takes the harness's word by passing it (`retry(…, { stopBlocked: true })`): `wf retry` does, and so does
  the board's `POST …/retry` (its banner's Continue); a caller that leaves it out is refused as before.
  The session can work again before a tick stops it, told something by a peer with no `wf up` running. The ask
  stands all the same: while the step's task has not settled, the tick stops its session, once, and files the try
  when it has, whatever the harness says by then. `wf retry` itself still refuses a step whose session works.
- **And it says what the harness is waiting for.** `claude agents --json` reads a blocked session with a
  `waitingFor` beside its state — `permission prompt` — and the engine carries that word onto the task's view
  (`TaskView.waitingFor`), judging nothing by it. `wf get runs` puts it beside the phase
  (`needs-human: waiting for a permission prompt`), and `wf decide` says it with where a person answers it
  (`waiting for a permission prompt — answer it in Claude Code: claude agents, session ae/<task>/1`); so does
  the board. It is the harness's own word, not a vocabulary of ours, and it is read afresh each pass: a session
  that stops waiting stops carrying it, with nothing left over. **Beside the phase, never in it** — everything
  that judges a blocked step compares the engine's `needs-human` exactly (`harnessBlocked`, the api's `needsOf`,
  the board's chip), so only what `wf get runs` prints gains the word. A harness that says nothing — codex,
  which reports no blocked session at all — leaves the line as it was.
- **An ask is a record of the store, beside the run's.** `wf retry` creates the ask `retry-<step>-<n>` among the
  run's asks in the store's keyspace (`<root>/db/state.db`), never over one there, and never writes the run's
  record. Every pass reads the run's asks. The next pass files try `n`, then writes the record and sets the ask
  aside under `done/` in one transaction (the Run door's `settle`). The ask names its try, and a try's ids are
  derived (`<run>-<step>-try<n>`, `<run>-<step>-try<n>-check`). So a pass that dies after filing a try leaves
  the ask waiting, and the next pass adopts the try it filed rather than filing another. A record at an ask's
  name that does not read as one is honoured by no pass, and `wf get runs` shows nothing asked. So `wf retry` refuses
  to write over it, and the refusal names its key. `nemia retry --round` does the same. Asks are rows of the
  database, and no file is read for one.
- **A step that asks gets an answer: `--message "<answer>"`.** A session nobody sits beside has no
  AskUserQuestion and no plan mode (plan §4 Q), so a step that needs a person asks the run's way: it signs off
  `blocked`, with the question in `needs`, which ends its session and puts the question on the record. The
  answer rides on the ask — `message`, in the person's own file — beside `--continue`, `--fresh` or `--model <m>`,
  and the next tick carries it into the try's brief inside `## Try <n>`, as `## Your answer`: the text as it was
  written, in a fence longer than any run of backticks in it, so a pasted snippet cannot close the section or
  swallow the contract after it — after on whose word the try is and before what the check said. Every step after it, directly
  or through another, is handed the answer too, under `## Answered`: what a person decided there is what the work after is judged
  by, as an approval's words are. A step that did not sign off blocked
  may be told something too. `--message` takes the next argument as the answer, whatever it starts with, so
  an answer about a flag names it; `--message=<answer>` carries one that is only one of the verb's own flags.
  Refused before anything is written: an empty message, and `--message` with `--recheck`, which files no
  session to read it. A hand-written ask file is held to the same word by the tick,
  and one from before messages reads as it did. The record keeps no message: what `wf get runs` and `wf decide` say
  of an answered try is read off the ask file, waiting or in `done/`.
- **A step at its gate is sent back with `--message`.** A gated step that signed off, and waits for a person's approval — or
  was approved and nothing after it is filed yet — takes `--continue` or `--fresh` with the objection, and is refused without
  words or with `--recheck` ([*A gate*](#a-gate-a-handoff-that-waits-for-a-person--gate---gate-and-wf-approve)).
- **An answer to a Claude Code job is its task's next turn.** A `claude` step is filed held open: when it
  signs, the engine's task waits for a word with nothing running, and `wf get runs` prints the engine's `input-required` beside the run's
  word (`input-required · BLOCKED`). A `--continue` that answers a blocked sign-off, or sends back a step at its gate, is the tick's
  `answer` to that task — the same task id, in the session that signed, with what is left of the step's cap — and the record gains
  the try as any other. Any other try (`--fresh`, `--model`, `--recheck`, `retries:`, the run's sign-off ask) closes the waiting
  task and files `-try<n>`. The run closes a task nobody is to answer on the pass that reads it waiting — an ungated step that signed,
  a gate approved, a run called off or pruned — and a close the engine refuses is a note on the pass. So it closes one its step has
  left behind, whatever moved the step on (a merge, a round, an older release): nobody can answer it, and left open it would keep the
  run from rest. Its try keeps when and why, `setAside`, written on the pass before the close, and says so where the run is read.
  `nemia cancel` and `nemia delete runs` close such a task at once, with no word on the try. A task filed before this, and a
  step on another harness, settles at its sign-off, and its tries are `-try<n>` tasks, as they were.
- **A step past its budget needs `--budget <amount>`.** A step `over budget` or `budget exhausted` waits on you like a refused
  check, and `retries:` never tries it. `wf decide` offers `wf retry <run> <step> --budget <amount>` for those two statuses,
  with what the step has cost and the cap; a step whose check did not finish past its budget is offered `--recheck` first, which
  needs none. A session of one is refused without `--budget`, or with one not above what the step has cost, and the try's brief
  says why its last try ended and, beside it, that the cap was raised ([What a step may spend](#what-a-step-may-spend-budget)).
- **The record keeps the current try where it always was.** `steps[name].taskId` and `steps[name].check` are
  the current try's, so everything that reads them reads the try that decides the step. The tries before it
  go under `steps[name].tries`, in order, each with its `cause`, what replaced it: `retries`, `continue` (`nudge` in a record written before decision 7, read as `continue`), `fresh` (and its
  model) or `recheck` — and the cap a `--budget` raised, when one did. A person's tries do not spend the step's `retries`.
  A try is a new runtime task, as a Kubernetes Job makes a new Pod; an attempt is the runtime's restart inside one task. A record
  written before the key was `cause` says it `then`, and reads as `cause`.
- **`wf get runs`** puts the try beside the step's line, without changing the step's word: `try 2 due — retries: 1,
  0 spent`, `try 2 asked (--recheck) — the next tick files it`, `try 2 asked (--continue, with your answer)`,
  `try 2 asked (--continue) — stopping its blocked session, then the tick files it` beside a `needs-human` (or
  `stopping its session` beside a session that works again since it was asked), and
  once filed `try 2, by retries: 1` or `try 2, continued on your word, answered`. A step with a try due is not
  waiting on you. **`wf decide`** names the try each closeout and check belong to — for a try you answered,
  with what the try before it needed and your answer under it — and under *try again* gives the `wf retry` for
  each step that can take one; under a blocked step's `needs`, the `wf retry --message` that answers it.

`retries:` is absent unless an author writes it. A flaky suite would spend a whole session on a continue, so
whether a refusal is the agent's to answer or a person's is left to each workflow's author.

### Telling a running step something: `wf say`

A step steered mid-flight by a message to its session left nothing on its run, so its reviewer could not tell a scope a
person widened from a step overstepping (plan §4b). `wf say <run> <step> "<words>"` hands the words to the step's running
session through the engine's `say`, which journals them on the step's task as a `said` entry — `at`, `attempt`, `text`
(agent-runtime's README, *Telling a running session something*). That journal is the record. The verb writes nothing of
its own, and everything below reads the words back off the engine's view of the task.

- **Which session.** The step's current try's task, as `wf retry` finds it (`run.steps[step].taskId`). The words are
  everything after the step, so an unquoted sentence is one message.
- **Who said them.** Whoever holds the token the request presents (`stepSpeaker`): a session its run filed (a step's, or
  Nemia's) by its session token (`WF_SESSION_TOKEN`, or the api's `Authorization: Bearer`), and an agent by a standing
  token the person minted for it (`nemia token add <name> --user <user>`), each speaking as its own agent; the person,
  under any token of theirs, the board's cookie as a shell's, as the person. No word of the request says who it is from:
  `--as` and the api's `from` naming an agent are retired and refused (`Invalid`, naming the mint). The person's words reach
  the session as typed; an agent's in her chat's frame, `The agent <name> writes, not the person: …` (`framedForStep`), and
  who said each is read back off the journalled words (`saidBy`): the step's detail carries `from` and the words without
  the frame (`words`) where an agent spoke, and the board draws them under `<name> · agent`, apart from the person's.
- **Kept until the session begins.** Words for a step with no session yet are kept, not delivered, and the answer says so
  (`kept: true`, with the try). Nothing of the step filed: they are kept beside the run's record (`saidBefore`), for its first
  try's brief, which the pass composes again where more come before the step is filed; words that come once it is filed go to
  its task. Filed and waiting to begin, for a slot for instance: the engine journals them on that try's task (`ahead`), and
  the runtime adds them to its brief as the session begins. Either way the session reads them once, as `## Said before you
  started`, each under who said it and when. Where a try's session never began — its harness refused to start it, or it was
  stopped before it began — the next try is handed its words, back to the last try that began (`unheardFor`).
- **Refused**, exit code 2 and nothing said, in the package's words first: a step the run does not have, a cancelled run,
  a step between tries, and one whose task has settled — words for it go into its next try's brief, with
  `wf retry --message`. Then the engine's own, verbatim (`say: …`): empty words, a harness with no
  way in (`codex`), a task in `bypassPermissions`, a session its harness does not list running. Words
  its harness did not take reject with no exit code: nothing was journalled, so say them again.
- **`wf get runs`** notes a step whose current try was told something, after the try it is on: `said to 2×`, and
  `said to 1× before it ran` for words kept until its session began.
- **`wf decide`** prints each thing said under the step, before its closeout — `said to try 1, at <time>:`, or
  `kept for try 1, at <time>:`, then the
  words in a fence, as data — for every try of the step, so the person who lands the work reads what the step was told.
- **A try that continues the session is handed them again.** Taken is not read: words said in the moment before a job's
  result are journalled and never reach it (agent-runtime's issue 29), and a `--bg` session blocked on a prompt kept them
  queued and lost them when it was continued (issue 16, closed with that road). So a
  try or a round that continues the session — `wf retry --continue`, `retries:`, a round, the board's Continue — carries
  what was said to the last try's task as `## Said to your session`, inside `## Try <n>` or `## Round <n>`: each
  message with its time, fenced, before `## Your answer`. Words kept before that session began are left out: they were in
  its brief. A new session (`--fresh`, or a continue with nothing to
  continue) is handed none, as it is handed none of the last one's conversation: say it again with `--message`.
- **A session at work is told its factory's new rules**, once for each change of them, by the pass over its run (`tellRules`,
  `src/rules-told/`), through the same `say`, with the factory as its `actor`: no person and no agent says it. It reads the lines
  that moved, as a diff, or the rules whole where the diff says no less. Which rules it is owed is proved
  (`contracts/rules-owed.contract.ts`): the file as it stands where the factory follows revisions; where it is pinned, those the run
  took, so an edit tells its sessions nothing until `nemia refresh <run>`. A step filed after the edit is told nothing, since its
  prompt holds the new rules, nor is one that waits at a gate, a step on a remote agent, a command node, which runs no session, or a run called off. What a session holds is
  its frozen step's rules until it is told others or the step is rendered again, then the record's `rulesHeld`, kept with its task. A pass
  killed between the words and the record finds the same words last on the task's journal and only writes the record.
  - A pass waits for no session: one just started, which the engine would look for (`SAY_LOOKS_MS`), is told by a later pass, and
    one whose task has begun no attempt has the words kept for its brief. A pass tells four at most, over every run
    (`TELLINGS_A_PASS`), and the ones after it the rest, a second apart. A session that could not be told counts, is marked
    (`rulesHeld.untoldAt`) and is asked again 30 s later (`TELL_FAILED_MS`), so the sessions that can be told are reached meanwhile.
  - A harness with no way in (`codex`) is asked once for the same rules; its next filing holds them.
  - It is counted apart, `told new rules 1×` in `wf get runs`, is one line in `wf decide`, and is left out of the next
    try's and round's brief, whose prompt holds the rules.
  - The person's custom instructions and the step's policy are not told: the first are one person's words, not the factory's, and the
    second changes with keys a running session cannot take (its fence, its checks, its closeout). Both reach the next filing.
  - Told is not read, as for any words: a rule that must hold is a fence or a check.
- **On the board**, the session page (`/runs/<run>/steps/<step>/session`) has a prompt box under the conversation. It posts to
  `POST /api/namespaces/:namespace/runs/:runId/steps/:step/say`, guarded as the retry route is, which calls this verb: a refusal shows under the
  box as the package or the engine words it, and words typed while a message is being said are kept. The step's detail
  carries `said`, and the page draws each as a turn of its own, once: where the session's transcript shows the words
  reaching it, the turn stands in place of that line. Words said before the session began stand just after its brief.
  The box is open while the step waits to begin, filed or not, and closed, with the reason, between two tries, on a run called off
  or pruned, and once the session is over. `said` also carries, first, the words kept before the step was filed, on its first try
  alone (`keptBefore`), so they are shown after a reload. Each says who said it as data (`actor`): the board says `You said` of
  the viewer's own, draws anyone else's under their name, and heads a factory's `Factory`.

### A step's lifecycle

A step's status is one of twenty-two words (`StepStatus`), worked out afresh on every pass from facts — its task's phase, its
closeout, its check, an approval, its spend (`ownStatus` and `standing`, `src/status/status.ts`). Nothing holds a step's state
between passes, and no machine decides the word. What each word means to what reads it — what follows it does, whether it breaks the run, how a try takes it on — is one table, `STEP_MEANS` (`src/step-meaning/step-meaning.ts`), which every reader asks in place of a list of words of its own. A step whose task the engine has no record of reads `lost`: it breaks the run, and `nemia retry <run> <step> --fresh` takes it on. The step machine (`src/step-machine/step-machine.ts`) is the drawing of the moves
those functions make: each word a state, each move an edge named by the fact that makes it (`STEP_EDGES`). A replay holds it to
them (`src/step-machine/step-machine.test.ts`): a step's record moved fact by fact, each pair of words read through `stepStatus` must
be an edge, and every edge must be walked. A filed step reads `pending` again only once it stopped or signed off: a round
unfiles its loop. A new word is a state, or the typecheck refuses it; a new move is an
edge some walk takes, or the replay refuses it.

<!-- diagram:step:begin — generated, from the repository's root: node -e "import('./packages/agent-orchestrator/src/step-machine/step-machine.ts').then((m) => console.log(m.stepDiagram()))" -->
```mermaid
stateDiagram-v2
  [*] --> pending
  state "pending" as pending
  state "running" as running
  state "checking" as checking
  state "verified" as verified
  state "unverified" as unverified
  state "awaiting approval" as awaiting_approval
  state "exhausted" as exhausted
  state "blocked" as blocked
  state "unsigned" as unsigned
  state "denied" as denied
  state "failed (check)" as failed_check
  state "failed" as failed
  state "stopped" as stopped
  state "lost" as lost
  state "budget exhausted" as budget_exhausted
  state "over budget" as over_budget
  state "skipped" as skipped
  state "omitted" as omitted
  state "sent" as sent
  state "joining" as joining
  state "part stopped" as part_stopped
  state "joined" as joined
  pending --> running: filed
  pending --> unverified: answered by its table
  pending --> unsigned: its table answered no route
  pending --> skipped: its route not taken
  pending --> joining: its split started its parts
  pending --> part_stopped: a part of its split is stopped
  pending --> joined: its split started no part
  joining --> part_stopped: a part failed or was called off
  part_stopped --> joining: the part mended or released
  joining --> joined: every part over
  part_stopped --> joined: its last part released
  pending --> sent: its card filed
  pending --> checking: filed with nothing to run: its checks laid
  skipped --> pending: a new route, before a follower is filed
  running --> unverified: signed, with no check
  running --> checking: signed, with a check
  running --> awaiting_approval: signed, at its gate
  running --> exhausted: again, at its rounds
  running --> blocked: signed blocked
  running --> unsigned: ended with no closeout the run accepts
  running --> denied: signed, denied a call under denials fail
  running --> failed: its session failed
  running --> stopped: its session stopped
  running --> lost: the engine lost its task
  running --> budget_exhausted: cut off at its budget
  running --> over_budget: failed, over its budget
  checking --> verified: its check passed
  checking --> awaiting_approval: its check passed, at its gate
  checking --> failed_check: its check refused or did not finish
  checking --> over_budget: its check refused, over its budget
  verified --> running: a round files its target again
  verified --> pending: a round unfiles its loop
  unverified --> pending: a round unfiles its loop
  awaiting_approval --> verified: approved, checked
  awaiting_approval --> unverified: approved
  awaiting_approval --> running: sent back from its gate
  exhausted --> unverified: accepted at its rounds
  exhausted --> pending: a round on your word
  blocked --> running: tried again
  blocked --> over_budget: its session settled, over its budget
  blocked --> checking: its failed check run again, nothing committed since
  unsigned --> running: tried again
  denied --> running: tried again
  failed_check --> running: tried again
  failed_check --> checking: checked again, or a wait node tried again
  failed --> running: tried again
  stopped --> running: tried again
  lost --> running: tried again, fresh
  budget_exhausted --> running: tried again, with a budget
  budget_exhausted --> checking: its check run on your word
  over_budget --> running: tried again, with a budget
  over_budget --> pending: a round on your word, with a budget
  running --> omitted: the run goes on without it
  checking --> omitted: the run goes on without it
  blocked --> omitted: the run goes on without it
  unsigned --> omitted: the run goes on without it
  exhausted --> omitted: the run goes on without it
  over_budget --> omitted: the run goes on without it
  budget_exhausted --> omitted: the run goes on without it
  denied --> omitted: the run goes on without it
  failed_check --> omitted: the run goes on without it
  failed --> omitted: the run goes on without it
  stopped --> omitted: the run goes on without it
  lost --> omitted: the run goes on without it
  omitted --> blocked: no step before its follower is done
  omitted --> unsigned: no step before its follower is done
  omitted --> exhausted: no step before its follower is done
  omitted --> over_budget: no step before its follower is done
  omitted --> budget_exhausted: no step before its follower is done
  omitted --> denied: no step before its follower is done
  omitted --> failed_check: no step before its follower is done
  omitted --> failed: no step before its follower is done
  omitted --> stopped: no step before its follower is done
  omitted --> lost: no step before its follower is done
  omitted --> running: tried again, its follower not filed
  omitted --> checking: checked again, its follower not filed
  omitted --> unverified: accepted at its rounds, its follower not filed
  omitted --> pending: a round on your word, its follower not filed
```
<!-- diagram:step:end -->

### Going round again: `loop:` and `rounds:`

A workflow of implement, review and respond, then a person reading the reply beside the findings, leaves
two gaps. When the reply changed code, nobody reviewed the change; when a finding was wrong, the
argument reached the person cold. The edge back closes that: implement ⇄ review until the reviewer says
the change is done, at most a few rounds — more is the sign of a design question or a decision — then a
person.

```md
---
harness: codex
after: implement
output: review.schema.json   # findings, and again: boolean
loop: implement
rounds: 3
codex:
  fence:
    sandbox: read-only
---
```

- **`loop: <step>`** names a step this one waits on, through `after`, to run again. **`rounds: N`**
  caps the rounds, the first included, and is 3 when it does not say. The looping step's `output:`
  must declare `again` as a boolean.
- **The judgement stays the reviewer's.** When the looping step is verified — or unverified, with no
  check — and its closeout says `again: true` with rounds left, the next tick files a round: the target
  again, its last session continued and handed what the looping step declared, as data, under *From
  review* — the findings, never `again` or the summary. Then every step between them, then the looping
  step, each a new session. `again: false` lets what waits on the looping step start, or ends the run
  succeeded. It is the rule `blocked` already follows: an agent's word the run routes on, and a count,
  with no condition and no expression.
- **The loop contract is the run's, not the folder's.** The target is told `respond.md`'s three honest
  answers: fix it; say why not, in `replies`, which the run asks of it from round 2 (`fixed`
  or `won't fix`, and why) and hands the next reviewer as data, under *Replies from implement*; or
  sign off `blocked`, which stops the run for a person. A target that answers nothing, or an empty
  list, is `unsigned`. `replies` is in the target's closeout schema from round 1, where it answers `[]`
  and nothing reads it: a continued session asked for a changed schema rebuilds its whole prompt cache.
  The looping step is told, every round, what its `again` does and which round it is. A new session of
  the target within a round — `wf retry --fresh`, or a continue with no session left — is
  handed the round's contract and findings again, off the looping step's try that asked for the round.
- **At the cap, a person — and they have two answers.** `again: true` on the last round files nothing:
  the step reads `rounds exhausted`, nothing that waits on it runs, and `wf decide` says `ROUNDS
  EXHAUSTED`, prints the last findings and offers both. **Once more** is `nemia retry <run> --round`. Like
  any try, it writes an ask, the record `round-<step>-<n>` among the run's asks, which the next tick honours once. It
  is refused while a round is running, while the run would go round itself, on a loop that ended with
  `again: false`, on a step of the loop that stopped (that is a try's, without `--round`), and on a cancelled run.
- **Enough: `nemia approve <run> [<step>] --message "<why>"`**, the approval of a loop out of rounds. A reviewer that finds anything says `again:
  true`, and a large change always has something left to find; a person who has read the findings and
  judged them follow-up work says so, and the steps that wait on the looping step are filed as if it had
  said `again: false` — so a gated step goes to its gate, `awaiting approval`, and is approved or not
  as ever. The words are not optional: an acceptance is nothing but its reason. It writes
  the ask `accept-<step>-<try>` among the run's, never over one there, beside the round asks, and the tick reads
  it with the run on every pass and never copies it into the record — level-triggered, like an approval.
  The step is named where a folder has several loops, and guessed where it has one. It is keyed by the
  looping step's *try*, not by its round, so a send-back spends it as it spends an approval: the loop is
  open again and its findings with it, and the file moves to `done/` whole. Refused by name, exit 2, with
  nothing written: no words or empty ones, a cancelled run, a step the run does not have, a step with no
  `loop:`, a folder with no loop or several unnamed, the try already accepted, a round already asked for,
  a loop below its cap — which goes round by itself — a round held on a budget, where raising the cap is
  the way on, a loop that ended `again: false`, and a round still running. A file at the acceptance's name
  that is not one is honoured by no pass, which says so in its notes and leaves the file alone. The board
  accepts through the same function: its `approve` row takes the reason and posts it to the api's
  `POST /api/namespaces/:namespace/runs/:runId/steps/:step/approve`, which calls `accept()` and shows its refusals in these words.
- **Taking it back is only a file to delete until a tick has acted on it.** `nemia retry --round` on an accepted loop
  refuses, and what it says depends on that: while nothing waiting on the loop has been filed, nothing has
  been done on the person's word, and the refusal names `accept-<step>-<try>` to delete before asking again.
  Once a tick has filed what waited, deleting that file does not take the step it filed back — it only makes
  the loop read `rounds exhausted` again — so the refusal says where the run stands instead, and a round is
  refused a second time, by the step after the loop that is already filed. The way on there is the run's own:
  approve the step, or send the work back through the loop (`wf retry <run> <step> --message`).
- **What it leaves on the record.** `wf get runs` says `round 3 of 3, and it asked again — accepted as it stands
  <time>, its findings open` beside the looping step — the time, never the person's words, which are free
  text and would break the column. `wf decide` says it in full, with the words. And the step after the loop
  is handed `## Accepted` — who ended it, when, and why — then `## From <step>` with the findings the loop
  left open, minus `again`, so the shipper and whoever reads the merge know what is still outstanding.
- **A round is a try.** Each step of the loop moves its current try behind it with `cause: 'round'`, so
  `steps[name].taskId` and `.check` stay the current try's and ids stay `<run>-<step>-try<n>`. A pass
  that files a round and dies before writing the record is adopted by the next, as a try is. `wf get runs`
  says `round 2 of 3` beside each step of the loop, and `round 2 of 3 due` while the next tick has it
  to file.
- **A loop past a budget.** A round that would file a step of the loop over its `budget:` is not filed on the looping
  step's word: both read `over budget`, and `nemia retry <run> --round --budget <amount>` raises the cap of each such step for the round —
  refused without it, or with one not above what they have cost. A loop `rounds exhausted` with a step past its budget asks for
  `--budget` with its once more too.
- **A loop is a chain.** At load the run refuses a `loop:` that names no step this one waits on, a
  looping step without a boolean `again`, `rounds:` without `loop:`, a step in the loop that forks or
  merges a worktree of its own (cut once, off round 1's branch, it would judge work that is no longer
  the change), a step in it that `resume:`s, a step in two loops, and a target whose `output:` already
  declares `replies`.

**`retries:` and `loop:` answer different questions.** `retries:` is the run's answer to a *check*
refusing one step: that step again, nudged with what the check said, because the work did not pass.
`loop:` is the answer to a *reviewer* asking for more: an earlier step again, handed the findings, then
the steps back to the reviewer, because the work passed and a second engineer is not done with it. A
check that refuses the target inside a round is still `retries:`'s, and `retries:` counts within a
round: a round is new work, and its check may refuse it afresh.

The tests' team (`test/fixtures/team/dev/`) is implement ⇄ review → ship: its `review.md` loops back to
`implement` with `rounds: 3`. A `respond` step is not needed: its three answers are the loop contract.

### Routes: a condition — `kind: condition`, `routes:` and `route:`

Every node file says its **`kind:`**: `step`, `condition`, `workflow`, `card`, `command` or `wait`. Each kind takes its own keys
(`NODE_KIND_KEYS` in `objects`), and load refuses any other key, naming it and the kinds that take it; a file with no `kind:` is refused.

A **condition** is a node of `kind: condition` with `routes:`: a map from each answer to the node or nodes it starts, or to `end`
(`routes: { web: build-web, backend: [build-backend, notify], docs: end }`). The answers are at least two, each a word
(`[a-z][a-z0-9-]*`). `route:` says how it picks, one of three kinds, each answering one name of the list:

- **A table**, the default: `route: { from: scope.surface, table: { web: web, backend: backend, docs: docs } }`. It reads a field of a
  handoff, `from: <handoff>.<field>`, the producer's signed closeout — a fact the producer's `output:` declares as an enum (*the surface it changes*), never a route — and
  looks it up. It runs nowhere: the pass reads it. Load refuses a table that is not closed: a key outside the field's enum, a value of the
  enum with no row, a row whose route is not in `routes:`. A value the table answers no route for reads `unsigned`.
- **A script**: `route: { script: routes/pick.ts }`, the author's code, read from the run's frozen workflow files and filed as the
  condition's own task on the runtime's command harness. It is handed its request in a file and writes its answer to the file the
  runtime reads at exit and keeps on the attempt (a command task's `terminationMessagePath`); stdout cannot spoof it. Exit 0 with no
  answer that decodes reads `unsigned`, a non-zero exit `failed`, no exit `stopped`.
- **A judge**: `route: judge`, a read-only session whose closeout says `route`, one of `routes:`: the run adds the field to its
  closeout schema, and a closeout without it is unsigned. Its agent is its `agent:` or the one a factory hires into it (`nemia factory
  hire <factory> <agent> --step <workflow>/<condition>`); load refuses a fence that writes (on Claude Code, `permissionMode: dontAsk`
  with no `Edit` rule, or no tool that writes; on Codex, `sandbox: read-only`), and a start refuses one that nothing hired. Its brief
  names each route with what it reaches — a step by its note's first line, a workflow node by its card — or that it ends the run.

Each step says its routing as data on the run object (`route`, `stepRoute`, proved by `contracts/step-route.contract.ts`): the route a
condition took or, at its gate, proposes, with who answered it (`by`: table, script, judge or person), and on a node passed by, the
condition that took another route and which. No reader takes it from the step's sentence.

Any kind may answer `unsure` with its reason instead: the condition reads `blocked`, and a person names the route. A table or a script
condition names no `agent:`. Load refuses `workspace:`, `check:`, `retries:` and `resume:` on a condition.

A table or a judge condition cuts no worktree and commits nothing, and a step after one takes its workspace as if it followed the
condition's first parent by name. A step after a script condition takes its workspace from where the script ran: as if it followed the step
whose workspace that was, or the condition itself where the script was cut a workspace of its own. A script runs where a command node there
would (`commandHome`, *A command node*, below), its first parent by name asked first, and never in a person's clone. Where no step before
it stood in a workspace of the run's, it is cut one as a first command is: its record keeps it, and what the script leaves there is handed
off under the condition's name. `nemia retry` runs the script again, in the same place.

A route names the nodes it starts, so a node needs no key to say which route it runs on: the condition adds itself to the `after:` of
each node its routes name. `end` is the reserved target: the run ends on that route, which succeeds, and no node is named `end`. Load
refuses a route naming no node, a node two conditions start, `after: <condition>` on a node no route starts, and a node named `end`. A route never goes back: an edge back is a `loop:` and nothing else, and a loop's
span holds no condition but the looping step and no node a route starts but its target.

A **workflow node** is a route to another workflow: `workflow: dev` beside its `kind: workflow` and `after:`, and no agent, workspace, check or
gate. Once it is due it **starts a run** of the named workflow directly (a bare name, resolved through the factory as a card's start
resolves it, `workflowPlace`) and files no card, and reads **`sent`**, which satisfies `after`: the caller goes on, or ends. **A started
run does not wait for its caller to land**: it is handed its caller as context (*Context without a wait*), never `--after`, and waits for
a run slot like any run with nothing filed (admission puts it before any queued card). Each run keeps its own workspace, gate and
budget, and the parent's timing and cost never include its child's. The child's record names its parent (`startedBy`, `{ run, node }`),
frozen at start; the node's `sent` is `{ run, at }`, and the child's brief is the title its condition's producer signed off on (a table's
`from:` step, else the condition itself), where that step's `output:` declares one and it says one, else the run's own title, then why
it was started (`childBrief`); with **`brief: card`** (`NODE_BRIEFS`) it is the run's own card as it was given — its body, labels and
files, the files within the run's factory only — read through the Card door from the card the run was started from, else the run's
brief, then why it was started and the reason the producer signed off with, so a routing workflow hands a raw card on as it came.
A node starts one run: the node's claim (a `run_children` row of the run) is written in the transaction that makes the child's
record, so a pass that started a child and died before writing `sent` finds it again and adopts it, and a second start is refused
(`childStartedTwice`). A start the factory refuses (a workflow it does not offer or wire) is written on the node as `refused` and tried
again on each pass, so the run waits, with the refusal as the node's sentence, until the factory is fixed.

**`forEach: <step>.<field>`** on a workflow node starts one run for each **part** of a list instead of one: the field is a step's declared
output marked `"x-shape": "parts"` (`PARTS_SCHEMA`, `src/parts/parts.ts`), a list of `{ name, title, brief, after }`, each part named once
and needing only the parts listed before it, so the list's order is a start order and no cycle can be written. Load refuses it on a node
with no `workflow:` or with a `brief:`, on a step the node does not wait on, and on a field that does not declare the parts shape; the run
refuses a closeout whose parts cannot be started back to its agent (`partsRefusals`), and the node reads the same refusal again before it
starts anything, writing `refused` for a list that is refused. A list of no parts is a split of none, and the node says it started no run. Each part's run is briefed by its title and brief, handed the
parent as context, carries the parent's labels, names its parent and its part (`startedBy`, `{ run, node, part }`), and is started
`--after` the runs of the parts it needs, so a part waits for those that it needs, and a part whose need failed or was called off waits for
a person while the others go on. Each part has its own claim (a `run_children` row of the run, one for the part), written in the
transaction that makes its run, so a pass that died between two starts adopts the runs that stand and starts the rest, never one twice.
The node's `sent` is `{ runs: [{ part, run, at }] }`, written once every part has its run, and the parent ends then, unless a join waits for them (below). No card is filed for
a part, and each run keeps its own spec, approval, timing and cost.

**A join** (`kind: join`) waits for the runs a split started, a split being a workflow node with a `forEach:`, and hands what each
concluded to the steps right after it. It takes one key, `after:`, which names that one split (`joinSource`, proved by
`contracts/join-source.contract.ts`), and load refuses it with a body, a place or any other key, and inside a loop. `wf-examples/join` is
a whole one:

```markdown
---
kind: join
after: split
---
```

Nothing is filed for a join: while its parts run, the run holds no session, no run slot and no worktree. Each pass reads the parts' runs
afresh (`readJoins`, `src/joined/joined.verb.ts`) and writes what it saw on the join's record where it differs, and a part that ends, or
starts or stops asking a person, wakes the run that joins it. A part counts once its own run succeeded; a part that splits its own work
and wants it counted has a join of its own. Where the join stands is `partsJoined`, proved by `contracts/parts-joined.contract.ts`:

| A part's run | The join | The run | Its row |
| --- | --- | --- | --- |
| is at work, or waits on a thing | `joining` | `onParts` | `3 of 5 done` |
| asks a person itself: a gate, a question, a refused check, its budget | `joining` | `onParts` | names the part, its run and what it asks |
| failed with no try left | `part stopped` | waits on you | names the part, its run and that it failed: try its failed step again, or go on without it |
| was called off | `part stopped` | waits on you | the same, called off: go on without it, since a run called off takes no try |
| is missing from the store | `part stopped` | waits on you | the same, missing: cancel this run, since there is no run to try or release |
| was released by a person | counts it apart | | `4 of 5 done, 1 released` |

Each part is served with what its run is on as the join last read it (`on`: `work` while a session or a check's command of it runs on
this machine, `condition` once all that is left of what it has started is a condition another writes, else null; `partOn`, proved by
`contracts/part-on.contract.ts`) and `needsYou`, whether a person is asked: by the join about a part
that is stopped, or by the part's own run. A stopped part carries its own `blocker`, why it stopped and its fixes (`partStops`,
`src/step-stop/step-stop.verb.ts`): commands their handlers take as the join last read the part, cancelling this run the last of them. The
blocker of a part missing from the store then says in words, with no command, to start the work again. A part that starts or stops work moves its `on`, which wakes the run that joins it.

A run whose parts are not over is a state of its own in the list (`onParts`, which a person reads as joining): not among what waits on you, nor among the runs at work. Its clock
counts that time as rest; only while a part is stopped is it the person's time, from when the join turned to them.

Once every part succeeded or was released, the join passes: it writes what each part concluded into its artifacts folder
(`parts.json`), then marks itself passed. The steps right after it are briefed from that file, on every try, under `## From join
<step>`: each part, its run, and its last closeout, or that a person released it and how its run had ended. So a part tried again, called
off or forgotten later undoes nothing. The changes themselves are not handed on: a step that needs them reads the main branch. The run's
result is its last steps, where a run with no join routes on.

Calling off a run at its join stops that run alone: its parts keep running, and `nemia cancel` names those still going. A part a join
still waits for is not forgotten (`nemia delete runs`, `nemia prune`), and a hold or an ask that would make a part wait on its parent is
refused. A join is not retried: retry the part's run, or release it.

**A card follows its work from run to run** (`cardWork`, proved by `contracts/card-work.contract.ts`): the runs started from the card,
then each run a node of one of them started, in the order they were made. The card's served `runs`, its `state` and its `phase` cover
them all, and a card that waits on it (`after:`) is released only when every run of its work has succeeded or been released by a person (the run that started the others
among them), and its `state` is `waiting` while any run of its work waits on a person, else the first run still in play, else the first that ended without succeeding, else `succeeded`
(`cardState`, `contracts/card-state.contract.ts`): one part of a cut that failed keeps the card from reading `succeeded`.
Its `asks` names each of those runs a person goes to, with the part it was started for (`cardAsks`, `contracts/card-asks.contract.ts`): a
part that asks, or that stopped, in place of the run that waits at the join. `nemia inbox resend <card>` sends on the latest run of the work,
and `nemia resend <run>` sends on a run that has no card behind it.

**A card node** (`kind: card`) acts on cards and runs no agent, check, gate or workspace, as a workflow node does not.
With no `forEach:` it sends the run's own card back: it names no `workflow:`, and in two writes, in order, it edits the card's labels as its
`relabel:` lists, kubectl's — `key=value` sets a key and `key-` removes it, each taken over the value the card had, so
`relabel: [stage=backlog, ready-]` moves the card to the backlog and keeps its other labels (an empty list, as a setting
left empty fills it, edits none) — and then releases the card's claim (`RunStore.release`). The card keeps its name and its text, and
reads `filed`, or `queued` where a trigger selects its new labels, and `nemia start` may start it again; the run stays in the card's
history (`status.sentBackBy`) and ends succeeded. Its `sent` is `{ card, at }` naming the run's own card, and so is every record
written before a node started runs. The node decides from the claim on every pass (`sendBackStep`): a pass that released the claim and
died before writing `sent` writes it and edits no label again. A run started from no card has none to send back: `nemia start` refuses a
workflow with such a node unless the run starts from a card, and a run that reaches the node with none is written `refused` there.
Load refuses a `workflow:` on a card node with no `forEach:`, `brief:` on a node with no `workflow:`, `relabel:` on a node with a `forEach:`, and an edit
`nemia label` would refuse (`parseLabelEdits`); the retired `card: create | patch | delete`, `card: given` (now `brief: card`), `card: routed`
(delete it) and the node's former `backlog` word are refused naming the fix, and a run frozen with any still reads (`former.ts`). A judge's
brief says what a card node does.

With `forEach: <step>.<field>` a card node carries out each change of a list a step signed off with, a field declared `"x-shape": "changes"`:
each item is `{ kind, action, name, resourceVersion, body, labels, files, workflow }` (`CHANGES_SCHEMA`, `src/changes/changes.ts`), `kind` the thing it
acts on (`Card`, the one kind so far) and `action` one of `create`, `patch` or `delete`, and sign-off refuses an item whose action cannot be
carried out, naming the field. `files` names files the run's own card carries, as `nemia get cards` lists them: a card filed carries each under its
name by the same File id, no bytes copied, and a `patch` naming one replaces the card's files with them (an empty `files` keeps the card's
own). `workflow` names the workflow the card is for: a card filed with none is for the node's own `workflow:`, and names none where the node
says none either; on a `patch`, null keeps the card's. The list of a run started before the key reads with none. Sign-off also refuses, back in the step's own session, what the store says of an item (`cardsRefused`, `src/card-node/listed-cards.store.ts`): a
label value the run's factory does not take, judged of a `patch` by the labels it changes, as `nemia label` judges them, a workflow the
factory does not attach, naming those it does, and a file name the
run's card does not carry, or any name in a run started from no card, and a `patch` of a card written since the step read it, naming the
version read and the one the card stands at. It names the field, the card and what to give instead, every reason at once.
`create` files each card under `<run>-<node>-<name>` (past the 252 characters a card's name may be, `CARD_NAME_MOST`, its start and a digest of
the whole: `filedNameOf`) with the item's labels and the run as its `from:`, so a name already
there reads as filed and a retry files nothing twice; it goes by name alone, two cards may share a title. `patch` writes the whole body (null keeps
the card's own) and the label edits through `replaceCard`, as `nemia apply` writes a card; `delete` removes the card. A `patch` or `delete`
names the `resourceVersion` the step read. What is done to each card is one pure decision, `cardActOf` (`contracts/card-act.contract.ts`): a card
that is gone, started, written since the step read it or the run's own is skipped, never failed, and a patch that already reads so is left; one written since carries in its `message` the version it stands at. The
node's `sent` is `{ cards: [{ card, act, message }], at }`, written once every card is done, with one line a card in the pass's notes. A card
refused for what its item says when the node comes to it (the factory stopped taking a label value or detached a workflow after the sign-off, the run's card lost a
file) is recorded `refused` with why in its `message`, the other cards are carried out and the run goes on to its end: a signed list never
changes, so a person files or edits that card by hand. A card the store failed on writes the node's `refused` and is tried again on each pass. A delete does not compare the revision at the
door, so a write landing between the read and the removal within one pass is lost.

**A step says what it asks around its gate** as a field declared `"x-shape": "asks"` (`ASKS_SCHEMA`, `src/step-asks/step-asks.ts`), a list of
`{ kind: "wait", name, on: { kind: "Run" | "Card", name }, why }`, met when the run, or the card's work, succeeds or is released, and
`{ kind: "do", name, what, why }`, a thing only a person can do outside Nemia. Sign-off refuses a list that cannot hold, back in the step's own
session: a name or an awaited thing given twice, a name a check of the step waits on, a run or a card that is not there, the run itself or its
own card, a cancelled run, and one that already waits on this run (`contracts/step-asks.contract.ts`). An ask never blocks the approval.
Approving puts the run's one hold on every open wait, in the transaction that writes the approval, so no pass falls between the two; the hold
names its gate and its cards, and while it stands the card nodes behind that gate still carry out the changes the approval accepted, and
nothing else is filed. It is lifted as any hold is: by the pass once every wait is met, by `nemia release` of an awaited run, by
`nemia hold --off`, and by taking the approval back. A wait that can never be met keeps the hold and waits on a person. A person says that a
thing to do is done with `nemia condition <run> <step> <ask> --status True` (`Unknown` opens it again), at the gate or after, for that try;
the board ticks it at the gate and on the step's page. Nemia never says it, and an agent is refused. Each ask is served on its step
(`stepAsks`) and by `nemia decide`, with its state and the command that meets it, the steps an approval holds for a wait first (`before`: the
first work behind the gate, leaving out a way the closeout already routes past; `heldFirst`), and whether a wait's work can never succeed
without a person (`on.never`). The run serves the counts of the open ones (`asking`), which the runs list, the feed and the board say on the
gate's line (`askingWords`, in `objects`). A step with no gate may declare asks: they are served, and
hold nothing.

**A gate lists the changes behind it.** The gate of a step whose list is signed off lists the items of every card node behind it
(`gateChanges`, `src/gate-changes/gate-changes.ts`, found as the budgets are, by what is downstream of the gate), each starting as a yes. The person's
choices travel in the approval, beside its budgets: `declined: [{ node, name }]` (`nemia approve --decline <node>/<name>`, the board's unchecked
rows), refused `Invalid` where one names no item the gate lists. They belong to that try's approval, so a retry or `--off` starts them fresh, and declining
every item still approves the step. The node carries out only the yeses (`changesChosen`, `contracts/change-choice.contract.ts`) and records each
no as `{ card, act: 'declined' }` in its `sent.cards`, which a run's page says; nothing is done to a declined card.

On a route not taken, a node that was never filed reads **`skipped`**, and so does a node whose parents are all skipped; it is worked
out on every pass from the conditions' answers and carries nothing between passes. `skipped` neither satisfies `after` nor stops a
follower: a join runs once every parent is satisfied or skipped and at least one is satisfied, and a fan-in merges only the parents that
ran. The run succeeds when every node is satisfied, `sent` or skipped and at least one ran. `nemia get runs` and `nemia decide` say
`skipped (triage: docs)`, and plain `skipped` for a node behind a condition that was skipped itself, which took no route.

A person changes the route, or answers an `unsure`, with **`nemia route <run> <condition> <route>`**, or asks the condition again with
`nemia retry <run> <condition>`; a `gate: true` on a condition holds its answered route until `nemia approve`. Both are refused once a
follower of the condition is filed: the route is settled for the run, and the fix is to cancel it and start again.

The tests' team draws one: `test/fixtures/team/triage/` (plan → triage → build-web, build-backend or the handoff to `dev` → notes), whose
graph `docs/model.md` holds between its `diagram:workflow` markers. The graph every client draws (`graphOf`) carries a `route` edge from
a condition to each node that runs on one of its routes, in place of the `after` edge, and each node with its kind.

## A step's checks: `checks:`

One `check:` line holds every fact a step is judged by, and a refusal says only that the line failed. `checks:` names them, each a
task of its own on the `check` harness, after the step signs off:

```yaml
checks:
  - name: lint
    run: npm run lint
  - name: types
    run: npm run typecheck
    after: []
  - name: tests
    run: npm test
    after: [lint, types]
  - name: e2e
    run: npm run e2e
    enabled: false
```

- **Each entry is `{ name, run | condition, after?, enabled?, memoryRequest?, env? }`.** `run:` is a shell line, as a GitHub Actions step's, and `condition: <name>` in its place waits on a condition a program or a person writes; a `name` is lower-case
  words joined by `-`. A check with no `after:` waits on the one above it, so a plain list is a chain; `after: []` waits on nothing, and
  two such run side by side; `after: [a, b]` waits on both. `enabled: false` takes a check out and hands its waits on to the checks
  that waited on it; a workflow writes it as `enabled: "${{ settings.<name> }}"` for a boolean setting its page declares (`settings:` beside `description:` and `needs:`), which the factory's value fills as `true` or `false` when the workflow loads. A step file reads a setting as `${{ settings.<name> }}`, picks text with `case(settings.<name>, 'a', 'b')`, and keeps one passage with whole-line `${{ if settings.<name> }}`, `${{ else }}` and `${{ end }}` lines; a run keeps the values it started with, and a setting read but not declared is refused at load. Load refuses a repeated name, an `after:` naming no check or itself, a cycle, an unknown key, every check turned
  off, and `check:` beside `checks:`.
- **A check asks its own memory**: `memoryRequest: 256Mi` on a `run:` is what it asks of the machine, a container's request, in place of the
  step's `checkMemory:`. Give it to each light check beside a heavy one: a check that waits for memory goes before every newer session. Load
  refuses one the runtime reads no quantity off, and one on a condition.
- **`env:` gives a process variables of its own**, on a step, on a command node and on each `run:` check: `NAME: text`, or a key of one of
  the factory's Secrets, `NAME: { valueFrom: { secretKeyRef: { name: github, key: read } } }`. No other process has them: a check does not
  get its step's, nor a step its check's. The run holds the reference and never the value, a key with no value holds the step, the node or
  the check until it is set, spending no try, and only a workflow of the factory, of the store or of Nemia's own may name a Secret. Load
  refuses a variable Nemia sets (`WF_…`, `NEMIA_…`), one the harness sets or its block gives too, and one the system's loader reads
  (`LD_…`, `DYLD_…`), which would run code before the wall stands. A program takes the same `env:` in its `spec:`, and is not filed while a
  key has no value; one that factories share names no Secret (`programEnvRefused`, `src/template/program-env.ts`).
- **A condition check runs nothing**, as a wait on a CI service at a commit does: the step is judged once its writer writes it.

  ```yaml
  checks:
    - name: receipt
      run: node land.ts receipt
    - name: base-ci
      condition: base-ci
  ```

- **`check: <line>` is one check named `check`**, filed under the task id it always had, so a run started before `checks:` reads as it
  did.
- **What runs is decided on every pass from the tasks alone** (`checksDue`, proved by `contracts/checks-due.contract.ts`): a check is
  filed once every check it waits on passed, none is filed after one refused, and the step is `verified` when all passed. Each check
  runs in the step's workspace with `WF_CHECK` set to its name, and acts as the step's agent, under a token bound to the try.
- **The next try is told every refusal**, each under its check's name with the end of its output, and the names of those that passed.
  A recheck (`nemia retry --recheck`) keeps the tasks of the checks that passed and runs the rest.
- **Each is served by name**: the run's step and each try carry `checks` (name, verdict, exit, start and end) beside `check`, the one
  the step is judged by; `nemia check-output <run> <step> --check <name>` reads one's output; `nemia stats` gives each check's tries,
  median and p90 time, and how often it refused.

## A step waits on a condition: `condition:` and `nemia condition`

A check may name a **condition** in place of a command, and a step then goes on when something outside it says so — a CI run, a
person's review — which the step does not run itself:

```yaml
checks:
  - name: ci
    condition: ci-green
```

- **A condition is a status a token holder writes**: `nemia condition <run> <step> <name> --status True|False|Unknown --message "<words>"`,
  or `PUT /api/namespaces/<ns>/runs/<run>/steps/<step>/conditions/<name>`, for the try the step is on (`--try`, which the page of the
  step says). `True` passes the check, `False` refuses it as a failed check does (and counts against `retries:`), `Unknown`, nothing
  written, or a write for another try leaves the step `checking`: the verdict of an earlier try is never the new try's
  (`conditionStanding`, proved by `contracts/condition-standing.contract.ts`).
- **A `False` can say who unblocks it**: `--unblock recheck|retry|person` (allowed with `False` only), since only its writer knows whose
  its `False` is. `person` files no `retries:` try and spends none, as `FailStep` does: the step waits on you, offered `--recheck`.
  `recheck` runs the check again, and nothing else, while `retries:` has tries left, as a machine's memory kill does. `retry`, or none,
  is a refusal as before. The same word is served on the check (`unblock`, `checkUnblock`, proved by
  `contracts/check-unblock.contract.ts`), where the board offers Recheck, Try again or Fix it by it.
- **A `False` can carry its ways out**: `--remedies '<json>'` (allowed with `False` only), the recommended one first. Each is a short name
  with the commands to run in order, or a `hint` in words, with an http or https `link` where there is more to read:

  ```json
  [
    {
      "name": "Label it and check again",
      "acts": [
        { "command": "label", "args": { "resource": { "value": "runs/<run>" }, "labels": { "choice": ["release=minor", "release=patch"] } } },
        { "command": "retry", "args": { "runId": { "value": "<run>" }, "step": { "value": "<step>" }, "mode": { "value": "recheck" } } }
      ]
    },
    { "name": "Ask who ships", "hint": "The release label is the shipper's to choose." }
  ]
  ```

  An argument is a `value`, a `choice` the person picks from, or `open`, a word they fill. An act that names no command, gives an argument
  it does not take or leaves out one it needs is refused at the write (`actRefusal`, objects, proved by
  `contracts/act-refusal.contract.ts`). A command about the machine (`nemia service restart`) is none a remedy may run: write it as a hint.
- **Every check that did not pass serves what blocks** (`blocker`): a reason, what went wrong, and the ways out, each command as its line and
  its MCP tool's call. The writer's are served where it gave them; where it gave none, and for a check that runs a
  command, Nemia gives its own: check again, or try the step again (`checkRemedies`, proved by `contracts/check-remedies.contract.ts`).
  They are the try's: an earlier try serves its own as a record, `pressable` false, and only the try the step
  is on, while it waits on you, can be acted on.
- **Every other stop on a person is said the same way.** A step refused a call, unsigned, failed, stopped, out of rounds or past its budget
  serves its own `blocker` (`stepBlocker`, `src/step-ways/step-ways.ts`), a join serves one on each stopped part (`join.parts[].blocker`), and a run that waits on one that failed, was cancelled or is
  missing, or is held until one, serves `blockers` on its `waiting` or `holding` (`waitedBlocker`, `src/waited-ways/waited-ways.ts`). The message
  says only why; the ways out are remedies, the one that keeps most of the work first. One is offered only while the run would take its
  command, and an amount, a note or a reason is an `open` argument. A step at its gate, or one that asked a question, is no blocker: it is
  approved or answered. `nemia decide` numbers the remedies of every blocker and runs the one you pick, asking for what is open; the board
  presses them, and an MCP client reads each as its tool's call.
- **A condition can carry a reason**: `--reason <Code>`, a short CamelCase code of the writer's own (`Queued`), allowed with any
  status. Nemia checks its form (`ConditionReason`), and its words only against the ones the program that writes it declares (`states:`,
  below). It is served on the check's `condition.reason` (null where none was written), and each write replaces the whole condition, so a
  write without it clears the one before.
- **A condition can say what it is about**: `--subject <text>`, one line of at most 64 characters (`#12`), and `--link <url>`, the http
  or https address that opens it, never without a subject. Served as `condition.subject` and `condition.link`, null where none was
  written, and cleared by a write without them. Kubernetes' condition has neither field: they follow GitHub's check run, which has a
  `name` and a `details_url`. What a write says is judged by `conditionSaidRefusal`, proved by `contracts/condition-said.contract.ts`.
- **The step's own session never writes it**: the api refuses it `Forbidden` (`OwnStep`), as it refuses a program a condition its
  `writes:` does not name (`unwritten`), and a condition no check of the step waits on,
  or a try the step is not on (`Conflict`), likewise (`conditionWriteRefusal`, proved by `contracts/condition-write.contract.ts`).
  A wait is never cut short: a step that waits is not hung, and says what it waits on in one sentence, `waits on ci (Running, #12): <the message's first sentence>` (`conditionWaitWords`), which `nemia get runs`, the feed and the channel print beside its note and the api serves as the step's `now`. The command that writes the condition by hand is served on it (`condition.byHand`: `reason`, `program`, `message`, `command`) only where nothing else will write it: its program is down, not started or absent, or the wait is past its hour (`conditionByHand`, proved by `contracts/condition-by-hand.contract.ts`). Of several waits, one is said (`waitShownOf`, `objects`). Past `CONDITION_PATIENCE` (an hour) of a condition written Unknown, the step reads `awaiting condition` (reason `AwaitingCondition`, phase `waiting`), a wait on a person, so the feed writes a line that wakes one; the check keeps waiting, and a verdict written later still decides it.
- **A decided condition is filed as a check's task of its own**, which prints the message and exits 0 or 1, so the verdict, the output
  handed to the next try and `retries:` read it as they read any check.
- **A condition is kept as a file of the run's asks** (`condition-<step>~<try>~<name>`), read on every pass and laid on the step's record
  as a person's route is, never in the record itself.

### An add-on: a package that extends a template

A factory is made from one template or from none, and either takes add-ons. An add-on is a folder in the template's own layout whose
`nemia.yaml` is of kind `AddOn`: it carries whole workflows, agents, skills, programs and `carried/` files of its own, and says in its
manifest where the rest goes.

```yaml
apiVersion: nemia.dev/v1alpha1
kind: AddOn
metadata: { name: security-review, description: Reads a change for security before the review. }
spec:
  version: 1.0.0
  needs: { nemia: ">=1.88", template: { name: sdlc, version: ">=16 <17" } }
  hires: { build/security-review: auditor }
  insert:
    - { workflow: [build], node: security-review, before: review }
  extend:
    build/review: { consumes: [risks], instructions: { path: review.md } }
```

- **`insert`** puts the step `steps/<node>.md`, with its `steps/<node>.schema.json` and `steps/<node>.view.json` and
  `steps/<node>.gate-view.json` where its file names them as `output:`, `view:` and `gateView:`, into each workflow named. `after: <step>` takes over that step's followers; `before: <step>` goes in front of that step alone, and waits on what it
  waited on. The step's own file says no `after:`. Two add-ons at one place run in the order the factory lists them.
- **`extend`** adds to a step of the template: closeout fields (`output: { path }`), a section at the end of its instructions, named checks,
  skills, things it consumes and denied tools (`deny`). It changes and removes nothing, and a name the step has already is refused.
- **`needs`** are the versions it works with, comparisons apart by spaces; `settings` are declared beside the template's, under names of
  their own; `hires` fill the steps it brings, and no other.
- **`icon`** (`icon: { path: icon.svg }`) is the picture the Library draws it by: one file at its root, a still SVG or PNG that is what its
  name says, of at most 64 KiB, a PNG of at most 1024 pixels a side (`iconRefusal`, `src/template/icon.ts`, proved by
  `contracts/add-on-icon.contract.ts`). An animation element, a style's animation or an animated PNG is refused, since nothing on the board
  moves by itself. The file stays with the manifest and reaches no factory.

- **`blocks`** lists workflows, agents and skills by name (`blocks: { workflows: [triage], agents: [writer] }`) that are kept once, in the
  `workflows/`, `agents/` and `skills/` beside the `add-ons/` folder the add-on is in, so two add-ons share one without a copy each. The
  add-on is read with them (`blocksAround`, `src/template/door/templates.store.ts`). Its digest and its archive hold them, so a listed block that changes needs a new version of every add-on that lists it. A
  factory has one version of a block: two add-ons that list it with other files do not go in together, and removing one leaves the block
  while the other lists it.

- **`upgrade.renames`** says what its versions renamed, each entry the major it was made in (`version`, an `x.0.0`), the name the add-on had
  (`addOn`) and each program's old name with the one this version has (`programs`; two may become one), and each setting that gave way to another
  (`settings`: `from`, the value that counted `whenValue`, `to`, the setting `valueOf` whose value it takes, and what `says` it changes; `settingFollowed`, proved by
  `contracts/add-on-renames.contract.ts`). `checkAddOn` refuses an entry that
  cannot stand (`src/template/add-on-renames.ts`). An upgrade follows it (`src/factory/upgrade/renamed.ts`): a builtin add-on that is gone
  and that another declares it was stands `Renamed`, offered as a move by its new source; the new one takes the old one's place in the list;
  and the programs renamed since the base's lock file are written under their new names in the bindings and `factory.json` of the base and the
  tree, in memory, before every merge (`sidesRenamed`). A binding a person wrote in the store refuses the upgrade (`bindingsBehind`), and one
  of the tree that names a program no longer there holds it (`MergeBreaks`). A name typed by its old spelling is refused with the new one.

Assembled (`assembledTree`, `src/template/template.store.ts`) the template and its add-ons are one template's tree, checked as any
template's. What has no place there, or is there already, is refused in the add-on's name and nothing is assembled. `nemia template lint
<add-on>` checks an add-on by itself, and `--template <template>` in that template. The check loads every workflow as a start does, each
setting at its default, and so does an upgrade that assembles add-ons, with the factory's own settings: a workflow that would not start is
refused before anything is written. A step an add-on gives closeout fields must have an agent that offers `output` (`overridable:`).

A factory takes its add-ons through the same operation as a new version of its template, `nemia factory upgrade`:

```
nemia factory upgrade <factory> --add-on <name|folder|archive> --dry-run   # what it would change, and the plan's digest
nemia factory upgrade <factory> --add-on <name|folder|archive> --plan <digest>
nemia factory upgrade <factory> --detach <name> --dry-run
```

- **Attached, moved or detached**, the template and the add-ons listed are assembled again and merged with the factory's tree, so your own
  edits stay and what both sides changed is a conflict you choose. `--add-on` with an add-on the factory has moves it to the version read.
  Either flag needs the `--plan` its `--dry-run` prints, since an add-on brings code the factory's steps run; neither needs `--to`.
- **Pinned.** The factory's record lists each add-on with its source, version and digest (`template.addOns`), in the order they are
  assembled, and its tree carries `nemia.lock.yaml`, which names the template and the add-ons it was assembled from. An add-on whose folder
  holds another version, or other files under the same version, moves nothing: the factory keeps what it runs, and its `Applied` condition says
  which add-on and the command that moves it. A factory with no add-on and a template that is no catalog's has no lock file.
- **From a catalog**, `--add-on <name>@<catalog>` takes the add-on a catalog lists (`catalogPackage`,
  `src/factory/applied/from-catalog.verb.ts`), pinned to the commit the catalog read: the record and the lock file name its repository, its
  folder there and the commit (`from`). The store keeps that commit's tree under `sources/` (`fetchedPackage`), fetched again by its name
  where it is gone, so a pass reads the same files with no network, the catalog read again or removed. The catalog's name is only how it
  was typed. A move names the version and the commit, since the commit pins it.
- **A template from a catalog**, `nemia factory add <name> --template <name>@<catalog>`, is pinned as an add-on is: `template.from` holds its
  repository, its folder and the commit the catalog read (`catalogPackage`, `templateRead`), and the lock file's `template` holds them with the
  digest. The api reads the template itself by the same `<name>@<catalog>`, at that commit (`templateObject`, `templateTree`). Its add is always previewed, `--dry-run` printing the install summary, the commit and the catalog's trust label, and
  filed only with the `--plan` it printed (`planAskedOf`, `contracts/template-plan.contract.ts`). So is the add or the upgrade of any
  template, a builtin or a folder's too, that brings a role that sets the factory's Secrets, or a binding of one. A takeover (`nemia factory adopt`), always by its plan, lists
  what its template installs too, and with such a role is refused an agent's session the same way. Where it also runs something new from a
  catalog nobody vouched for, or the upgrade or first add-ons do, or where any of them brings a role that sets the factory's Secrets, only a person files it: `personAskedOf` puts `personOnly` on the plan and
  `upgradeFiler` refuses an agent's session `PersonOnly` at the write, and a user who does not hold `unvouched-code` `Ungranted` (`contracts/person-files.contract.ts`). A factory reads the pinned commit again with
  no network, and fetches it again by its name where the store's copy is gone. `nemia factory upgrade --to <v>`, with no `--template`,
  follows the repository: the held catalog of that repository that lists the template, whatever it is called now, gives the commit it last
  read (`catalogFollowing`; `nemia catalogs update` reads it again); `--template <name>@<catalog>` names the catalog instead. A template at the
  same version with other files is refused as any is, and an upgrade that runs something new from a catalog that is neither `official` nor
  `trusted` is held to its `--plan` even where nothing else would hold it. `nemia template lint` and `nemia factory adopt` take no catalog's template.
- **A block alone**, `--block <kind>/<name>@<catalog>`, is attached as the add-on of that one block (`fetchedBlock`), named
  `<kind>-<name>`, at version `0.0.0`: a block an add-on lists too is kept once, and stays while either has it.
- **Into a shared workflow**, an add-on names `needs.workflow: { name, source }` in place of a template and inserts only there. The
  assembly reads the workflows the add-ons brought beside the template's, and refuses it (`sharedRefusals`, `src/template/assemble.ts`)
  where the workflow is missing or was brought from another repository than `source`, so a detach of the workflow it plugs into is
  refused too; it never adds the workflow.
- **Detached**, a file of the add-on you changed is asked about, as any conflict. A run already started finishes on its own files.
- **A factory made from no template takes one the same way**, by `--add-on` alone (`firstAddOnsAsked`, `src/factory/upgrade/blank.verb.ts`):
  it goes onto `blank`, the empty template Nemia ships, with the add-on in it. Its attached workflows stay where they are, and its hires,
  labels, policies, rules and instruction are laid into the tree it runs from as its own edits, so each later upgrade keeps them. An
  instruction it read from a file of its repository is copied there, and no longer follows that file. Refused, nothing written: an
  add-on that inserts into or extends a template this factory is not made from, and a workflow under a name the factory has attached.
  Taking the last add-on off leaves the factory on `blank`.
- `nemia factory move` refuses a factory with add-ons: detach them, move it, and attach them there. So does the MCP port's
  `factory_export`, before it makes a link.

Nemia's own add-ons are served read only as the kind `AddOn`, cluster-scoped as a `Template` is (`GET /api/addons`, `GET
/api/addons/<name>`, `nemia get addons`; `src/template/object/add-on.verb.ts`): its manifest's spec, each key kept where it reads, and the
workflows, agents, skills and programs it brings, with every problem its check finds. `status.icon` says the type and size of a picture that
is taken, and `GET /api/addons/<name>/icon` (`addOnIcon`) serves its bytes, under headers that run nothing in it.

The place Nemia ships is served read only the same way, as the kind `Place` (`GET /api/places`, `GET /api/places/<name>`, `nemia get places`;
`src/place/object/place.verb.ts`): the name and the description the place declares of itself (`PlaceDeclared`), its origin, and the factories
that use it. A factory uses the git place when it has a volume its steps may write, a repository it works on (`placeUsersOf`, proved by
`contracts/place-users.contract.ts`): the answer is read off the factory's record, never off its runs or the folder on disk. A write of any
factory moves the place's `resourceVersion`.

### A template's programs: `programs/<name>/program.yaml`

A template declares the long-lived programs that write its conditions or listen to its events, a document kind of its own beside workflows, agents and skills:

```yaml
apiVersion: nemia.dev/v1alpha1
kind: Program
metadata:
  name: ci-writer
spec:
  run: node "$WF_CARRIED_FILES/ci-writer.ts"
  shared: true
  writes: [ci-green, preview-ready, preview-gone]
  states:
    ci-green: [Queued, Running, Passed, Failed]
  listens:
    - event: StepSignedOff
      workflow: build
      step: review
      labels: { team: web }
  duties:
    - condition: preview-ready
      phase: setup
    - condition: preview-gone
      phase: teardown
  settings: [region]
```

- **The daemon keeps each program running for its factory** (`programController`, `src/controller/program.verb.ts`; its beat `programsOnce` is in `src/program/program.verb.ts`): one task of the `program` harness (the runtime's command harness under a name of its own, in a pool no session ceiling bounds, so a program never waits behind another or takes a slot a fix or script condition waits for; its memory is still counted), long-lived (`restartPolicy: 'Always'`), run in the factory's tree with `WF_CARRIED_FILES`, `WF_FACTORY`, `NEMIA_SERVER` (the url of the api ticking the store, off the lease, where one does: the controller starts after the api's url is on it, and a daemon with no api files programs without it) and its own session
  token, which writes through the api as any token holder does. Its task asks the memory a program holds at rest, a request of 128Mi
  and no limit of its own (`PROGRAM_RESOURCES`), so admission counts it at that and not at a session's default ask (`WF_MEMORY_REQUEST`),
  is filed at `PROGRAM_PRIORITY`, above every check and step and below a person's turn, so no step waiting for memory keeps out the program it waits on,
  and it runs under the engine's default limit (`WF_MEMORY_LIMIT`), as a session does, or bare on a host with none: what a program
  runs (a factory's install of its dependencies, say) is no size a fixed limit knows; the task's id holds a digest of everything it is filed with (its harness, its ask, its brief, its folder, its command, its environment and the secrets it is named; `programTaskId`), with the conditions it writes, the events it listens to and the factory's generation, so a daemon that files a program another way stops each task filed the old way, and files it again on the beat that finds the old one settled (a factory's claim on a program is held by its old task until that ends, `programsDue`), so no two processes of one program run side by side, and each filing or stop wakes the engine at once (`ENGINE_MOVED`), which keeps the gap about a second on an idle store; a beat after it, or a daemon restarted, files nothing twice. The record of what is filed (`programs.json`: each task with the factories it serves and those it was told to leave) is written whole, so a daemon killed while it writes forgets none. A reader that files nothing (a program's status, a waiting step's writer, an api started with `--no-tick` beside the daemon) finds the task under the id the controller's record holds for that factory and program (`programStandAt`), never one it works out from its own process's environment. A carried file's content is not read into it: a change of the factory's carried files comes with a new generation. The runtime restarts a program whose process ends, with its back-off;
  the controller files what a factory declares and stops what it no longer does (`programsDue`, proved by
  `contracts/programs-kept.contract.ts`), so a factory taken away stops its programs. A program stopped that way and declared again under
  the same id (a downgrade and the upgrade back, a factory removed and restored) is filed again, its stopped task forgotten first, with what
  that task printed; one the runtime settled with no stop asked (its spawn refused) stays `Down` until its declaration changes, and a
  daemon restarted does not bring it back.
- **A program that says `shared: true` runs once for every factory whose program is the same**: its declaration (`program.yaml`) and its
  factory's carried files, by their digests (`sharedTaskId`), and never the factory's generation, so a new setting or a new workflow starts
  nothing again. Its task runs from a copy of those files in a folder of its own, `<store>/programs/<task>/`, named to it as
  `RUNTIME_DIRECTORY` (`src/program/serving.store.ts`) in place of `WF_FACTORY` and `STATE_DIRECTORY`. There the controller writes
  `factories.json`, the factories to serve, each with its state folder, numbered at each change (`generation`); and the program writes
  `serving.json`, those it works for and the last number it read (`observedGeneration`), a factory it left named until its last hook has
  ended. A factory joins and leaves while the program runs, the others undisturbed. One whose files come to differ is served by another task,
  filed or told only once the first says it left (`stillLeaving`), so two processes never write one state folder, and joins again when they
  match. The last factory to leave stops it, and its folder is removed. A factory whose carried files do not read runs its own, with a
  warning in the daemon's log. One whose state folder cannot be made is left out alone, neither recorded nor told, its program `Waiting`
  and the daemon's log saying why, until a beat finds the folder right (`stateReady`). `contracts/programs-kept.contract.ts` proves who serves whom, and `test/program-state-kills.test.ts`
  searches the kills and the orders.
- **A shared program's token is in no factory, and each request acts in the one it names** (`programActsIn`, `src/program/acts.ts`): its
  roles there are that factory's bindings for the program, and what it writes is that factory's program's write. In a factory it does not
  serve it is refused whatever a binding says, and in one it left at once, an open watch of it ended; the record the controller keeps is
  read at each request. A call in no factory needs a store-wide role, under the strictest access of the factories it serves. A failure of
  the process is every factory's: each one's settings page reads the same `Down`. Its log is one: a line opened with `[factory/<name>] `
  shows in that factory's log alone, any other line in each one's (`lineShownIn`).
- **A program is a kind with a status**, served in its factory's namespace (`GET /api/namespaces/<factory>/programs`, `programList`,
  `programObject`): its phase (`Pending`, `Waiting` with why the runtime has not admitted it, `Running`, `Down`), the times the runtime started it again and since when, read off the engine's
  task (`programStatus`), and, where it is `Down`, what to type. The factory's settings page draws a row of it. A step that waits on a
  condition whose program is down, not started or absent is served with the command that writes it by hand (`writerOfIn`, `byHandOffers`); the daemon's log says a settled task too.
- **What a program printed is read by the page** (`nemia programs log <factory> <program>`, the port's `programs_log`, `GET
  /api/namespaces/<factory>/programs/<name>/log`; `programLog`, `src/factory/object/program-log.verb.ts`): the last lines of its latest start, both
  streams as one, 200 unless `limit` says otherwise and 2,000 at most (`PROGRAM_LOG_PAGE`), out of 256 KiB at most, off the engine's `outputPage`. A
  page gives the position of the lines before it and of those to come, spelled with the filing, the start and the byte
  (`programPositionText`, `src/program/log.ts`): one kept across a restart reads on in its own start, and one of an earlier filing is refused. `attempt`
  reads an earlier start. The runtime keeps the last 4 to 10 MiB of a start, and the last five starts: a read of a place whose lines are gone
  answers the first ones kept, or none for a start no longer kept, and says `gone`. Which start and how many lines is `programLogAsked`, proved by `contracts/program-log-asked.contract.ts`. A role grants it as
  `programs/log`, apart from `programs`: what a program prints is whatever its author printed.
- **A program may say which events it listens to**, in `listens:`: each entry one of the lifecycle events (objects'
  `LIFECYCLE_EVENT_NAMES`), narrowed where wanted by a `workflow:`, a `step:` (for an event that names one, `STEP_EVENTS`) and the run's
  `labels:`. A declaration alone: it delivers nothing, grants nothing and holds no run. An entry it could never hear is refused as the
  template is checked and again as it is rendered (`listensRefused`, `listensOf`, `src/template/listens.ts`, its judgement proved by
  `contracts/program-listen.contract.ts`); a workflow or a step the factory has not is refused over the resolved whole, at the lint, as the factory is
  made and at an upgrade (`listensUnheld`). A narrowing a setting renders blank is left out. `writes:` may be left out. Served as
  `spec.listens`, drawn beside what it writes by `nemia get programs` and the factory's settings page.
- **A program may name the settings it reads as it runs**, in `settings:`, each one the template declares or a problem of the check
  (`programRefusals`, `src/template/programs.ts`). The factory's settings list it as a reader of each, beside those whose text is filled
  with one (`readersOf`). It is a declaration alone: a program reads the values through the api, and neither the
  task's digest nor `factory.json` holds the list. A setting that changes still files the factory's own programs again, as every change of
  its spec does (its generation, in `programTaskId`), and never a shared one.
- **A program has a folder of its own**, `<store>/factories/<factory>/state/<program>`, 0700, named to it as `STATE_DIRECTORY`, systemd's
  name, or, for a shared program, beside each factory in `factories.json` (`src/program/state.store.ts`): made before its task is filed, kept across its restarts, a daemon's and an upgrade, carried to the
  new name where a version declares the program renamed (the renames are written down before the tree changes, so an upgrade cut short is
  ended before the renamed program is filed: `programStateFollowing`), and removed only with the factory's folder. A move leaves it on the source. At
  a declared rename alone, the process under the old name may run a few seconds beside the one under the new.
- **A program may declare the states it writes**, in `states:`: for a condition of its `writes:`, the reasons it gives it, each a
  CamelCase code. Every write the program makes of that condition must then give one of them, its answer to a duty of that name included:
  a write with none, or with another, is refused `Invalid` on `payload.reason`, naming the declared ones, and writes nothing. A
  condition left out of `states:` takes any reason or none, and so does every write of a person or an agent. A `states:` that names a
  condition `writes:` does not, a word of another form or an empty list is refused as the template is checked (`statesRefused`,
  `src/template/states.ts`). Served as `spec.states`.
- **A program may take a duty in a run's setup or teardown**, declared in `duties:`: the condition that answers it, one of its `writes:`, which
  is the duty's name; its `phase:`, `setup` or `teardown`; and, for a setup alone, `optional: true`, which holds nothing. One condition answers
  one duty of a factory, and no duty is named `worktree` or `dependencies`, Nemia's own. A duty that says otherwise is refused as the factory is
  written: by `programRefusals` over the template with its add-ons (`dutiesRefused`, `src/template/duties.ts`), and by the render for a name a
  setting writes. *A program's duty*, below, says how one is asked and answered.

### A template's access: `roles/`, `rolebindings/` and `clusterrolebindings/`

A template ships the access its own steps, command nodes and programs need as one document per folder, Kubernetes' plurals:
`roles/<name>/role.yaml` (a Role), `rolebindings/<name>/rolebinding.yaml` (a RoleBinding) and
`clusterrolebindings/<name>/clusterrolebinding.yaml` (a ClusterRoleBinding). It ships no ClusterRole: a binding may name Nemia's built-in
`view`, `edit` or `admin`, or a Role of its own. A document's `spec` is the one the api serves, so `nemia template lint` and
`nemia factory add --template` refuse a rule that names a resource or verb the api does not serve, a subject that names a namespace
(a template's subjects are its factory's), and a RoleBinding that names a Role the template does not ship.

The render copies these files to the same paths in the factory's tree, so an upgrade merges them as it merges a workflow. The factory
controller then keeps the Role door's records equal to the tree on each pass: it writes each object the tree ships as origin `template`
(a ClusterRoleBinding as `<factory>-<name>`, each subject pinned to the factory), writes nothing where the store already holds it, and
removes a record the tree ships no more. A record a person wrote under a shipped name stands, and the factory's `AccessApplied`
condition says so (`AccessTaken`); an object that would let someone answer a gate that names a role is left unwritten
(`AccessHandsAGate`), a holder's to write; a file of the tree that does not read, or that the Role door refuses (a folder named with a leading dot, say), leaves the pass's
records as they are (`AccessUnread`, naming the file). A factory removed, or filed again with no template, loses the records its template
wrote on the next pass. A person's write or approved proposal over a template's record is refused: write a record of the
factory's own under another name instead.

## A command node: `run:`

A node with `run:` and no session runs its shell line as a workload of its own on the `command` harness, told its parent's closeout (`WF_CLOSEOUT`), its parent's files folder (`WF_PARENT_ARTIFACTS`) and the file it may answer in (`WF_ANSWER`). Every node that runs signs off with a
closeout: a session's own, a condition's answer, a command's exit. Exit 0 signs it off `done`, its output the JSON object it left in `WF_ANSWER`
(decoded by `output:`); any other exit fails it, and an answer that is not one JSON object leaves it unsigned. The runtime keeps the
first 4096 bytes of an answer (`TERMINATION_MESSAGE_BYTES`) and says nothing of a cut, so an answer stays well under them, never a
list that grows with the work: one that fills them is cut, and `nemia get runs` notes it beside `unsigned` with the cap and the bytes
kept (`answerCut`). Its closeout's summary, the one line its step's row shows, is the `summary` string its answer gives; without one, it is `exit <code>: <last line it printed>` (stdout on exit 0, stderr on a failure, the other stream where that is silent), and a failed one's line, which never takes the answer's, is the step's note. A node whose `output:` schema is closed (`additionalProperties: false`) declares `summary` in it, or the schema refuses the answer and the node is unsigned. A try runs the whole line again, so a line that commits or pushes finds the work an earlier try did, and answers from it. It takes `retries:`
(each try runs the line afresh), a failure policy by exit code, `nemia retry` and `gate:` as a step does, and nothing a session or a
check needs (`check:`, `checks:`, `workspace:`, `resume:`, a route, an instruction). It acts as the agent it names, under a token
bound to its try, and load refuses one that names none.

It runs in the workspace of the nearest step before it that stood in one of the run's (`commandHome`, proved by
`contracts/command-home.contract.ts`), the first its `after:` names where several did, and the first by name
of those a condition waits on. Where none did, it is cut one as a first session step is (`commandPlaceFor`): a folder with the run's inputs, or a worktree off the run's base with its dependencies. It never runs in a person's
clone. Its record keeps that workspace and its branch, so the step after it continues there, a retry runs there again, and it is handed off
as a session step is: in a repository run what it leaves uncommitted is committed on the branch under its name, and a command that writes
nothing moves no branch. So is a file something else left there: a command before a landing commits it, and the landing then waits for `ci` on
the new head.

## A wait node: `waitsFor:`

A node with `waitsFor: [ready, approved]` runs no session and no command: it passes once every condition it names is written True for
the try it is on, by a program of the factory or by a person (`nemia condition`). It follows Kubernetes' `readinessGates`, a list of
condition names in the spec that an outside controller writes, and the pod is ready only when all are True; where Kubernetes reads a
condition nobody wrote as False, this reads it as undecided, so the node waits and says who writes it. A GitHub Actions environment's
protection rules gate a job in the same way. The loader lays each name as a condition check that waits on none, so everything that
reads a step's checks reads these: its row says `checking`, names each undecided condition and the program that writes it (or that none
does), and the same words reach `nemia get runs`, the board and the MCP port.

The node files no task. When its parents have passed, the pass lays its record with its checks and no task (`taskId` is null), in
the workspace a command there would run in (`commandHome`), or in none where no step before it stood in one, and stands on its checks alone, each printed in the node's files folder: `pending`, `checking`, `verified`, or `failed (check)` where a condition is
written False. A False refuses it as any failed check does and the run waits on a person: `retries:` is refused at load, and
`nemia retry --recheck` is a new try, whose conditions are written afresh, since a condition belongs to the try it was written for.
It takes `kind:`, `after:`, `place:` and `waitsFor:`; load refuses any other key, `gate:` and `check:` among them, an instruction, an
empty or repeated list, and the node inside a loop's span. A factory hires no agent into it.

A condition written again after its check's verdict was recorded is judged again by the tick (`conditionRejudged`, proved by
`contracts/condition-rejudged.contract.ts`): a step refused by a False that now reads Unknown or True gets its next try, cause
`condition`, with no `retries:` spent and nothing asked of a person. A row still checking says a False as soon as it is written. The
check of a condition only prints that verdict, so it asks no memory (`requests.memory: '0'`) and never waits for room.

## Files a person gives the run: `wf start --input`

A brief is text, and a step can read a screenshot or a spec from disk, but nothing told it where one was. For one run the
reference screenshots were copied by hand and their paths sent to the running session (plan §4b, *inputs for a step*).

```bash
wf start ./ui.md --repo ~/code/myapp --input ./mock.png --input ./notes/api.md
```

- **Each file is copied into `runs/<id>/inputs/`**: the run's own directory, beside its artifacts, never the workspace, so no
  file rides a branch. The names are frozen on the record as `inputs`, in the order given.
- **Every step's brief names them, under a heading of their own after *What was asked for***, as part of what was asked, each
  with what it is, read off its name (a picture, a text file, a file); no step is obliged to open one:

  ```text
  ## Files given with it

  The person gave these files with what was asked for (`nemia start --input`). They are part of what was asked, there for you to build your understanding of the task: `mock.png`, a picture; `api.md`, a text file. They are in `/home/you/.agent-workflows/runs/give-the-factory-a-leg-x1y2/inputs`.
  ```

  A brief that continues a session is not told again, as it is not told the request again: a step that `resume:`s
  another, a continue, a round that continues its target. A run given none composes exactly as before.

  The directory is outside the workspace, so the run files it read-only on each step of a repository run on a harness fenced
  by a permission mode, its first filing, a try and a round (`inputsMounts`, in `filedFolders`), and the line names it so:
  ``… You may read them and must not write them, in `<dir>`. The folder is mounted read-only; read them with Read, Grep and
  Glob.`` Codex reads the disk in its sandbox and is filed none; a remote agent is
  filed no local field, and its brief says the files are not sent to it. A run given none mounts nothing. A store whose path no
  permission rule can name refuses `wf start --input` of such a step, in the store's words, before anything is written.

  On a folder run the directory is outside the step's fence, so the run copies the files into each folder it makes and
  the line names the copy: ``… They are copied into `given/inputs` in this folder.``

  A repository run copies them into each worktree too, at the same `given/inputs`, through its place's `make`
  (asked with `given`, written anew at every cut, kept out of git by a `.gitignore` of `*` at its top), and the line names
  the copy after the folder: ``… The run copied the same files into `given/inputs` in your workspace, which git ignores
  …``. A step then puts a file in place whole with a copy inside its workspace (`cp given/inputs/DESIGN.md packages/ui/`),
  which no harness refuses as it refuses one that reads from outside it; its fence is unchanged (`inputsGiven`,
  `contracts/inputs-given.contract.ts`).
- **`wf decide` names them under the run's line**: `inputs  mock.png, api.md  —  in <dir>`.
- **Refused before anything is written**, by name and with the fix: a file that is not there, a directory, anything else
  that is not a regular file, two inputs of one name, one file given twice, and `--input` with no file.
- **`wf start <folder>` refuses `--input`.** A card has no input files of its own; start that card by hand with its files.

### Inbox cards handed to a run: `wf start --card`

```bash
wf start ./untangle.md --repo ~/code/myapp --card one-surface-lbpq --card rows-qeyh
```

A brief that names cards on the same ground hands them by name, as `--from` hands runs. Each card is copied as it reads at start
into `runs/<id>/inputs/cards/<name>.md`, so a card edited, started or removed afterwards reads in the run as it was; the names are
frozen on the record as `cards`, in the order given, and the api's start body takes the same list as `cards`. The inputs folder is
then mounted and named exactly as for `--input`, and every step's brief names the cards beside the files, under `cards/`; a folder
run's copy carries them in `given/inputs/cards/`. Refused before anything is written, by kind: a name with no card in the inbox
(`NotFound`, naming `nemia inbox add`), and a name given twice, a name that is no card's, or an `--input` named `cards` beside a card
(`Invalid`), judged by `cardsRefusal` (`contracts/handed-runs.contract.ts`). `wf start <folder>` refuses `--card`.

## A step's files: `runs/<id>/artifacts/<step>/`

Some of what a step makes is for the steps after it and the person who decides, and does not belong on
the branch: a screenshot, a log, a report. Written into the worktree, it is committed by the hand-off and
rides the branch into what lands; gitignored, it never reaches the next step's worktree at all. So the run
makes a directory per step, beside the run's record under `WF_ROOT` and outside every workspace, before
it files the step.

- **The step is told both ways**, on its brief, beside the closeout contract (`artifactsContract`): put a
  file in `<dir>` and name it by absolute path, or leave it in the workspace and name it by its path from
  the workspace root. Mechanism, like the closeout: no workflow author has to remember to say it.
- **A file named from the workspace root is collected.** On the pass that hands the step off, before its
  check is filed, the tick copies each such file into `<dir>` at the same path (`collectArtifacts`), and
  the run reads it from there. So a step that cannot write outside its worktree — Codex in
  `workspace-write`, which the engine gives no other directory — hands its files over too, and so does a
  file git ignores, which never reaches the branch. Every pass until the check is filed copies only what
  changed, so a pass that dies halfway loses nothing, and nothing is written through a link a step made in
  its directory.
- **The step's check is given it** as `WF_ARTIFACTS`.
- **A declared artifact is looked for where its path says** (`artifactPlace`). A path from the workspace
  root is read from `<dir>`, where it was collected, or else from the workspace (`filesLacked`). An absolute
  path is looked for in the step's own directory, on disk, with links followed. Any other absolute path —
  another step's directory, a `..` that climbs out, a link inside that leads out, `/etc/passwd` — is reported
  and never opened, stat-ed or resolved: a closeout is an agent's text. So is a path from the workspace root
  that climbs out of it, as written or through a link. A path from the workspace root, or one inside `<dir>`,
  that passes through a folder a harness reads as its own configuration (the runtime names them:
  `configFolderIn`, from `agent-runtime/vocabulary`) is refused and never collected: every later step mounts
  `<dir>`, and its harness would take such a file as its own, a skill among them.
- **A closeout that names a file the run does not have is refused** (*It makes a lost artifact visible*, above): the tick's note names each
  such file, and the step's next brief each with why (`lacksTold`). `nemia decide` does not say which are missing.
- **`nemia decide` lists the files a step that waits on you named**, and `nemia step` those of each try: each path with its sentence and
  its before under it (*Why a file is handed on, and its before*).
- **A file named by its path from the workspace is served as one in the directory is**, at `…/steps/:step/files/:file`, its path from the
  directory encoded whole, once the run holds its copy; never collected, it is read as its path alone.

**Every run's files are one list.** `nemia get products` prints them a page at a time, the newest folder first, with what all of them come to by
state; `--field-selector` narrows them to one run, step or state (`spec.run=<run>,spec.step=<step>,status.state=kept`), `-n` to one factory. It
reads the rows alone and opens no file, and nobody watches it: it is asked again. `nemia download <product>` writes one out.
`nemia delete products/<product>` removes one's bytes for good, for whoever may delete its run, and only once the run is over and closed; its row stays,
`removed`, for as long as the run, and goes at once where the run is gone already. The removal is marked on the row before the bytes go (`products.removing`), so the sweep finishes one cut short, and the
file is taken only where it is still the one asked of (`productRemovalAsked` and `productRemovalDue`, `src/store-files/product-removal.ts`, proved by
`contracts/product-removal.contract.ts`).

**A file outlives its run where a delete keeps it.** `nemia delete runs/<run> --products keep` leaves each file kept where it is, with its row,
and marks its folder's run gone (`product_folders.run_gone`): `nemia get products --field-selector status.owner=removed` lists them, and
`nemia delete products/<product>` takes one's bytes, its row and the folders it leaves empty. No run may take a name such files are kept under.
Where the factory went too, its files move to the default factory's list in the transaction that drops the factory's row
(`productsRehomed`), each saying the factory it came from (`spec.factory=<factory>` selects them), so a new factory of the name neither lists
nor has rights over them.

**Each file a step leaves there has a row.** Such a file is a *product*: any regular file at any depth of the folder, named in the closeout or
not, but what the run writes there itself (`closeout.json`, and `given/` and `checks/` at its top) and links. The daemon lists a folder
(`productSweep`, `src/store-files/products.verb.ts`) once its step has signed off, again as its session and each of its checks ends, and after
`nemia prune --artifacts`; the folder of a node that files no task, each time the run is over; a run from before the rows is listed the same way, a few runs a pass. A folder with no `listed_at` was not
listed yet, which is not the same as an empty one. The rows are `products`, under a row of `product_folders` for each folder, and what
they come to is counted over them at each read of the run; a listing that changed something is announced once, under its run. Each row has a state: `kept`, `removed`
where Nemia removed the file, `lost` where the closeout of the try that signed off names a file that is not there: its names are read from the task's journal, since the
run leaves a file it did not find out of the `closeout.json` it writes. A file its step itself deleted later loses its row.
`src/store-files/products.store.ts`, which alone writes the state, asks `productMove` (`src/store-files/products.ts`, proved by
`contracts/product-state.contract.ts`):

<!-- diagram:product:begin — generated, from the repository's root: node -e "import('./packages/agent-orchestrator/src/store-files/products.ts').then((m) => console.log(m.productDiagram()))" -->
```mermaid
stateDiagram-v2
  [*] --> none
  none --> kept: its file is there
  none --> lost: its closeout names it and it is not there
  none --> removed: Nemia removed the files
  kept --> lost: its closeout names it and it is not there
  kept --> none: its step or a check took it away
  kept --> removed: Nemia removed the files
  removed --> kept: its file is there
  lost --> kept: its file is there
  lost --> none: its step or a check took it away
```
<!-- diagram:product:end -->

**A read of a run answers its steps' files from those rows** (`src/store-files/read.verb.ts`), so a finished run's page looks at no file on
the disk. A run says of each step how many files it left, their size and how many are gone; a step's read asked `include=files` lists them,
named by a closeout or not, a page at a time (`filesFrom`, `filesLimit`). Sizes sum the kept files alone. Where a folder is read from is
`filesRead`'s to say, and what opening a file answers `fileOpened`'s (`products.ts`, proved by `contracts/products-read.contract.ts`):

- a step at work is read on the disk: its run counts the top of its folder alone and says whether there are folders under it, and the
  whole folder is walked only when a person opens its files;
- a run not listed yet is listed by the first read of it, and one whose listing fails is read on the disk;
- a file that is gone keeps its name, size and state, and opening it answers 410 with the state (`details.state`); one whose row still
  says kept is written `lost` as it is opened, unless the run's files were removed.

**Each folder a run leaves behind has a row, and no file in it any.** A run leaves folders as it works, none of them handed over: the folder a
step works in, its worktrees and what was installed in them, its cache, its sessions' transcripts, and its checks' logs and
closeouts. Each is a *byproduct* with one row of `run_folders`, made by the same look that lists the files (`folders.store.ts`), and so is the
folder of what a person handed the run, an upload. A name that is a link has none, so a factory's volume never has. The disk sweep, which
reads each name of the store once, writes the size of each folder of a run at rest on its row, and again only once the run changed. A
run and a factory say what they hold, summed off the rows (`status.storage`; a factory's where `include=storage` asks): products,
byproducts and uploads apart, with how many folders have no size yet. The runtime's own files are in none of the sums.

**The files and the rows are made to agree by the disk sweep** (`straysSettled`, `src/store-files/strays.verb.ts`), off the names its walk
read and none of its own. For a run at rest whose files were listed, a row whose bytes are gone reads `lost`, and `kept` again once they are
back. Bytes no row names are a *stray*, kept as a row of `strays` and said on the feed once (`StrayFilesFound`). What is done with one is
`strayFate`'s, proved by `contracts/stray.contract.ts`, whose first law is that nothing a row names is removed:

- a file in a step's files folder, a check's closeout, the worktrees of no run, the bytes or the part a cut-off upload left with no row, and a
  transcript in a factory's harness folder that no task names are removed 7 days after the feed said them (`STRAY_KEPT`), counted from the finding's row and never from the file's own time, and
  the feed says what went and its size (`StrayFilesRemoved`);
- where a sweep's strays hold a whole run's folder, or come to more than a hundredth of the store (`STRAY_SHARE`, with 1 MiB the least), the
  rows are likelier wrong than the files, as after the database is put back from an older copy: nothing goes by the clock, the line waits on
  a person, and `nemia prune --strays` removes them on that person's word. It lists every stray, each the clock takes with its date, and
  removes those it listed that wait, never one that came after;
- what holds a git checkout, at any depth, or is in one, is never removed, by either: it is looked for again just before a removal;
- a run's folder no row names is judged by the second sweep that meets it, since a start writes the folder before the row, and the first
  judges no stray at all;
- bytes of an upload with no row are let be for a day after they were last written, since they come before their row, so an upload being
  sent is never judged however long it takes; one with a row is never a stray, named or not: `Uploads` lets go of it by its own day;
- a run in play or not listed yet, a link, and everything else in the store (a factory's own files, `frozen/`, `clones/`, `caches/`,
  the runtime's) is never judged. Where `runs/` lists none of the runs the rows hold, as with a disk not mounted, the sweep
  judges nothing and logs so.

What the clock of a finished run's folders takes (`folderGoes`) is that clock's alone: a work folder is in a folder its run names, and a
transcript its run's row says is there, announced or not, or whose run let its transcripts go (`letGo`), is no stray, so none is found,
removed or read as lost for having gone.

Transcripts are the runtime's to find and to remove (`strayRecords`), asked at most once an hour for the harness folders of this store's
factories, a deleted one's among them, and never for a person's own. A finding its answer leaves out is asked for by its session, and is said
gone only where its folder was read and no task names it.

**A folder step is warned of what it leaves behind.** A file it means to keep is left in its work folder and named in its closeout, and the run
copies it to its files folder. As the step signs off, the files in its work folder that the run did not give it (`given/`) and that no files
folder holds as they are now are counted (`isLeftBehind`), and the step says how many there are and their size (`workLeft`), on the board, in
`nemia get runs <run>` and to an agent. The step has succeeded all the same.

A file reaches a later step by its path, declared: an `implement` that declares `screenshots`, the absolute paths
of its PNGs, hands them to a `review` that reads them with `consumes: implement`.

### A change a person will see: pictures, declared and read

A workflow for a change to a web app can hand its reviewer pictures of the change, as artifacts:

```
implement ⇄ review → ship   (review: the diff, and implement's screenshots and the pages beside it)
```

```md
---
check: npm test && npm run typecheck && npm run build && if [ -n "${WF_BASE_REF:-}" ]; then echo "no e2e in a round"; else npm run e2e; fi
produces: implement
output: implement.schema.json   # screenshots, pages
---
```

- **The e2e runs once, on the merged tree.** `WF_BASE_REF` is set in every check the run executes on a step, so
  a round's check builds and runs no e2e, and a gated ship, where it is not set, runs the line whole on the merged
  tree. In this repository `npm run e2e` (`apps/web/test/e2e/`) builds the web app, serves it to workers in parallel,
  each against a seeded store of its own, visits every page in headless Chromium in the dark theme, and asserts what
  each page must have; with `--photos`, in a light and a dark theme, screenshots each into `WF_ARTIFACTS`. In this
  repository the build workflow's round check runs no page itself: it pushes the round's commit and waits on
  GitHub's `ci`, whose `e2e` job visits them all on that commit.
- **`implement` declares `screenshots` and `pages`**, and `review` reads the diff, is handed those and nothing else
  of implement, and looks at the screenshots and the pages side by side. Its schema can say where a finding is as
  `where: { file, line }` for the code or `{ page, theme }` for what a person sees, strict, so a finding that names
  neither does not fit the closeout the step is filed with.

**Looking is a skill, not a step.** `.claude/skills/look/SKILL.md`, in this repository, says how any step
looks at the web app. It reads the e2e's PNGs. It serves the app on ports of its own and photographs every
page with the browser's `browser_*` tools (the factory's `playwright` server), and never with `browser_run_code_unsafe`, which
no allow reaches in `dontAsk` and an agent in another mode may deny in its `disallowedTools:`. And it judges
the layout, both themes, and what a person notices first. It writes nothing into the workspace.

A `review` with `tools: Read, Grep, Glob, Bash` in `permissionMode: dontAsk` cannot edit, by machinery rather than by
its brief: it has no Edit or Write, and a Bash command `.claude/settings.json` does not allow is denied without a
prompt. The same settings allow no `browser_*` tool, so at this repository's settings such a review looks through the
screenshots and opens no page (measured; `docs/features.md`, *Shipped: looking is a skill*).

## Deciding what lands

A run used to end by going quiet. The last step settled `succeeded`, `wf get runs` named a branch, and
that was it — which is fine until you have six runs and no idea which of them is waiting on you.
`wf decide <runId>` is the other end of the run: what it produced, and the choice it leaves you.

**The role is a person's, and that is the design, not a shortcut.** An agent grading the exchange
would be a third opinion with no more standing than the first two, and the one thing it could not
do is the thing the moment is for — commit the repository to an answer.

It needed no new concept. A step already talks to whoever reads next by writing a file — *intent
and artifacts travel, process does not* — and a person is just the next reader, so **the artifacts
are the files the run added**, which git names exactly (`--diff-filter=A`). No frontmatter key to
declare them, and a workflow that writes different files needs no change here. Markdown added at
the root is printed in full, because that is a step writing to a human; source it added is in the
diff, where source belongs. All of it is read out of git rather than off disk, since the worktree
is gone by the time anyone decides and the branch is exactly as it was left.

**Whether a run merged is asked, not stored.** Git already knows — is the result branch an
ancestor of the base branch — so a `decidedAt` field would be a second copy, wrong the moment
somebody merges by hand. A run still holds no status of its own; cancellation stays the single
exception, and only because nothing else can know it. A fan-out is merged when *every* terminal
branch has merged, not when one has.

Git's yes needs one more question. A result branch is cut at the run's base, so a branch nobody
committed to is on the base branch from the start. Such a branch lands only a run whose steps all
succeeded, with nothing to merge. A run whose step failed, signed off blocked or ended unsigned with
nothing committed is decided, not merged. Work past the base that is on the base branch lands whatever
the steps said, since a person merged it (the place's `standing` says which: `true`, or `'unchanged'`).

A failed run is decided too. The first run this was pointed at had been sitting for hours marked
`failed`, and its branch held a real fix plus a design question addressed to a person — none of
which anything in this tool had ever shown anyone.

`wf decide` is read-only. It reports facts and changes nothing. Whether a loop's work still merges onto its base, it asks the run's
place (`trial`, for the merges it offers); where each result branch stands, and whether the run merged, it asks the place's
`standing` once, live (`standingNow`), never the tick's last snapshot. It ends with where each result branch stands
against the base branch, as git says it now — `is on main`, `is ahead of main by 3 commits`, `is gone` — and
then with what is left to decide: a last step waiting at its gate, with the `wf approve` that answers it, or, where it has none, the exact `git merge --no-ff` and `git branch -D` a person types.

A run always works in worktrees of its own. One stored while a run could still work on the base branch itself
(`isolate` false on its record) is read as it was: there git's answer to "has it merged" is always yes. `wf decide` never asks it for such a run: it says the run worked directly on its
branch, classifies its steps like any other, and prints the diff against the base instead of a merge.

### What the screen puts in front of you

A summary is the agent's word and a green check is the suite's, and neither says what the branch did
to get there. So on a run waiting on you, between the run's verdicts and the steps' closeouts, the
screen shows what the branch touched, read from the run's place — its `report` verb, run live each time the screen is read, its answer
kept nowhere:

```
  touched  wf/add-sub-3j75
    (root)      2 files  +2 −0 · 1 binary
    packages/x  2 files  +2 −1

  implement
    check  npm test  →  exit 0 ✓
    used  29 responses · 93 tool calls · 6.35M in · 112k out · api 8m06s · tools 2s
    cost  $3.01 · read 21.4M · wrote 412k · peak 167k · budget $5
    timeline  try 1        filed 08:00:00Z  spawned 08:00:12Z  ended 08:19:54Z  queued 12s  ran 19m42s  used 29 responses · …  cost $3.01
              try 1 check  filed 08:19:56Z  spawned 08:19:57Z  ended 08:20:55Z  queued 1s  ran 58s

  cost  run $3.01
  timeline  run  queued 13s  ran 20m40s  wall 20m55s
```

- **touched** is the files the place's `report` says the branch changed against its base — git's numstat, renames found; it is
  measured from the latest commit it shares with its base, so what a later base merged into it brought is not counted, and once merged
  from the commit it shared with its base when the merge brought it in — counted
  in our words (`3 files: +14 −1`, and `, 1 binary` where there is one), grouped by workspace package (the base's
  own `workspaces`, which no step could edit, read as npm reads them: `./packages/*` is `packages/*`) or
  else by top-level directory. A `workspaces` glob with `**` is not refused, since the repository's file is
  not ours: a file still counts once, in the outermost package on its way. A move counts in both
  places it touched, a binary file as a file with no lines. Before a
  terminal step has a branch — the first step's check refused it — the screen reads every branch a
  step worked on.
- **in full** is the whole diff of each changed file the globs of `wf decide <run> --sensitive <globs>` name, for one screen. Without the
  flag nothing is printed in full.
- **not known**: where the place refused the report or was not heard — git not there, a repository gone, a branch it has not — each
  line says `what this run changed is not known: <what the place said>`, never that the branch changed nothing.
- **used** and **cost** are the engine's `usage` for the step's current try itself, summed over its own attempts: of a session a person
  answered, the attempts of that answer's turn, and after a recheck, which runs none, those of the try it checked again.
  A count nobody measured says `not measured`, never `0`, and so does a cost. Beside the counts, the time the
  harness counted waiting on the model and running tools, once either was measured (`api 8m06s · tools 2s`).
  The cost is the harness's own figure, to the cent (three figures under one); for a step more than one of
  whose tries ran, in a session of its own or answering an earlier one, also what they cost together (`$1.19 this try · $4.20 over 3
  tries`), which is what the cap is held to; then the cap in force
  (`· budget $5`). Between the two, what the try's sessions read, by price, where the harness counted it
  (the engine's *What a session read, by price*): tokens read from the cache (`read 21.4M`, the cheapest input)
  and written to it (`wrote 412k`, twenty times dearer a token), and the largest context any one response read (`peak 167k`),
  marked where it reached the step's `context:` cap (`, at its 200k cap`) or passed 200k with no cap
  (`, past 200k with no cap`). A session that compacted reached its cap, though Claude Code compacts well short of it —
  173,584 tokens under a 200k one — and the line says how often (`peak 174k, compacted twice at its 200k cap`). A resumed
  attempt whose first response wrote more than half the context it read to the cache rebuilt the cache it should have
  read, and the line says so (`a resumed session wrote its context to the cache again instead of reading it`): its first
  response, since a continuation's writes over all its responses grow with its work.
  An attempt that measured none of it says nothing, and nothing here is priced: the cost is still the harness's.
  After the steps, the run's (`cost  run $12.40`): every step's tries together, saying how many
  ended attempts had no cost on them.
- **timeline** is where the step's time went (`timeline` in `src/timeline/timeline.ts`, pure): a row for each try's
  session and each try's check, in UTC — filed, spawned, ended; *queued*, filed → spawned, which is the wait
  for a slot behind other runs; *ran*, spawned → ended; beside each try, how long it ran itself (`ran`) and what it used and cost itself, where that was measured, so the tries of one session add up to the session's. The spawn and the end are the engine's attempts; the
  filing is the one the task's view carries (`State.filedAt`), and a queue no view can
  time says `not known`, never `0s`. A try still running says `no end yet`. A try with no session of its own says so in a sentence (`said`) and names the try whose session it is in (`sessionOf`): one that
  answered an earlier try's session says how long the step waited for the answer, where it asked one, and one a
  recheck reached, which ran and used nothing, says whose session it checked again. After the steps, a total for each round of a loop that went round — the
  steps that round files again, and none before or after the loop; named by its looping step when two loops
  went round — then the run's, every step's: queued and ran summed — so steps side by side add up to more than the wall — and the wall,
  first filed → last ended, `still going` while anything is in flight.

## The end of a run is its branch

A run ends with the branch of its work, and **Nothing in the packages knows what shipping means.** Nemia merges nothing, checks no merge
and holds no checkout. What a person does with a run's product varies — a merge, a pull request, a release, an acceptance with nothing
merged — so a workflow that wants one makes it a step of its own, in a worktree like every other step, and a team's template says how.

- **Every step works in a worktree of its own.** `workspace: base`, which ran a step in the repository's own checkout, is refused when the
  folder loads, in words that say to write a step that works in a worktree. `workspace: folder` is `place: folder`, below. A frozen run
  that holds the old key still reads: the record decodes with the key dropped.
- **`wf decide <run>` says where the branch stands**: ahead of the base branch, merged, gone or unread, and the commands that merge it.
  Where the trial merge collides it says so, and `wf refresh <run> <step> --base` files the step again to merge the base in
  (*A loop's rounds*, `docs/architecture.md`). With `--message "<what to fix>"` the work goes back even where it merges cleanly: the
  loop's target brings the base in and fixes what the words say, and the reviewer reads only the commits since. The merge is askable after the steps past the loop were filed, by any caller its role
  allows: they run again after it, and only a step past the loop that is at work holds it off until it ends.
- **A run's result is the work its last steps made** (`resultBranchesOf`): the terminal steps' branches, never `main`, which would answer yes
  to everything. A terminal step that runs no session and has no branch (a wait a program lands, a card, a workflow node) gives those of the
  nearest steps before it. A command stands on one parent's branch, so where it waited on several lines of work the result names the
  branches of the others too, until a later session merges them, itself or through a branch that holds them. *Has it merged*, *what did it
  touch* and *what is there to decide* are asked of them.
- **`→ to decide`**, the fifth reason a run waits on a person, beside blocked, unsigned, over budget and at a gate. A run is one to decide
  when a gate on a last step has nobody's approval, or when every step finished and a result branch is ahead of the base branch and not
  gone. Level-triggered: the branches are read off git on the pass that asks and nothing is stored, so a run whose branch a person merged
  by hand stops being one to decide without anybody telling the run. Every reader of a run — `wf decide`, the api's decision, the run
  object, `wf get runs` and the board — reads where its branches stand off the tick's last pass (`standing_places`), one judgement for all: a hand
  merge shows on each after the next pass, and before any pass a branch reads unread.
- **A run is merged when every result branch is on the base branch** (`mergedRun`): `wf stats` counts it so, off the same rows, and a run
  whose branches were not read, or hold no work past the base, is counted as none of them.
- **A run stored as working on the base branch itself** (`isolate` false, which no start writes any more) has no result branch to decide.

```text
$ wf get runs add-sub-8imz
add-sub-8imz  add sub
   implement      verified ✓            wf/add-sub-8imz/run
   review         unverified · done     wf/add-sub-8imz/run
   → result: wf/add-sub-8imz/run  —  wf decide add-sub-8imz
```

**`--after` reads no git.** A child run starts when its parent has succeeded, as `wf get runs` says its status, or when a person
releases the parent's waiters (`wf release`, below). A merge by hand releases nothing: git is not read.

## A run with no repository: `place: folder`

A team whose work is not code needs no git repository, and a run of it runs no git. `place:` names where a step works:
`git`, on branches of a repository, or `folder`, in folders the run makes; a team that writes a note is the example:

```md
---
place: folder
agent: note-writer
---
```

- **Every step says its place.** None is the default: a step file without `place:` is refused when it is loaded, in words
  that name both (`placeRequired`), and the board's New workflow asks a person to choose, none chosen for them. `workspace:
  folder`, the former spelling, is still read as `place: folder`.
- **A team is of one kind.** Every step says `place: folder`, or every step says `place: git`; a folder that mixes them is
  refused when it is loaded, since the kind is the run's, not the step's.
- **The record says so.** `wf start` freezes `place: { kind: 'folder' }` on the run, with no `repo`, `baseRef`, `branch`
  or `isolate`; a record without `place` is a repository run, as every record before it was. Its workspace is
  `runs/<id>/work`, in the store, and nothing reads the directory `wf start` was typed in.
- **Refused at start**, exit 2, before anything is written: `--repo` named on the command line, on a brief or an inbox card
  (an old card's retired `repo:` is not read, as the directory typed in is not), and `--after` a run that is not there. A folder run can wait on any run, and be waited on by any run.
- **Each step works in a folder of its own**, `runs/<id>/work/<step>`, made as it is filed — except a step that
  continues another's session (a chain, `inherit`), which works in that step's folder, since a harness session belongs to
  its directory. A fork and a fan-in start with nothing of their own: nothing is merged, and what came before reaches them
  as declared output (`consumes:`), collected artifacts, and the copies below.
- **What a step is told to read is in its own folder: `given/`.** A folder team's steps run as jobs, fenced to their
  directory: a read outside it that their mode would ask about is denied with no prompt, and the session carries on none the
  wiser. So the run copies in what its brief names, as it makes the folder — the files given with
  `wf start --input` into `given/inputs`, and each folder this step waits on but did not continue into
  `given/from/<step>` — and the brief names those, by their path from the folder, and nothing under the store. Each is a
  copy taken as the step was filed: what a step does to one reaches nobody. A symlink is not copied through, nor a parent's
  own `given/`, which is its parents' work and not its own. A run given no inputs whose steps are a chain is given
  nothing, and has no `given/` at all.
- **The briefs speak of folders** — where the step works, its files without "committed", its closeout without a hand-off
  commit — and never of git, a branch or a worktree.
- **Handing off is collecting.** A finished step's artifacts are copied into `runs/<id>/artifacts/<step>/`, as for any
  run; there is nothing to commit.
- **Deciding.** A finished folder run is awaiting with no branches: `wf decide` names its folders and offers `wf rm`,
  never a git command, and the board reads its repository, base and branch as null. `wf rm` removes `runs/<id>/` with
  the record, and runs no git.
- **The folders outlive the run's end by its days**, three after a success and seven after anything else, and then go
  (*A run's teardown*). Until then a run that ended on anything but success is written again in them — a try, a round, an
  acceptance, a send-back from a gate — and a folder holds the only copy of what a step did not name in its closeout. The files it
  did name stay until `wf rm`.

What is not there yet: the Factory drawing a run's workspace, and connections to anything off the machine.

## A remote A2A agent as a step: `harness: a2a:<name>`

A step can be an agent another party runs, reached over HTTP by the [A2A protocol](https://a2a-protocol.org/latest/specification/)
(the runtime's *A2A agent as a harness*). The step names it; the store says where it is:

```md
---
harness: a2a:reviewer
after: [draft]
---
Read the note and say whether it is right.
```

```json
{ "reviewer": { "url": "https://agents.example.com/reviewer" } }
```

- **`~/.agent-workflows/a2a-agents.json`** (`$WF_ROOT/a2a-agents.json`, `src/harness/a2a.store.ts`) maps each name to `{ "url": … }`, the
  agent's base URL, whose card is read at `.well-known/agent-card.json` beneath it, or to `{ "card": { … } }`, the card itself. A name
  is lowercase words joined by dashes. The runtime judges each entry by its own rule (an `http:` or `https:` address with no user name or
  password, a card with an interface). It is read when a process makes its engine, so an edit reaches a running `wf up` or api when it
  restarts; a file refused as it stands, or an entry refused, is left out of the engine and said on stderr, and every other command and
  run goes on. A step already filed on what was left out, or on an entry removed, runs on no other harness: one at work on the agent is
  held until the file is fixed and the process restarts, and one not yet started fails `unstartable`, saying the harness is not one the
  engine has (`wf retry` sends it again once the file is fixed). `wf start` refuses a step whose name the file does not declare, or whose entry — or the whole file — is refused, in the
  file's words, before a run is written.
- **No secret is in it.** A scheme the agent's card asks a secret for is read from the environment on every request,
  `WF_A2A_<NAME>_<SCHEME>` — `reviewer`'s `token` is `WF_A2A_REVIEWER_TOKEN`, upper case, anything but a letter or a digit `_`. One not
  set sends nothing, and the step fails with the variable's name in its words. Two names whose variables can meet (`acme` and
  `acme-internal`: `WF_A2A_ACME_INTERNAL_TOKEN` is both) are refused together, since a card the other party writes could otherwise be
  handed the other's secret. The api names a step's agent and its address, origin and path only: a query string can carry a key.
- **What such a step may not say.** The keys that tell a harness of ours how to run a session are refused at load, from the step and
  from the agent it names, each with why: `model`, `effort`, `context`, `remote`, `permissionMode`, `sandbox`, `tools`,
  `disallowedTools`, `allowedTools`, `denials`, `budget`, `output`, `loop`, `resume` and `check` — and an agent's
  skills and harness prompt, and being a loop's target. The agent runs as its operator configured it, under their fence, and nothing
  here would hold it. The board's form leaves those keys off such a step (`KeyForm.remote`).
- **What it is sent.** The step is filed with no harness arguments, no closing statement's schema and no session to continue, and its
  brief names nothing of this machine: its note (with its agent's instructions), what was asked for, what the runs it waited on concluded, what the steps it reads
  declared (`consumes:`), what a person approved or accepted, and the names — never the paths — of files given with `--input`, which stay here. A try is a
  new Task, told which try it is.
- **How it ends.** A Task the agent completes is the step's sign-off. With no data part on its reply, the step reads `unverified`,
  as a signed step with nothing to verify; a data part is read as a closeout, so `{"outcome": "blocked", "needs": …}` reads blocked.
  A Task that fails, or is refused, is the step's `failed`, and `wf retry` sends a new one.
- **When it asks.** A Task left `input-required` is the step's `needs-human: waiting for an input`, and `wf decide` says where to
  answer: `wf logs <run> <step>` prints the question, and `wf say <run> <step> "…"` sends the answer as a follow-up on the Task. Not in
  Claude Code: the agent is in no session of ours.

What is not there yet: a remote step's transcript on the board, and a declared `output:` sent to the agent as its reply's shape.
`test/remote.boundary.test.ts` runs each of these against the A2A SDK's own server over HTTP.

## A gate: a handoff that waits for a person — `gate:`, `--gate` and `wf approve`

A plan read before anyone implements it was held by prose. `dev-planned`'s plan signs off `blocked` when its brief says to wait,
and a person answers with `wf retry --message`; but nothing in the machinery held a plan that signed off `done` — implement started
at once — and approving cost a try, since the answer continued the plan's session so it could sign off again. A gate holds the
handoff itself, and a person's word opens it.

```bash
wf start ./flag.md --workflows dev-planned --gate plan          # plan runs; nothing after it is filed until you approve
wf decide r-xyz                                                 # the plan, and its gate under it
wf approve r-xyz plan --message "Ship the second reading."      # what follows is filed on the next tick, with your words
wf retry r-xyz plan --message "Store the flag before you parse it."   # or send it back: it plans again, and waits again
```

```text
$ wf get runs r-xyz
parse-the-flag-option-in-cli-idk2  Parse the --flag option in cli.ts
   plan           awaiting approval    wf/parse-the-flag-option-in-cli-idk2/run  · approve it: wf approve parse-the-flag-option-in-cli-idk2 plan — or send it back: wf retry parse-the-flag-option-in-cli-idk2 plan --message "<objection>"
   implement      waiting
   review         waiting
   → waiting on you: approve plan  —  wf decide parse-the-flag-option-in-cli-idk2
```

**The handoff is the gate, not a step of its own.** A step is a session on a harness, and a person is not a harness: a gate step
would need a runner whose session is a file that fills when someone answers, and a body nobody writes. The handoff already has
what a gate needs — a closeout to read, and a run that files nothing until it may.

- **Where the gate holds.** On a step with steps after it, the handoff: the step runs, and what follows waits for the approval. On a
  the same: the step runs, and what follows waits for the approval. A last step's gate holds after it has signed off, and approving it is the
  acceptance: the branch is still a person's to merge (`nemia decide`). A step with no gate holds nothing and waits on nobody, and `wf approve`
  of it is refused — there is nothing to approve.
- **A gate that names a role.** With `gate: { role: signer }`, `nemia approve`, its `--off`, and the `nemia retry` that sends the step
  back (and its `--off`) are refused `Forbidden` to a caller who does not hold `signer`, naming who does. It is held by a binding to a Role
  or ClusterRole with a rule of `create` on `gates/answer` whose `resourceNames` hold `signer`; the owner always holds it, and `admin`
  does not. `nemia bind signer <user> --factory <factory>` hands it on, and with `--off` takes it back, writing the RoleBinding named
  `signer`; `--all-factories` in place of `--factory` does it in every factory, those made later too, for a ClusterRole, writing the
  ClusterRoleBinding of that name. With `--expires <when>` (`8h`, `2d`, a date, a time) the hold ends by itself: from then on the user is refused as one who never
  held it (`expiresAt` on the binding's subject). The bindings are read as the answer comes, so either holds for a run that already waits. A
  `nemia route` starts and skips nothing past such a gate, and a run that has started keeps its role through `nemia refresh`. A workflow written into a factory
  is refused where its gate names a role no role answers for; one that resolves an upgrade's conflicts is judged by the roles of the tree
  the upgrade composes, so an add-on's node and its role come together. A gate added by `--gate` or by a card names none.
- **Four acts `admin` does not give.** The same permission, by the name of a built-in ClusterRole, keeps four acts with the owner until it hands
  them on (`src/role/kept.verb.ts`): `own-proposals`, a user approving a proposal it filed; `wider-access`, a user approving one that widens
  access; `unvouched-code`, a user filing what only a person files, or labelling a catalog `official` or `trusted`; `factory-instruction`, any caller
  changing a factory's instruction. `nemia bind own-proposals <user> --factory <factory>` hands one on in a factory, with `--expires` and
  `--off` as above, and `--all-factories` hands any of the four on in every factory; a catalog's label, which every factory reads, asks that
  one. Each refusal is `Forbidden`, a cause `Ungranted` naming
  the role, and the line that hands it on. Confirming a rule for auto that approves proposals asks for the roles it hands on (`ruleAsks`),
  since an agent's approval asks none. An approval is judged again as the proposal is written. `docs/architecture.md` says what they do not hold.
- **Where a gate is set.** On a step, `gate: true`, for every run of its workflow, or `gate: { role: <name> }`, which only a holder of
  that role answers (below); `gate: false` and any other word are refused, with the fix. At start, `wf start --gate <step>`, once per step, for this run. On an inbox card, `gate: <step>`, one step, for
  the run the card starts, beside any `--gate` its start gives. The last two freeze into `gates` on the run's record, as the
  workflow does. A step named that the workflow does not have is refused at start, naming the steps it has, with nothing written —
  in the card's words for a card's gate — and so is a `--gate` given twice; `wf start <folder> --gate` is refused by name. `dev-planned` and
  `dev-planned-build` gate their plan at nothing: a folder decides for every run of it, and a plan that reads one way should start
  implement at once. Say `--gate plan`, or `gate: plan` on the card, for the run that should wait. Their `ship` is gated, as every
  `dev*` folder's is: the run's end is a person's every time.
- **A gate of files asks a yes for each file the run's branch changed**, and stops nothing where none is owed. `gate: { files: { paths:
  [docs/**], changes: [modified, removed] } }` names globs from the root of the repository and any of `modified`, `removed` and `added`,
  each a list or one text split on spaces, beside a `role` or without one. The pass reads the branch itself (`readGateFiles`,
  `src/gate-files/gate-files.verb.ts`), through the place's `changed`, from the commit the branch shares with its base, so neither a
  closeout nor a merge of the base adds to the list. It reads once the step is done on its own work, and again when the branch moves. Where
  the place does not answer, the gate holds and says why, and no answer is taken until it does. Which files are owed, which answers stand
  and whether an approval still covers the branch are proved by `contracts/gate-files.contract.ts`. `--gate <step>` at a start asks for the
  closeout too, so it always stops.
  - *What it only shows.* `added`, optional, names globs under which an added file is asked about whatever `changes` says. Every other file the
    branch changed under `paths`, neither asked about nor accepted, is served as `gate.files.unasked`, apart from `items`, whether the gate held
    anything or not: for any gate of files, a team's own included. The record keeps the first 100 of a reading, and `unaskedMore` counts the
    rest, which no answer can name. One is declined with words, never accepted, while the gate waits or, where it held nothing, until the
    run's work is on its base or the step after the gate is done: a no later than that is refused, as merged only where a
    branch that holds the gate's files is (`landingBranches`). `nemia decide` lists them on a run still running too, while a no is taken. A file once declined is asked about
    like any other until it is accepted. An approval says how many go on not accepted (`notAccepted`).
  - *Seen before and after.* The run's `gate.files` gives each file's `before` and `after`, the addresses it is read at on the base and on
    the branch, at the two commits the list was read at (`GATE_FILE`). An address from before the branch moved is refused, but for a file
    an answer names, read at the two commits that answer was given at.
  - *The answers.* `wf approve <run> <step>` is a yes to every file listed. `--accept-file <path>` answers one, and then each listed file needs
    an answer; `--decline-file <path>=<words>` alone is a no to that one and a yes to the rest. `wf retry <run> <step> --message
    "<words>"` is a no to every file listed. One no approves nothing: the work goes back by the ask `wf refresh --base --message` writes, to the
    step the loop before the gate goes back to, or to the gated step where no loop stands before it. No round is spent. Until a pass files it, `wf approve <run>
    <step> --off` takes it back, the yeses given with it too. A no is taken while the gate waits: of an approved one, take the approval back first.
    One written after the run moved on, what follows the gate filed say, is refused as raced, and nothing goes back.
  - *Which branch.* The gated step's own, or, for a `command` node, the branch of the step whose workspace it runs in. A pass that cannot
    read where the branches stand asks for the files again.
  - *What is kept.* A yes is of a path and its content, a removal being one, and is kept on the gated step's record (`filesAccepted`) once
    its approval is spent or its send-back filed. After a rework the gate lists only what is not accepted at its present content, and serves
    the rest as `kept`.
  - *What was answered.* Each answer is kept too, whole: every file listed then, accepted or declined with its words, who, when, and the
    two commits it was read at (`filesAnswered` on the step's record, `answersKept`, proved by `contracts/files-answered.contract.ts`). A
    step's tries serve the answers each try was given (`filesAnswered`, with `before` and `after` as the gate gave them), on the page, by
    `nemia step <run> <step>` and on the MCP port, never the run. A picture stays readable after the landing for as long as git holds the
    commit. Of an answer given before Nemia kept them, a yes that still stands is served from the files last read for its try, those the
    list still has; a no, or a yes already spent, serves none.
  - *Paths from a setting.* `paths`, `changes` and `role` may each be written as a setting's expression, quoted: it is filled as the workflow
    is loaded, and a draft of the workflow writes it back as it was.
  - *A branch that moves after the yes.* An approval that covers what the branch holds now stands; one that does not is spent, and the gate
    opens again for the rest.
  - *What a landing checks.* The gate holds the run, **not a merge already under way**. sdlc's landing merges only a head each gate of files
    before it has read (`head`, on the gate as it is served) with every item accepted, and takes in first a base that changed an accepted
    file (`items` and `kept`, `packages/templates/programs/landing/accepted.ts`). Another landing must check the same, or it can merge a file
    changed between two passes. **A rename is a removal and an addition**: where no
    added file is asked about there, the new path is only shown as not accepted, and lands unless a person declines it.
  - *Where it may stand.* On a `step` or a `command` node that works on the run's branch, outside every loop; a `command` node needs a loop
    before it to send work back to. Anything else is refused as the workflow is read (`validateGateFiles`).
- **What it holds, on every pass.** A gated step that signs off — verified by its check first, where it has one — reads `awaiting
  approval`, and nothing after it is filed, whatever its closeout says, until an approval of the try it is on is on disk. It stops
  what follows as a step signed off `blocked` does: the run's outcome is `waiting`; `wf get runs` names it waiting on you as `approve
  plan`, with the two commands beside it; `wf decide` says `AWAITING APPROVAL`; and a run `--after` it has not succeeded — a person
  merging its branch is not the approval. No session runs, no run slot is held (`WF_MAX_RUNS`) and nothing is spent while it
  waits. A step that signs off blocked or unsigned, or that its check refuses, is not at its gate: it reads what it reads. Nor is a
  looping step that asks for another round (`again: true`): the gate is on what comes after it, and a round is its loop's.
- **`wf approve <run> <step> [--message "<words>"]`** writes the ask `approve-<step>-<try>` among the run's, never over one there, beside
  the retry asks: the try it approves, the time and the words, with the answers to the step's questions and the note beside them as data where it answered any (`answersInOrder`). The tick reads approvals with the run on every
  pass, as it reads a cancellation, and never copies one into the record; the ask stays where it was written while it opens the
  gate, and the next tick files what waits. Refused by name, exit 2, with nothing written: a run not there, a step the run does not
  have, a cancelled run, a step not gated — naming the gates there are — one not signed off yet, each status with what to do instead,
  the try already approved, empty words, and a send-back already asked for, which would spend the approval at once. A file at the
  approval's name that is not one opens no gate: the pass says so, and `wf approve` names it and says to delete it.
- **Sending back is `wf retry <run> <step> --message "<objection>"`**, as for a step that signed off blocked, on a step at its gate
  or one approved with nothing after it filed yet — never on an approved step nothing waits on, whose run is over and may be merged. `--continue` continues its session, told under `## Try <n>` that its handoff waited
  at its gate and was sent back, with the objection as `## Your answer`; `--fresh` starts a new one. It signs off again, and the gate
  holds again. Refused without words, and with `--recheck`: an objection with nothing to change would sign off as it did. The tick
  holds an ask to the same word: a wordless one — taken while the step's harness blocked its session, which then signed off, or
  written by hand — is not filed at the gate, and `wf approve` and `wf retry` name it and say to delete it. An
  approval names the try it approves, as a retry ask names its try, so one given before the send-back is spent by it — the tick
  moves it into `done/` with the spent ask — and the new try is approved with a new `wf approve`.
- **A person takes back an approval while nothing it approved has been filed.** `wf approve <run> <step> --off` (over the api and the
  MCP port, `off: true` on the approval) takes back the approval of a step that stands approved while neither its session nor its check
  has a task — held, or not yet ticked — the same whether the approval names the work it approved or
  an older nemia wrote it with none; the step waits at its gate again. The approval is not deleted: its file is set aside in the run's
  `.asks/done/` as a spent one is, beside any there, with `takenBack` written on it — when, and who (`actor`). Refused, naming the fix,
  for a gate not approved and once anything of the step is filed, in the words a second approval gives a step that has handed on
  (`takeBackJudged`, its stop proved by `contracts/take-back.contract.ts`).
- **A person takes back every other ask before a pass spends it, by the verb that asked it, with `--off`.** A try:
  `wf retry <run> <step> --off`. A round: `wf retry <run> [<step>] --round --off`. A merge of the base: `wf refresh <run> [<step>] --base
  --off`. A loop's acceptance: `wf approve <run> <step> --off`, where no approval of the step stands, while nothing waiting on the looping
  step has a task. Over the api and the MCP port, `off: true` on the retry, the refresh or the approval (a retry's `mode` is then left out,
  as it defaults to continue). Each sets the record at the ask's key aside under the run's `done/`, never deleting it, with `takenBack`
  written on it — when, and who (`actor`) — as an approval taken back is. A record at that key that reads as no ask of its kind (a stray,
  which would block every new ask there) is set aside the same way, its text kept whole under `stray`. A taken-back retry's words are no
  answer (`asks.answers` leaves it out). Refused, naming the fix: a step the run does not have, a loop's ask of a step that closes no
  loop, nothing asked, and an acceptance that has handed on (`askTakeBackJudged`, `src/take-back/take-back.ts`, its stop proved by
  `contracts/ask-take-back.contract.ts`). Every refusal that once said to remove an ask's file names its take-back instead: review's
  case, a retry asked with no words while its step waits at its gate, is taken back with `wf retry <run> <step> --off`, and the step is
  then approved.
- **The tick hands a step's leftovers off once for each try.** What a person leaves in a step's worktree after its hand-off is theirs,
  not committed under the step's name, until the step's next try.
- **What the steps after it are told.** Every step after an approved gate — the one after it and each after that one, the
  implementer and then the reviewer — is filed with `## Approved` beside what was asked for, as a run that waited is handed
  `## From run <id>`: which step, which try, when, and the words, fenced, as data. The summary still goes nowhere but to the person;
  the words are theirs.
- **`wf decide`** prints the gate under the step's name: `gate  approved 23:10Z — "Ship the second reading."`, or `gate  awaiting
  approval:` with the `wf approve` to give and the `wf retry --message` that sends it back.
- **The session waits with the gate.** A Claude Code job at its gate is the engine's held task (*Trying again*): nothing runs, a
  send-back is its next turn in the session that signed, and `wf approve` has the tick close it as it files what follows.
- **`wf cancel` calls a run at its gate off**, as any run: it is not finished, since an approval would file what follows.
  **`wf rm` refuses a run at its gate**, naming the `wf approve` it waits for, and forgets it once it is called off. `nemia retry --round` on a
  loop whose step waits at its gate says to approve it or send it back.
- **On the board**, a gated step's section on the run page shows what it handed on, with Approve — a box for the words — and Send back,
  the answer box, beside it. The banner and the Factory's card say `approve plan`, and `POST /api/namespaces/:namespace/runs/:runId/steps/:step/approve` calls
  `approve()`, refused in its words.

## A supervisor: a session that watches the runs — `slot: none`

The three sections above are the machinery a person needs to run this board by hand: the gate says when a
run wants them, and `→ to decide` counts the runs nobody has
decided. A supervisor is that person's first reader: **a workflow of one step that never ends**, which a repository
writes for itself, in a folder such as `<repo>/workflows/supervisor/`:

```md
---
slot: none            # not one of the runs the cap holds — it watches them
harness: claude
remote: true          # bridged to claude.ai, so the person it asks can answer from a phone
claude:
  fence:
    disallowedTools: SendMessage, CronCreate, CronDelete, RemoteTrigger, Bash(git merge:*), Bash(git checkout:*), …
---
Watch this repository's runs, and put what needs a person in front of the person.
```

**What it is.** A session whose loop is `wf get runs`: a run at its result to decide, a step that signed off
`blocked` with a question, a session that has stalled — idle after a lost connection, `unsigned`, or held by
a background shell of its own. For a run to decide it reads that run's workflow folder first — its WORKFLOW.md
and the last step's file, which say what *that* workflow's last step is — then `wf decide`, the diff, and the
screenshots through the look skill, and prepares the brief a person decides from. **It decides nothing
itself, and it never types git for a run**: on a yes it says `wf approve <run> <step>`, and the run's own
last step does what its folder says, with the person's words on its brief.

**Its `disallowedTools:` denies that git by name**, because a sentence in its brief is not a constraint: `git merge`
and `git pull`, which merges too, then `checkout`, `switch`, `restore`, `rebase`, `reset`, `stash`,
`cherry-pick`, `revert`, `clean` and `push`, as `Bash(git merge:*)` rules — a named list of the ordinary
commands, not every way git can write. The refusal has to live on the step. `.claude/settings.json` denies no git, since a person's
own session in the checkout may be asked to push, and it could not hold `git merge`: `ship.md` runs in the same checkout,
and merging is its whole job. It denies a forced `git branch -D` and `browser_run_code_unsafe` by name as well, though it runs
`dontAsk`: a job in the checkout itself reads that checkout's working-tree `.claude/settings.json`, which a person may have edited, where an allow may reach them. What the supervisor's bookkeeping needs — `git add <path>`, `git commit <path>`,
`git status`, `git log`, `git diff` — is not denied. A deny is a prefix, not a sandbox (`git -C <dir> merge`
is not `git merge`): it stops a command that should not have been typed. `agent-fences.test.ts` holds the push, the forced delete, a kill by name
(`pkill`, `killall`, in any part of a compound command) and the unsafe browser tool on any step a repository ships, and on a watcher step it writes itself; the other git denies are
the folder author's to keep.

**How to start it**, once, and leave it running:

```bash
wf start "supervise this repository" --workflows supervisor
```

**How to answer it.** Its questions are gates on its own run: it signs off `blocked` with the brief in
`summary` and the question and options in `needs`, so `wf get runs` says `→ waiting on you: supervise` and the
board draws the closeout with the answer box. The answer is a try of that step, which **continues the same
session** — it keeps everything it had read:

```bash
wf decide <run>                                         # its brief, and its question under `needs`
wf retry <run> supervise --message "Merge it."          # the answer; the session carries on
```

There is no cap on how many times that happens. A step with no `output:` signs off, is answered, and is
filed again for as long as a person keeps answering — each answer a try, each try resuming the session
before it, with the words under `## Your answer` (*Trying again*, under the check). What ends the run is
`wf cancel <run>`.

**`slot: none`** keeps its run out of the cap on runs in flight (`WF_MAX_RUNS`, below). The cap holds the
work this machine does at once; a supervisor behind it would be held by the very runs it exists to answer.
The key is refused at load on a step of a workflow that has another — a slot is a run's, not a step's, so
the work beside it would run outside the cap too. Nothing else about such a run differs: it is started,
cancelled, listed and answered as any other.

**It still takes a session slot, and holds it nearly all the time.** `WF_MAX_CONCURRENT` is 2 unless set,
counted per harness pool, and the supervisor is on `claude` — the pool every Claude step of the runs it watches
shares. A session that is watching is a session at work, so at the default a supervisor leaves one slot for
the work it watches, freeing its own only between signing off and being answered. Raise the ceiling before
starting one: `WF_MAX_CONCURRENT=3` in the environment of the store's daemon, the api or `wf up`.

## A run that waits on a run: `wf start --after`

```bash
wf start ./a.md --repo ~/code/myapp                                  # a-1x2y
wf start ./b.md --repo ~/code/myapp --after a-1x2y                   # nothing of it filed until a-1x2y succeeds
wf start ./c.md --repo ~/code/myapp --after a-1x2y
wf start ./d.md --repo ~/code/myapp --after b-3z4w --after c-5v6u
```

This is the sequencing a person used to do by hand, starting B once A is done, held by the run as a
fact. `--after <runId>`, given once for each run to wait on, is frozen on the record as `after`. The tick
files none of the run's steps until every one of those runs has **succeeded**, which is the status `wf get runs` gives it, or
a person has released its waiters (`wf release`). Steps saying they are done does not count. The diamond above is today's flow,
with the tick doing the waiting: A succeeds, B and C start, and D starts once both have succeeded.

- **Succeeded is the parent's status, read on every pass**, and nothing is carried between passes. The wait reads no git: a branch
  merged by hand, dropped, or never cut changes nothing, and a run that succeeded with no result branch, or with one nobody merged,
  releases its waiters all the same. `waitStanding` is the pure half, beside `assess`.
- **The base is read when the roots are filed.** A run that waited starts from its base branch as it is on
  that pass, not as it was at `wf start`. A run without `--after` keeps the base `wf start` recorded.
  Whatever the parent did not merge is not in that base.
- **Once a step is filed, the parents are never read again.** The gate applies only to a run with nothing filed.
- **A run that failed or was cancelled keeps its waiters waiting**, and they wait on you: a person retries it (`wf retry`), or
  releases its waiters with `wf release <run>`. Not while the failed run itself asks something of a person (a step of it at its
  gate, on a check that refused, on its question): the person acts on it there, once, and its waiters wait on it as on a run at work
  (`waitsOf`). A hold reads its runs as before. The release is a marker beside the record, written once and never taken back;
  `wf release` of a run that has succeeded, or was released already, is refused.

`wf get runs` shows the wait on each root, where `waiting` would be: `waiting on a-1x2y`, naming every parent
that has not succeeded. A parent that will not without a person gets a reason in brackets:
`(cancelled)`, `(failed)` or `(no such run)`. The run then also gets a `→ waiting on you:` line
with the ways out: `wf retry` the parent where it failed, `wf release` it, `wf cancel` the child, or start it again
without that `--after`. `wf decide` on a waiting run says the same and offers nothing else, and `wf tick` adds the wait to the run's line.

`wf start` refuses the following before anything is written, and names the fix for each:

- an id given twice
- a run the store does not have
- a cancelled run, which never succeeds

A run on another repository or base branch, one stored as working on the base branch itself, a folder run, and a run whose result branch is gone are
accepted: the wait reads no git, and a waiter starts from its own base branch as it is.

It reads `--after=<runId>` as `--after <runId>`, and refuses any argument it does not take: a misspelt
flag, a value flag with no value or given twice, and a second brief. Dropped, a misspelt `--after` would
start a run that waits on nothing, and the tick would file it at once.

A record written before `after` existed waits on nothing.

A run that waited is told what its parents concluded, under `## From run <id>` (*What one step knows of another*,
above). To start a whole graph of runs at once, write it as a folder of cards: `wf start <folder>`, below.

## Context without a wait: `wf start --from`

```bash
wf start ./e.md --repo ~/code/myapp --from a-1x2y                    # filed at once, handed what a-1x2y concluded
wf start ./f.md --repo ~/code/myapp --after b-3z4w --from c-5v6u     # waits on b-3z4w alone
wf concluded a-1x2y                                                  # the section a run handed a-1x2y is given
```

`--after` is a wait and a hand-off at once. `--from <runId>`, given once for each run, is the hand-off alone: frozen on the
record as `context`, it is never read by what decides whether a run's steps are filed, so a run started only `--from` files its
roots on the first pass. Each source becomes a `## From run <id>` section on the roots, worded as context, after the sections of
the runs it waited on. A source that had succeeded when the roots were filed is labelled so; one still in flight is accepted, read
once, then, and labelled *not succeeded, not judged*: what it had concluded so far, its change not in this workspace and its account
judged by nobody. `wf start` says so on a `reads:` line for each.

**Every step of a run handed another reads that run's folders, and those of the runs it was handed.** The start works out the runs
this one is handed through the runs it is handed (`handedChain`), back to the first of the chain, and saves them on the record as
`handedThrough`, each with the run whose record named it; a run started by a workflow node, or by a route, is handed its caller, so its
grandchild reads the first run's files too. Each run's `runs/<id>/artifacts/` (each step's folder, its `closeout.json` and the files it
named) and `runs/<id>/inputs/` are filed read-only on every local step of this run, its roots and every step after them, found on disk
at each filing (`handedRunMounts`, `filedFoldersAt`). The brief names them under `## Files given with it`, beside the run's own files:
each run's inputs by name, and its step folders, with how to search them (`Glob` under the folder's own path). The first step is shown
their pictures after its own. A run whose steps' folders were pruned is said so, and so is one whose folders are gone since — forgotten
— which is mounted nothing. A remote agent is filed none.

`wf concluded <runId>` prints the section exactly as a root would be handed it now, and the board's start form previews it. A
card's `from:` (`nemia apply`, below) and the api's start body key `context` are the same list. `wf start` refuses, by name: a
run the store does not have, one named twice, one also given to `--after` (whose section `--after` hands already), and the run
itself.


## Holding a run that has started: `wf hold`

```bash
wf hold b-3z4w --until a-1x2y                  # nothing more of b-3z4w is filed until a-1x2y succeeds
wf hold d-7t8s --until b-3z4w --until c-5v6u   # once for each run to wait on
wf hold b-3z4w --until a-1x2y --why "merge conflicts in five files" --by operator   # say why, and who
wf hold b-3z4w --why "folded into an intake"    # no run to wait on: held until you lift it
wf hold b-3z4w --off                           # changed your mind: it goes on at the next tick
```

`--after` is given at `wf start`. `wf hold` is the same wait, put on a run that has already started: two runs
turned out to touch the same code, and the second should go on only from a main that has the first. The run
is paused, not stopped. What is in flight finishes, and the tick files nothing new: no step, no check, no
try, no round. It lifts the hold on the pass that reads every run named as **succeeded** or released, as `--after` reads
it, and goes on in that same pass. Like a start after `--after`, a lift sticks: a run reverted after it
succeeded does not hold the run again.

While the hold stands, nothing is asked of anyone. A step that signed off blocked, waits at its gate, or
ran out of rounds or budget keeps its question on its record, and the question is asked again once the
hold lifts. So `wf get runs` says `→ held until a-1x2y succeeds` where it would say `→ waiting on you`, and a step's note
says `held until a-1x2y succeeds; its approval is asked once the hold lifts` where it would offer `wf approve`.
`wf decide` says the hold, what is still running, and how to go on before the hold lifts:
`wf hold <run> --off`. On a run that also waits `--after` a run, it says both, and that `--off` lifts the
hold and not the wait. `wf say` to a step that has settled offers no `wf retry` while the hold stands. `wf approve` and `wf retry`, with or without `--round`, refuse a held run and name that
command, and a pass files nothing on an ask written by hand while the hold stands. A run named that will
not succeed without a person (`(cancelled)`, `(failed)`, `(no such run)`) is said beside the hold,
with the ways out: lift the hold, `wf cancel` the run, or `wf release` the run named.

A hold can say why, and says who put it: `--why "<words>"` gives the reason, and `--by <name>` the person,
by default the OS user the command runs as. Every screen that says the hold says them on the same line,
before anything after it: `held until a-1x2y succeeds (why: merge conflicts in five files; by operator)`
on `wf get runs`, on the note of a step whose gate the hold keeps back, on `wf decide` and on the board. A hold
with no why says who put it, `held until a-1x2y succeeds (by operator)`. A hold file older code wrote, with no
`by`, says the plain `held until a-1x2y succeeds`. The words are one line, whatever was typed or written into
the file: the reason is cut at 200 characters with `…`, the name at 64.

A hold that names no run, `wf hold <run>` with no `--until`, holds the run the same way until a person lifts
it, as Kubernetes' Job `spec.suspend` holds a Job: no tick lifts it, and only `wf hold <run> --off` (or the
board's Lift…) does. Every screen says `held until a person lifts it`, with its why and who, and never
`waiting on you`: the hold is the person's word already given, so nothing of the run is asked of them, and
the board's bell stays quiet. Its file says `until: []`, so a restart keeps it. Any run, a folder run too, may take this hold.

The hold is a person's fact in a record of its own, the `hold` column of the run's row, `{ at, until, why?, by }`, beside
the record, as `cancelled` is. `wf hold` writes it, the tick removes it when it lifts the hold (only the
hold it read: one put again since stays), `wf hold --off` removes it, and `wf rm` removes it with the run. `wf rm` of a run another run
is held until says so and names the `wf hold … --off` that lets it go.

The board puts the same hold and lifts it, from a run's page: Hold… picks the runs of its repository to
wait on, or none, and takes a why, and Lift… lifts it. Its `by` is the OS user the api runs as. The api serves them
as `POST /api/namespaces/<factory>/runs/<id>/hold`, `{ "until": ["<run>", …], "why"?: "<words>", "by"?: "<name>" }`, and
`DELETE /api/namespaces/<factory>/runs/<id>/hold`: the same file, refused in the same words as `wf hold`.

`wf hold` refuses the following before anything is written, and names the fix for each:

- `--until` and `--off` together, a flag it does not take, or `--until` with no run
- `--why` or `--by` with no value, given twice, with `--off`, only blanks, or over its cap (200 characters
  for the reason, 64 for the name)
- a run the store does not have, and `--off` of a run nobody holds
- a run cancelled or pruned: nothing is left to file
- a run already held. A hold is put once, whole: `--off`, then hold it again with every run it waits on,
  and its `--why`, which the fix quotes back
- of each run named, what `--after` refuses: given twice, the run itself, a run the store does not have and a cancelled run. Also a run that has
  already succeeded or been released, since there is nothing to wait for
- a circle: a run named that already waits on this one, through `--after` while it has not started or
  through a hold, however far round. Each would wait on the other for ever

## Labels: following an initiative — `--label`, `nemia label` and `-l`

A person puts free `key=value` labels on inbox cards and runs, in Kubernetes' spelling: a key an optional prefix, a DNS subdomain of 253 at most, then `/` and a name segment of 63 at most (`team.example/stage`, `labelKeyShape`),
and changes them at any time, in flight or finished. They sit in one map beside `factory` and `workflow`, which Nemia sets itself; those
two and the keys a feed line or a selector reads itself (`run`, `step`, `agent`, `kind`, `reason`, `on`, `via`, `type`, `waits`,
`source`, `lifecycle`, `decided`, `message`) are refused, naming both lists (`src/labels/labels.ts`). A label named `lifecycle` or `decided` from before that key
was reserved stays where it is written, on a card, a run, a factory's `labelValues` or a workflow's `relabel:`, and is read there as it
stands (`standingLabelRefusal`); no line offers it to a selector, and `nemia label <resource>/<name> lifecycle-` takes it off.

- **Where they are set**: a card's `labels:` map in its frontmatter; `--label key=value` on `nemia inbox add` and `nemia start`;
  `nemia label runs/<id> team=core old-` and `nemia label cards/<name> …`, kubectl's shape, a changed value taking `--overwrite`; and the
  board, on a card's page and a run's.
- **Where they are kept**: a card's in its own file; a run's in the `labels` column of its row, a person's record beside the run's, composed on read
  and never written into it, so a relabel never races the tick's rewrite of the record. `nemia delete runs` removes it.
- **Inherited once, at creation**: from the card and from every `--after` and `--from` run. A key the runs agree on is copied, the
  card's beat the runs', a typed `--label` beats both and `--label key-` drops one; a key two runs disagree on is left out, and the start
  says so with the `nemia label runs/<run>` to type.
- **The feed**: each line is stamped with its run's labels as they stood when it was written; a task's labels and the telemetry stay
  closed.
- **Selecting**: `-l` (the feed's grammar, `src/watch/selector.ts`) on `nemia watch`, `ls`, `inbox` and `stats`, served by the api as
  `?selector=` from the informer; `--show-labels` and `-L <key>` add `  labels: a=b` and `  <key>: <value>` to each head line. The
  board filters Inbox and Runs by it, and shows a page per label value (`/labels/<key>/<value>`).

## Pausing the whole store: `wf pause`

```bash
wf pause --why "merging by hand on main" --by operator   # nothing new starts, in any run, until it is resumed
wf resume                                               # the next pass files what waits
```

`wf hold` pauses one run; `wf pause` pauses the store, as Kubernetes cordons a node. While it stands no pass
starts new work: no step, try, round or check is filed (the check of a step that has ended among them), no
queued task is admitted on the runtime, and no queued inbox card is started. The server's own jobs are apart from that work: an upgrade
asked through the api and a need's fix are admitted under the pause, which stands through them. Each working session stops when its
current tool call ends, cut once the pause's timeout passes, and goes on as the same try on `wf resume`; a check
runs on. A pause put with no timeout
(the one `nemia service restart` puts for itself) parks no session: each runs on to its end. A filing in flight when the pause is put stops before its next part, as it does for a cancel or a hold.
`wf start` still writes the run, and says the pause: nothing of it is filed until the resume. An approval, a
retry, a round or an answer written meanwhile is kept, and the first pass after `wf resume` files what it
lets through, with what waited.

A pause says how far it has come, read from the world on each pass and never stored:

```text
Pausing: 2 finishing — the store is paused since 2026-10-04T12:00:00.000Z by ann: merging by hand; nothing new starts, and each working session …
   r-1's plan is finishing: its session is at work
   r-2's ship is finishing: its check runs
Paused since 2026-10-04T12:00:00.000Z by ann: merging by hand — nothing runs and nothing new starts; wf resume resumes it
```

What finishes is each step's current task and its check's, pending or running on the runtime: a session at
work or a check that runs. A task the runtime
holds queued for a slot is not, since no pass admits it under the pause; nor is a session that waits on a
person (`needs-human`), which holds no slot and does no work until answered. The board, `wf get runs` and
`nemia watch` say the first line, and `wf get runs` names each task under it; `wf start` says it after how to start the
run, and `wf up` once when it is put, again each time its words change, and once more when it is resumed.
`--by` defaults to the OS user; `--why` and `--by` are refused blank, twice, or over their caps (200
characters, 64), as a hold's are.

The pause is a person's file, `$WF_ROOT/cordon`, `{ at, by, why? }`, one for the store, read on every pass and
composed onto every run read; no record is written with it. The file keeps the name it had when the verbs were
`wf cordon` and `wf uncordon`, so a pause put before they were renamed still stands and `wf resume` lifts it.
The runtime is told only which pools it may admit nothing into: the store's engine is `unschedulable` for every pool but the
server's own jobs' (`MACHINE_HARNESS`) while the file is
there (`storeAdmission` in `src/runtime-client.ts`), asked by the runtime's own pass before it admits, so no
other queued task starts under the pause whichever process ticks the store, the api's or `wf up`. A task admitted on
the pass just before the pause was put still starts on the next, as a Pod bound to a node before it is
cordoned runs there; interrupting what is at work is out of scope, and `wf cancel` or `wf hold` is how a run
is stopped. A file that is there pauses the store whatever it holds. `wf pause` refuses a store already
paused, naming who paused it, and `wf resume` a store none stands on; the api serves the same as `POST`,
`DELETE` and `GET /api/pause`, whose read carries what finishes and what is staged.

The pause is a machine of four modes, by what it gives the sessions at work: `none`, `holding` (no timeout: each runs on, a
take-over's own), `draining` (a timeout: each stops at its call's end, cut once it passes) and `cut` (at once). The mode is read from
the pause's file on every pass and by every verb (`pauseModeOf`), and `pause.store.ts`, which alone writes that file, asks `pauseMove`
(`src/pause-machine/pause-machine.ts`, proved by `contracts/pause-machine.contract.ts`) before each write:

<!-- diagram:pause:begin — generated, from the repository's root: node -e "import('./packages/agent-orchestrator/src/pause-machine/pause-machine.ts').then((m) => console.log(m.pauseDiagram()))" -->
```mermaid
stateDiagram-v2
  [*] --> none
  none --> holding: paused with no timeout
  none --> draining: paused with a timeout
  none --> cut: paused at once
  holding --> cut: cut at once
  holding --> none: resumed
  holding --> none: the process that holds it ended
  draining --> cut: cut at once
  draining --> none: resumed
  draining --> none: the process that holds it ended
  cut --> none: resumed
  cut --> none: the process that holds it ended
```
<!-- diagram:pause:end -->

A run's status is never written: a pass works it out from its steps (`assess`). What a person does to a run as a whole is written,
each in a file of its own beside the record: that it is called off (`nemia cancel`), held (`nemia hold`) or pruned (`nemia prune`). The
marks a run carries are read from those files on every pass and by every verb (`runMarkOf`), and the store that writes them asks
`runMarkMove` (`src/run-marks/run-marks.ts`, proved by `contracts/run-marks.contract.ts`) before each write:

<!-- diagram:run-marks:begin — generated, from the repository's root: node -e "import('./packages/agent-orchestrator/src/run-marks/run-marks.ts').then((m) => console.log(m.runMarksDiagram()))" -->
```mermaid
stateDiagram-v2
  state "called-off" as called_off
  state "called-off-held" as called_off_held
  state "pruned-held" as pruned_held
  state "called-off-pruned" as called_off_pruned
  state "called-off-pruned-held" as called_off_pruned_held
  [*] --> open
  open --> held: held
  open --> called_off: called off
  open --> pruned: pruned
  held --> open: its hold lifted
  held --> called_off_held: called off
  held --> pruned_held: pruned
  called_off --> called_off_pruned: pruned
  called_off_held --> called_off: its hold lifted
  called_off_held --> called_off_pruned_held: pruned
  pruned --> called_off_pruned: called off
  pruned --> open: its prune taken back
  pruned_held --> pruned: its hold lifted
  pruned_held --> called_off_pruned_held: called off
  pruned_held --> held: its prune taken back
  called_off_pruned --> called_off: its prune taken back
  called_off_pruned_held --> called_off_pruned: its hold lifted
  called_off_pruned_held --> called_off_held: its prune taken back
```
<!-- diagram:run-marks:end -->

A pairing a new client asked for, a board's first-visit link, a file's upload link and a factory's export link are tickets. A ticket's state is read afresh from its files
(`ticketState`), and `pairing.store.ts`, which alone writes them, asks `ticketMove` (`src/pairing/ticket.ts`, proved by
`contracts/ticket-machine.contract.ts`) before each write:

<!-- diagram:ticket:begin — generated, from the repository's root: node -e "import('./packages/agent-orchestrator/src/pairing/ticket.ts').then((m) => console.log(m.ticketDiagram()))" -->
```mermaid
stateDiagram-v2
  [*] --> waiting: a pairing asked
  [*] --> claimable: a first-visit link minted
  [*] --> claimable: an upload link asked
  [*] --> claimable: an export link asked
  waiting --> claimable: approved by its code
  waiting --> expired: its time passed unclaimed
  claimable --> claimed: claimed with its secret
  claimable --> expired: its time passed unclaimed
```
<!-- diagram:ticket:end -->

## A plan as a folder of cards: `wf start <folder>`

A person who describes a plan in prose (parse the flag, then store it and document it, then show it) writes it as
files, one card per run, and starts it whole:

```text
plans/flag/
  README.md   what the plan is for; not a card
  a.md        workflow: dev
  b.md        workflow: dev   after: a
  c.md        workflow: ui    after: a
  d.md        workflow: dev   after: b, c
```

```md
---
workflow: dev
after: b, c
---
Show the flag on the settings page. It is parsed and stored by now: read it from the settings file, and add the toggle.
```

```bash
$ wf start plans/flag --repo ~/code/myapp
a  parse-the-flag-option-in-cli-eoug  dev  waits on nothing
b  store-the-flag-in-the-settin-lx98  dev  waits on a (parse-the-flag-option-in-cli-eoug)
c  document-the-flag-in-the-rea-m4ja  ui   waits on a (parse-the-flag-option-in-cli-eoug)
d  show-the-flag-on-the-setting-rlp0  dev  waits on b (store-the-flag-in-the-settin-lx98), c (document-the-flag-in-the-rea-m4ja)
run 'wf tick' (or 'wf up') to start them
```

- **A card is one markdown file.** Its name, without `.md`, is what another card's `after:` names. Its frontmatter
  takes two keys: `workflow:`, a workflow by name under `<repo>/workflows/` or by a path from the plan folder (as
  `wf start --workflows` takes one from where it is typed), and `after:`, the cards whose runs must land first. The
  body is the run's brief. `README.md` says what the plan is for, and is not a card.
- **The runs and their `after` are the plan.** `wf start <folder>` starts every card with `start()`, parents first, each
  `after` the runs of the cards it names: the record `wf start --after` writes. Nothing downstream is new. The tick
  files a card's run once its parents have succeeded (*A run that waits on a run*, above), `wf get runs` says what each
  waits on, each card's first steps are told what its parents concluded (`## From run <id>`), and every card is a
  decision at its own `wf decide`. Nothing else is written: no plan record, and no file of its own.
- **Refused before any run is started**, by name and with the fix:
  - a key a card does not have, or one set twice or to nothing;
  - a card with no `workflow:`, or with an empty body;
  - an `after:` naming a card the folder does not have, the card itself, or one card twice;
  - cards that wait on each other, named round the cycle: `a.md, d.md, b.md wait on each other — a after d, d after b,
    b after a`;
  - a file that is not `.md`, a folder inside the plan, and a folder with no card;
  - a card whose workflow does not load, with the workflow's own refusal behind the card: `b.md: \`workflow: deb\` —
    no workflow folder at …/plans/flag/deb, nor a workflow named deb in ~/code/myapp/workflows. The repository's
    workflows are: dev, ui — …`.
- **`--repo` and `--factory` are its flags.** `--after`, `--from`, `--workflows`, `--input`, `--gate` and
  `--brief` are refused by name, since the folder says each, and anything else is refused as `wf start` refuses it.
  `wf plan <folder>`, its former spelling, still runs, with a hint naming `wf start <folder>`.
- **A `wf start` that refuses part-way stops the plan.** Every card was checked first, so this is something that
  changed underneath, or git. The runs it started stand, and it names them. Then it prints a `wf start --after` for
  each card left, parents first, with the run ids it has and `<c's run id>` for a parent not started yet, each path
  quoted for the shell.
- **`wf start` on a card file starts the card**, as the stopped plan's commands do. The brief is the card's body, below its
  frontmatter, so neither the run's id nor any step's brief carries a `workflow:` line. `--workflows` defaults to the
  card's `workflow:`, found from its plan folder as `wf start <folder>` finds it. A card whose `after:` names cards is refused
  without `--after`, and the refusal names the ids to give; `wf start` checks the ids given, as it checks any `--after`.
  A file that opens with a closed frontmatter block that reads as YAML as a map of keys, each a word
  (`KEY_WORD`), is a plan's card, and a block of keys is never taken into a brief: a key a plan's card lacks — an inbox card's `repo:` or `factory:`, a `title:` — is
  refused by name, exit 2, naming `wf inbox add <file>`, whose cards read those keys. A file whose block has a line of
  prose, is empty, or opens with a `---` it never closes is not a card, and is taken whole.

## An inbox: cards before they are started — `wf get cards`

An idea about the project had nowhere to be parked. The unit already existed — a card: a workflow, a brief — but a card
lived only inside a plan folder, started whole by `wf start <folder>`, or was started by hand and left where it was. The old hkb
filed such a note with `hkb new --triage`, and `hkb ls --phase triage` was the inbox; its ADR-015 records that triage was a
phase pushed into the machinery because a person needed an inbox. Here an unstarted card is a row of its own, and nothing
about a run changes.

```text
$ wf inbox add "Cache the engine's views between passes" --workflow dev --factory myapp
cache-the-engine-s-views-bet-9prl  Cache the engine's views between passes  workflow: dev  factory: myapp
filed: /home/me/.agent-workflows/inbox/cache-the-engine-s-views-bet-9prl.md — start it with wf start cache-the-engine-s-views-bet-9prl
$ wf inbox add "Show what a step cost on the board"
$ wf get cards
cache-the-engine-s-views-bet-9prl  Cache the engine's views between passes  workflow: dev  factory: myapp
show-what-a-step-cost-on-the-c3cw  Show what a step cost on the board

start one: wf start <name> [--workflows <w>] [--factory <f>] — drop one: wf delete cards/<name>
$ wf start ~/.agent-workflows/inbox/show-what-a-step-cost-on-the-c3cw.md --factory myapp --workflows dev \
    --brief "Show each step's cost beside its status on the run page, in dollars."
show-each-step-s-cost-beside-42g6  2 step(s): implement → review
from inbox card show-what-a-step-cost-on-the-c3cw — kept in the inbox, listed as started
workspace: /home/me/code/myapp
run 'wf tick' (or 'wf up') to start it
```

- **The inbox is the `cards` table of the store's database**, not a folder and not in a repository: one card per row. A person has
  one inbox, whatever repository an idea is about. `inbox/<name>.md` still names a card in `nemia start`, and a Markdown file put in
  that folder is no card: `nemia inbox add <file>` files it.
- **A card is a plan's card with two differences**, and its keys are a closed list all the same:

  ```md
  ---
  workflow: dev                  # optional: what runs it, by name, chosen at start when the card does not say
  factory: myapp                 # the factory that runs it, and so the repository its run works on
  ---
  Cache the engine's views between passes. The tick reads each task twice.
  ```

  `workflow:` is optional, since an idea often does not know its workflow, and is a workflow's name: a path is refused where it is
  written. An inbox card's `after:` names cards, not runs, since a card has no run before it starts: `after: add-a-cache-k2q9,
  parse-the-flag-1x2y` (`nemia inbox add --after <card>`, once per card) waits on each. While one has not succeeded — its own run, as that
  run's status says, or released by `nemia release`, or the run of the card its run passed the work on to, a workflow node's card or `nemia inbox resend`'s — no
  card trigger queues it, the tick starts none of it, and `nemia get cards`, the Card's `status.waitingOn` and the board list it waiting,
  with the card its work stands at and that card's state; a wait only a person can release (a card the store does not know, a cycle,
  a run ended failed or cancelled and not released, a start refused) is said stalled there and once on the feed (`CardWaitStalled`, `CardWaitFreed`). When the last succeeds
  the next pass queues it as any other card, its run started from the base as it is then. `nemia start <card>` still starts a waiting
  card, saying which had not succeeded; `nemia start --after <run>` still waits on runs. A plan's card keeps its rules: a plan's repository is `wf start <folder> --repo`. A third key, `queued:`, marks a card to start on its
  own, and `wf inbox queue` writes it ([below](#cards-that-start-themselves-wf-inbox-queue)). A fourth, `gate: <step>`, names
  the step of its workflow whose closeout waits for a person in the run it starts, one step, refused as a list or as a step's
  `true` ([*A gate*](#a-gate-a-handoff-that-waits-for-a-person--gate---gate-and-wf-approve)). A fifth, `factory: <name>`, names
  the factory the card is started in ([below](#factories-a-named-grouping-in-the-store--wf-factory)); a card that names none
  starts only with `--factory` ([*Every run in a factory*](#every-run-in-a-factory)). A sixth, `from: a-1x2y, b-3z4w`, names the
  runs the card is handed as context when it starts, as `--from` names them ([above](#context-without-a-wait-wf-start---from)):
  `nemia edit cards/<name>` writes it with the card's whole text, refused for a run the store does not have, and a text with no `from:`
  takes it back; a started card is not rewritten. A seventh, `model: implement=fable, review=opus`, names the model a step of its workflow
  runs on in the run it starts, and in no other run, as `--model` names it ([*A step's model for one run*](#a-steps-model-for-one-run-wf-start---model)).
- **A card names its factory and its workflow, never a repository.** The factory's wiring places its run: the repository it
  names for the workflow (`nemia edit factories/<factory>` (its `workflowRepos`), [below](#attaching-a-factory-offers-only-its-workflows)),
  else its only one, wherever the card is started from — `wf start`, the board, the api or the tick. `repo:` is retired: a card
  filed or edited to name one, or to change the one it has, is refused (`Invalid`), naming the attach. An old card's `repo:`
  still reads, is listed marked `(retired)`, can be written back as it is or taken off, and is never read to place a run: its
  start says so (`ignoredRepoLine`).
- **`wf inbox add "<idea>"`, or `wf inbox add <file>`, files one.** Its name is the slug a run id makes of the idea's first
  line, suffix included, so two ideas alike are two cards. `--workflow <name>` and `--factory <name>` write the keys, over a
  file's own; a factory's name is checked for its shape, and a factory the store has that does not attach the workflow is
  refused, naming the attach. A file whose frontmatter is an inbox card's gives its keys and its body. Any other text is the
  body whole, as `wf start` takes a brief that is not a card. `--repo`, and a file's `repo:`, are refused: the factory names
  the repository.
- **A card carries files** (`files:`, a map of the name its text and its run find each by to the File it names, `file_…`). Each
  is uploaded first to the card's namespace (`POST /api/namespaces/<namespace>/files`) and named to the card by its id:
  `nemia inbox add "<idea>" --file <path>`, every file beside an idea file that its text names as a markdown image or link outside
  code (a link quoted in a code span or a fenced block is an example, carried by none, and named by none in `namedInText`), and
  `nemia inbox attach <name> <path>...`; `nemia inbox add` says each file the card carries. Through the MCP port, a file past what a
  call carries is sent to the one-use link `upload_link` answers (`src/pairing/upload-link.ts`), then named by its id. A card is filed in its factory's
  namespace, where its files were uploaded: `nemia inbox add` and the board file an idea whose own `factory:` line names a factory
  in that one, and the filing refuses an idea whose `factory:` is not the namespace it is sent to, nothing filed (the `INBOX_ADD`
  handler, `ideaFactory`). A file attached under the name of one the card holds whose File is gone replaces it
  (`cardFileReplaced`), which is how the start's refusal of a gone File is answered; one whose File is still kept is refused as a
  name given twice. `nemia inbox detach <name> <file>...` takes one off and `nemia inbox files <name>
  [--get <file>]` lists them or writes one out. A card carries 32 files and 256 MiB at most, each name a file's own, never
  `cards`, and its files change only until a run is started from it (`cardFilesRefusal`, `src/inbox/card-files.ts`, proved by
  `contracts/card-files.contract.ts`). A File is kept while any inbox entry's text names its id, or a record of the keyspace points
  to it, and let go of a day after its upload once none does (`pruned` of `Uploads`, `src/store-files/uploads.store.ts`). Every run started from the card has its files copied into its `inputs/`, beside
  each `--input`, a name the two share refused; and a step that waits on none, filed a session of its own on a harness that shows
  pictures, is shown the pictures among them in its first message (`picturesShown`, `src/filed/pictures/pictures.ts`, proved by
  `contracts/pictures-shown.contract.ts`; the harness argument `pictures`), each held back named in its brief with why, and both
  written on the step's record (`pictures`), which the stats count.
- **`nemia edit cards/<name>`, or `nemia edit cards/<name> "<card>"`, changes a card where it lives.** It takes a
  card's text, frontmatter and body, as `status.source` serves it, and reads it as the card's own file is read: a key no card has,
  or one whose value does not read, is refused by name, and nothing is written. The body and the keys `workflow:`, `gate:`,
  `model:`, `from:` and `after:` are the text's, a key left out taken off; the card keeps its name, so every reference to it still
  holds, though its title may no longer slug to it. Its answer says the card's wait, as `nemia inbox add` does, with the cards it
  waited on where they changed; a text with no `after:` takes the wait off, and the answer names the cards it waited on and, for a
  card queued (by hand or by a card trigger) and not started, that it may now start on the next pass. Its labels are `nemia label cards/<name>`'s, and its factory and `queued:` its own: a text
  that says other labels, another factory or another `queued:` is refused, naming the verb that does it, and one that leaves them
  out or says them as they are keeps them. A started card is refused (`Conflict`), since its run copied it, naming `nemia inbox
  add` for a new card. The api serves it as the Card's `edit`, `PUT /api/namespaces/<factory>/cards/<name>/source`, which takes
  the `resourceVersion` it was read at, and the MCP port as `inbox_edit`; the card is written whole, by the Card's update, or not
  at all.
- **`wf get cards` lists the cards**: name, first line, workflow when set, an old card's `repo:` marked `(retired)`, `queued 2 of 3` for a queued card, and
  `started as <runId>` for a card whose name a run's record carries in its `from`, composed on read. An entry that does not read as a card is listed with its
  refusal, never hidden. A hidden file and a README are not listed.
- **`wf delete cards/<name>` drops a card** without starting it. A name with no card is normal: it says so, names the cards
  there are, and exits 0.
- **`wf start <inbox>/<name>.md` starts one**, or `wf start <inbox>/<name>`, the name as `wf get cards` lists it, through the
  function the board calls too (`startFromInbox`):
  - every path under the inbox goes through it, and one that names no card is refused by name, never started as a brief
    whose text is the path;
  - the brief is the card's body, or `--brief "<brief>"` in its place, as text or a file: the note rewritten into work at
    the moment of starting, as hkb let `queue` rewrite it;
  - the workflow is `--workflows`, a name, else the card's `workflow:`, else refused, naming the workflows the factory offers.
    It is found by its name in the factory's tree, then in the repository's `workflows/`; an old card's `workflow:` that is a
    path names none, and its start takes `--workflows <name>`;
  - the factory is `--factory`, else the card's `factory:`; one that does not attach the workflow is refused, naming the attach;
  - the repository is the one the factory's wiring names for the workflow, else its only one (`wiredRepo`), chosen before the
    workflow is found in it; one of several repositories, none named, is refused, naming `nemia edit factories/<factory>`
    (its `workflowRepos`). `--repo` is refused on a card. In the default factory, the repository the card is started from;
  - `--after`, `--from` and `--input` are `wf start`'s, as for any brief; `--from` adds to the card's `from:`, and
    a `--model` for a step the card's `model:` names too is taken over the card's.
- **The card is kept: it has a life of its own.** The record carries `from: { inbox: <name> }`, and `wf decide` prints
  `from inbox card <name>` under the run's line. The card stays in the inbox, and `wf get cards` lists it as `started as <runId>`.
  Its state is one closed word, `CardState` — `filed`, `queued`, `refused` (queued, and its start as it stands refused) or
  `started` — computed once by the listing (`cardState`) from its file, the records that name it and the tick's tries, and sent
  on the wire as is: the board reads it and never rebuilds it. A card is started while a run holds its claim: `wf start` and `wf inbox queue` refuse a
  started card, naming its run; to run the idea again, file it again, or let the run's send-back card node send it back, which releases the
  claim and lets the card be started again. A queued card's `queued:` line is taken off at its start,
  so the tick never starts it again, even once its run is forgotten (it then reads `filed`, and a person may start it).
  `wf delete cards/<name>` drops a card. A plan's card started with `wf start` stays where it is too.
- **Refused by name**, exit 2, with the fix, before anything is written:
  - a key an inbox card does not have, `after:` among them, with where what it waits on is said instead: for a file
    `wf inbox add` is given, delete the line, file the idea, and give `--after` when starting the card;
  - `workflow:`, `repo:` or `factory:` set to nothing or twice, a `factory:` that is not a factory's name, a `queued:` that is
    not an ISO time or is on a card with no `workflow:`, and an empty body; and a `queued:` in a file given to `wf inbox add`;
  - a `repo:`, `--repo` or a workflow's path given to `wf inbox add`, `wf inbox queue --workflow` or a card's write;
  - `wf inbox add` with no idea, or one with nothing in it;
  - a name that would leave the folder — a slash, `..` — or a hidden one, given to `wf delete cards/<name>` or a start;
  - a start naming a card that is not there, with the cards that are: any path under the inbox, a file there that is not a
    card and one in a folder inside it included;
  - a start with no workflow from the card or the flag, and a card's workflow that does not load, behind the card;
  - a start in a factory the store does not have, one that does not offer the workflow, or one of several repositories that
    names none for it, as `wf start --factory` refuses each;
  - an empty `--brief`, and `--brief` on anything but an inbox card.

### Cards a trigger queues, and clashes

A factory's card trigger (*Triggers*, below) queues the cards of its factory its labelSelector matches, as each pass reads them: each card
whose labels it selects, not queued by hand and not started, is listed `queued` with the triggers that queue it (`queued.by`), on the
workflow it names, or on the trigger's target where it names none, ordered with the cards queued by hand by when it was filed (the
Card door's `filedAt`), and the tick starts it as any queued card, the run's `from.trigger` naming the first trigger. Nothing is
written on the card: a label taken off takes it out of the queue on the next pass. A card naming no workflow that two triggers would
send to two workflows clashes: listed `filed` with `clash`, the triggers' names, it waits until a selector or its labels change
(`cardTriggered`, proved by `contracts/card-trigger.contract.ts`; `triggeredOf`, `inbox.ts`).

## Factories: a named grouping in the store — `wf factory`

A factory names its volumes, the writable ones the repositories a body of work is on, the workflows it offers, and the agents it
hires into their steps, as a file of its own in the store. A run started in a factory names it on its record, and every run is started in one
([*Every run in a factory*](#every-run-in-a-factory)); a record or a card written before, that names none, is in the one default
factory, which holds that history.

```
$ wf factory add pipao --volume ~/code/pipao:rw
pipao  /home/me/code/pipao
filed: /home/me/.agent-workflows/factories/pipao.json
$ nemia edit factories/pipao
pipao  workflows: build
$ nemia apply -f hire.yaml -n pipao
pipao  build.implement ← ada
$ nemia get factories -o wide
NAME     REPOSITORIES         NOTE                                                          WORKFLOWS  HIRES
default                       every run and card that names no factory — read, never written  all
pipao    /home/me/code/pipao                                                                build      build/implement ← ada
$ wf start "add a flag" --workflows build --factory pipao
$ nemia delete hires/build.implement -n pipao
$ nemia edit factories/pipao
$ nemia delete factories/pipao
```

- **A factory is the row `<name>` of the `factories` table**, `{ "volumes": [{ "path": "/abs/path", "readOnly": false }, ...] }`, none at
  all included; its name is the record's. `wf factory
  add` creates it whole, so a reader never sees half of one and two adds of one
  name file one. A key beside `volumes` is kept when the record is read; a file
  an earlier release wrote, with `repos` and `origins`, is moved into volumes once, when the daemon starts.
- **The default factory is no file.** It holds everything that names no factory: `nemia get factories` lists it first, and `add` and
  `rm` refuse its name, `default`. A `default.json` written by hand is listed as a file to remove by hand, never as a factory.
- **A repository is a directory**, resolved from where `wf` is typed, as `wf start --repo` records one, and named once.
- **A place added to a factory is trusted for its steps' harness, then and there** (`trustPlaces`, `src/trust/trust.verb.ts`): `wf
  factory add` (with or without `--template`) asks the place the repository each folder is in (its `root` verb: the main checkout's root, from
  a subfolder or a worktree too, none for a plain folder), and the runtime gives that folder its trust for every harness that keeps
  one (`trustFolder`), so the allow rules of the place's own settings apply to the steps' sessions. The add prints the place, what the
  trust grants and how to take it back, and nothing for a place already trusted or a harness that keeps no trust; `--no-trust` files
  the factory and trusts nothing. A trust that could not be given never refuses the add: the line says why. Nothing records that a
  trust was given. Before each session, the runtime carries the machine's own trust of a place into the factory's harness folder
  (`claudeSeeded`), whose trust each walled session's own folder is given, only where the factory's file says nothing of it: a place the machine does not trust, or one the factory's file
  says `false` of, is never given one, so a person who took a trust back is not overruled. The listing (`nemia get factories`, `GET
  /api/factories`) reads the harness's file each time (`untrustedPlaces`) and says a place that is not trusted in the factory's note; **`wf factory trust <name>`**
  repairs it. `nemia delete factories/<name>` leaves the trust.
- **Refused by name**, exit 2, and nothing written: a name that is not a lowercase slug (letters, digits, dashes, 40 at
  most); `default`; an add with no `--repo`, or with one that is not a directory, every such path named; an add of a name
  already filed; and an rm of a name with no factory, naming those there are. A file that does not read as a factory is
  listed with why, and `nemia delete factories/<name>` removes it.

### Deleting a factory

`nemia delete factories/<name>` asks for the delete and the daemon carries it out, so a restart loses none of it: the ask is one row of
`factory_deletions`, and what is left to do is read from the store at each step (`src/factory/deletion/`). It is refused while a run of the
factory is not finished, naming each, unless `--cancel-runs` has it cancel them first (`factoryDeletionAsked`). The sweep
`factoryDeletionSweep` then does one step at a time, in the order `factoryDeletionStep` proves
(`contracts/factory-deletion.contract.ts`): it cancels what is asked cancelled, removes each finished run as `nemia delete runs` does, at
most eight a pass, and, once no run is left, the factory's row, its secrets and its folder. A factory with no run needs no sweep: the ask
takes the same steps itself, so it is gone in the answer. A run goes only once its sessions have ended (`onceSettled`), one held open for a
word closed first, so that every transcript left is counted on the deletion. A run it cannot remove is written in `waiting`
with why and tried again at the next pass, and what stops a pass with no run to name, as a kept file it cannot remove, in `message`, which
the CLI and the board say until a pass gets further. Meanwhile no run starts in the factory and none of its name is made; once it is over, a
start that read the factory before is still refused, until one of the name is made again.

The files its steps produced stay unless `--products delete` is said, where a run's own delete removes them unless `--products keep` is: a
factory's delete takes many runs a person has not looked at. `GET /api/factories/<name>/deletion` says how far it is, and what it kept and left
once it is over; the CLI and the board read it until then, and never send the delete again, which could reach a new factory of the name.

### Attaching: a factory offers only its workflows

A workflow is a factory's process, attached by reference: **`nemia edit factories/<factory>`** (its `workflows`) adds its folder's name
to the factory's file, `"workflows": ["build", "intake"]`, kept sorted and named once — the same name a hire's
`<workflow>/<step>` uses. Attaching one already there says `already attached` and writes nothing. Only the name is stored:
a step that names its own agent is filled already, and whether the workflow exists is the start's to judge, so a workflow can
be attached before it is committed. **`--repo <name>`** names the repository its runs work on, by the repository's folder name
(`"workflowRepos": { "build": "pipao" }`), required where the factory has several and refused naming the factory's where none or
two of them have that name (`repoNameRefusal`). Taking it out of `workflows` takes it back. Both write the whole file
through a hidden file renamed onto it, keeping every other key.

- **A factory offers only the workflows attached to it, and none until one is**: a file with no `workflows` key has attached
  none. `wf start --factory <name>` of a workflow it has not attached is refused (`Invalid`, `unattachedRefusal`), before
  the folder is read and so before its steps are judged, saying what the factory offers and naming the `nemia edit factories/<factory>`
  that adds it. The reference is the folder's name only: any folder of that name is the workflow.
- **A hire into a workflow not attached is refused**, naming the attach; **a detach while the factory hires into that
  workflow's steps is refused**, naming each `nemia delete hires/<workflow>.<step>` (`Invalid`), so no hire outlives its workflow in the file. A
  detach of a workflow not attached is `NotFound`, naming those attached.
- **Refused by name**, and nothing written: `attach` and `detach` on the default factory (`Conflict`) or on a name with no
  factory (`NotFound`); and a workflow's name that is empty, hidden, holds a slash, or is `agents` or `skills`
  (`workflowNameRefusal`).
- **The default factory offers every workflow found**, as it always has: it reads no file, and `attach` and `detach` refuse it.
- A detach reaches no run already started: its steps were frozen at `wf start`.

### Hiring: a factory's agents fill a workflow's steps

A step need not name an agent: a factory hires one into it. Any agent fills any step, found where the step's own `agent:` would
be (the workflow's `agents/`, the repository's, the store's).

- **`nemia apply -f hire.yaml -n <factory>`** (a Hire named `<workflow>.<step>`) records one agent a step of a workflow attached to it, in
  the factory's file:
  `"hires": { "build/implement": "ada" }`, the workflow by its folder's name and the step by its file's. Hiring into a step
  again replaces its hire, and says which it replaced; **`nemia delete hires/<workflow>.<step> -n <factory>`** takes it back.
  Both write the whole file through a hidden file renamed onto it, keeping `repos` and any other key. The hire checks the shape
  of what it is given, never that the workflow, the step or the agent exists: the start judges that. It refuses (`Conflict`) a
  step whose own file names its agent, in any place a start in the factory reads the workflow by its name (each of its
  repositories' `workflows/`, then the store's), in `hireRefusalOf`'s words followed by the file; a step with no file there
  takes the hire, and the start's own refusal below stays the last guard.
- **The api serves both**, on the step's hire: `PUT /api/factories/<factory>/hires/<workflow>%2F<step>` with
  `{ "agent": "<name>" }`, and `DELETE` on the same path, the step one encoded segment; refused as the verbs refuse, by kind. The
  board offers them on a step inside a factory, and says before anyone hires why a step takes none (`hireRefusalOf`): the default
  factory, a workflow the factory does not offer, or a step whose file names its own agent.
- **`wf start --factory <name>`** reads the factory as it is then, and hands each step of the workflow its hire: a hired step
  is resolved exactly as if its file said `agent: <name>` (`parseWorkflow`'s `hired`), and frozen so on the run, which never
  reads the factory again.
- **Refused before anything is written**, exit 2: a step left with no agent — its file names none, no hire fills it, and it
  runs on no remote agent (`harness: a2a:<name>`) — every such step named with the `nemia apply` of a Hire that fills it
  (`unfilledRefusal`); a hire into a step whose file names its own agent, which fills it in every factory, naming both and the
  `nemia delete hires/<workflow>.<step>` that takes the hire back; a hired agent that is not there, in the factory's words; a factory the store
  does not have (`NotFound`), or whose file does not read.
- **In the default factory** — a run recorded before every run had a factory, and an agent's try — nothing is read, and a step that
  names no agent runs as a plain session, as it always has. The default factory is never written, so it hires no one: `hire` and `fire` refuse it.

### Triggers: what starts a factory's work on its own

A factory's triggers are served as one object, `Trigger`, of two kinds: its schedules, the `time` kind, each named by its workflow,
and its card triggers, the `cards` kind, each a label selector over its cards and the workflow it targets, kept under `triggers` in
the factory's own file (`nemia apply -f trigger.yaml -n <factory>`, `nemia delete triggers/<name> -n <factory>`) or
rendered from its template's `triggers` into its tree, where one whose selector renders empty is left out; the factory's own wins on a
shared name. Both are judged with the factory's wiring (`wiringRefusal`): a trigger targets only a workflow the factory offers and is
never named as a workflow it schedules, and a workflow a trigger targets is not detached. Each says whether it can spend quota: `spends`
where something its target can reach runs an agent — a session or a judge, in the target or in a workflow one of its card nodes files
for, each workflow walked once — `free` where nothing does, however many cards it queues, and `unknown` where a workflow it reaches
does not read (`reachedWorkflows`, `triggerQuota`, proved by `contracts/trigger-quota.contract.ts`). That is apart from what it does
now: the cards it queues and those that clash, or a time trigger's next fire.

### A run names its factory and its repository

- **A run started in a factory records it**: `"factory": "pipao"` on its record, frozen at `wf start` beside the `repo` a repository run
  records, and `wf start` says it (`factory: pipao, on /home/me/code/pipao`). A run in the default factory records no `factory`,
  and a record that names none — every one written before — is the default factory's: read as it is, and never rewritten.
- **A factory's wiring gives the run its repository**: the one the factory's `workflowRepos` names (`nemia edit factories/<f>`) for the
  workflow, else the factory's only one (`wiredRepo`). `wf start "add a flag" --workflows build --factory pipao` runs there
  from any directory, and resolves `--workflows build` there. A brief's `--repo` only finds the factory: where the wiring places
  the run on another repository, the start says so (`--repo <given> only found the factory <f>: <workflow> works on <repo>`). A
  factory of several repositories that names none for the workflow is refused, naming the attach.
- **An inbox card starts in its factory**: its `factory:`, or `--factory` over it, on the repository its wiring names, wherever
  it is started from — never the card's retired `repo:`, which its start says it did not read.
- **Refused before anything is written**, exit 2 (`Invalid`, `outsideRefusal`): a repository run on a repository that is not one of
  the factory's, naming them, the `--repo` that starts it in one, and the `wf factory add` that files a factory on it, since
  none adds a repository to a factory. Paths are compared as `path.resolve` spells them, so a
  symlink to a repository is not that repository. A team that says `place: folder` works on no repository: it records its
  factory and no `repo`, and is never refused for where it is typed.

### Every run in a factory

Every start names its factory, or is started in the one whose repository it is on. The entries hold it: `wf start`, `wf start <card>`,
`wf start <folder>`, the queue's start (`startQueued`) and `POST /api/namespaces/:namespace/runs`; `start()` itself takes what it is given.

```
$ cd ~/code/pipao/src
$ wf start "add a flag" --workflows build
… factory: pipao, on /home/me/code/pipao
```

- **A workflow's start that names no factory runs in the one whose repository holds its folder** (`startFactory`,
  `factoriesHolding`): `--repo`, else the directory `wf start` is typed in; on the api, `?repo=`, else its own. A
  repository holds itself and every folder under it, never a sibling that shares its prefix, and the run is on that repository's root.
- **Refused, `Invalid`, before anything is written**: a folder no factory holds, naming the factories there are, the `--factory`
  (`?factory=` on the api) that names one, and the `wf factory add` and `attach` that file one on it (`noFactoryRefusal`); a folder
  two factories hold, nested repositories among them, naming each and the flag that picks it (`ambiguousFactoryRefusal`); and a start
  that names `default` — `--factory default`, `factory: default`, or `?factory=default` on the api's start, of a workflow or a card —
  which holds history and starts nothing (`defaultStartRefusal`), even with the test switch on. A read with `?factory=default` is the
  default factory's.
- **A card is started only in the factory named for it**: its `factory:`, or `--factory` (`?factory=`) over it — never one found
  from its folder, which two factories can hold. A card that names none is refused, naming the line that names one
  (`unfactoredCardRefusal`); a queued one is refused wherever the daemon runs, not tried again while it reads the same, and `wf get cards`
  names no repository to run `wf up` in for it.
- **An agent's try is the one start in the default factory**: it is made before any factory hires the agent, on no repository.
- **`WF_DEFAULT_FACTORY_STARTS=1` is the tests' switch**, off as shipped: with it, a start no factory holds, and a card that names
  none, go to the default factory, as the package's and the api's tests start runs in scratch folders, and such a card is queued. A
  start or a queue that names `default`, and a folder two factories hold, are refused all the same.

### A factory's other folders: read-only, and `writable:`

A run in a factory works in one of its repositories, and every other is mounted for each local step read-only, frozen on the record
at `wf start` as `mounts` (`factoryMounts`); a folder that is no directory then is left out, and `wf start` says it. A step may write
some of them on purpose:

```md
---
writable: web, docs   # the factory's folders this step may write, each by its directory's name
---
```

The run files those folders writable for that step alone — its first filing, a try and a round (`stepMounts`) — and every other step
of the run still only reads them; the step's brief and `wf start` say which. A name is a directory's, never a path, so a workflow
stays the same on every machine; the run's own repository is the step's workspace already, and names nothing more. Refused at load:
a name that is not a directory's or is given twice, the key on a remote agent, and the key over a fence that writes nothing — `plan`,
codex `read-only`, a `tools:` list with no tool that writes a file, a mode that asks before an edit (`dontAsk`, `default`) with no
`Edit` rule in `allowedTools:`, where the rule the mount is filed with would be its first write (`refuseUnwritable`). Fences only
tighten, and this is where,
not what: the key widens where a step's writes reach, never what it may do. Refused at `wf start`, before anything is written
(`writableRefusal`): a name no folder of the factory has, one two share, one that is no directory now, a `writable:` in a run in no
factory, and a step whose harness holds no writable mount, Codex's, in the runtime's words (`writableMountRefusal`).

A factory's volumes ride beside them: folders of the person's machine apart from its repositories, each marked read-only or writable
(`nemia apply -f volume.yaml -n <factory>` (spec.path, spec.readOnly), kept as `volumes` in the factory's own file, never in a template, and kept by
adopt and upgrade). A run copies them at start onto its record as `volumes`, apart from `mounts`, so that `writable:` never widens one
by its folder's name; each local step is filed them after the factory's repositories, a writable one writable only where the step's
fence writes (`volumeMounts`, by `writesNothing`, the judgement `refuseUnwritable` holds `writable:` to). A step whose harness cannot
hold one is refused at `wf start` (`volumeMountRefusal`). A writable volume is not the run's workspace: nothing commits, lands or
reverts what a step writes there, and the brief, `wf start` and `nemia get factories` say so.

A factory's harness settings ride beside them too: settings of a harness every session of its runs' steps on it is given, on top of
the repository's own (`nemia edit factories/<factory>.<key> <json>`, kept as `harnessSettings` in the factory's own file,
never in a template, and kept by adopt and upgrade). A factory sets `claude.attribution`, `claude.includeGitInstructions`,
`claude.language` and `claude.autoMode` alone (`SETTABLE`, `src/harness-settings/harness-settings.ts`): the first three change what a
session writes or says, the last what auto mode's safety check reads as routine, and every other key is refused at the Factory door, at
`wf start` and at each filing (`harnessSettingsRefusal`, `filedSettings`), since a list of what is allowed makes each new Claude Code
setting a decision. `autoMode` takes `allow` and `environment` alone, each a list of lines in prose; `$defaults` is put first in a list
that leaves it out, so Claude Code's own rules are kept (`autoModeLines`, proved by `contracts/auto-mode-lines.contract.ts`). It is the
factory's because Claude Code reads `autoMode` from no project's settings file, where a repository could allow itself; and a deny rule
is applied before the check, so no line lifts one. A step whose own settings are no JSON object is refused as it is filed where its
factory sets any, never given less in silence. A run
copies them at start onto its record as `harnessSettings`, and `filedConfig` lays each Claude Code step's own rendered settings over
them in `config.claude.settings`, which the runtime hands the Agent SDK as `Options.settings`: the factory names them, the runtime
carries them, as a Pod gives a container its configuration.

The same mounts carry what the steps before a step handed over: the artifacts folder of each step it comes after, read-only, after the
factory's (`handedMounts`, in `filedConfig`), on a harness fenced by a permission mode. A new session's brief names each by its path
and step, read-only, and says to list one under its own path, since the run's artifacts folder above it is not mounted (`mountsLine`,
fed by `filedFolders`, as the filing is). They carry its own artifacts folder too, under the step's own rules, before the handed ones, for a step whose
mode writes outside its directory only by rule (`ownMounts`); any other step, and one in a store whose path no permission rule can name,
has it for the wall alone (`backendMounts`). A store whose path
no permission rule can name refuses `wf start` of a workflow with such a later step, in the runtime's words, before anything is written.

### Reading a factory's repository: `nemia repo`

A client with no checkout and no shell on the daemon's machine reads the code a factory works on through the daemon: `nemia repo files`,
`nemia repo lines`, `nemia repo search` and `nemia repo log`, the same on the api under
`/api/namespaces/<factory>/volumes/<volume>/` and as tools of the MCP port. What is read is a volume that is a repository: a writable one,
or a read-only one mounted from a git URL; a plain read-only folder is refused. The reads take a commit's objects, never a file on disk, so
nothing uncommitted is served and no checkout moves (`src/repository/repository.verb.ts`, over the place's `locate`, `list`, `read`,
`search` and `log`).

- **Which commit.** The base branch by default, a branch, a tag or a commit by `--ref`, or a run's one branch by `--run`. Every answer
  says the commit it read, and a later page stays at it whatever the branch does since (`repositoryAsked`,
  `contracts/repository-asked.contract.ts`).
- **How fresh.** A read of the base branch first fetches it from the remote it follows, at most once a minute for a repository
  (`fetchMemo`, `src/repository/fetched.store.ts`), and moves no branch but its remote's mark. The answer says when it was last fetched, and
  why it could not be where the remote did not answer: it is then read from the copy as it stands. No other ref is fetched.
- **Who may.** Each read is a resource of its own beside the volume, `volumes/files`, `volumes/files/content`, `volumes/search` and
  `volumes/commits`, all in the built-in `view`. A clone two factories share is one repository: a ref of either is read through both.

### A factory's home: where a session starts, and the folder it works on

A factory made from a template may have a home: the `home/` folder of its tree, which the template's own `home/` renders into byte
for byte. It is the Claude Code project the factory's sessions start in. Each file of it has an owner (`homeFileOwner`,
`src/factory/home/home.ts`, proved by `contracts/home-files.contract.ts`): its `CLAUDE.md` is the template's, and changes with its
version; each file of a skill's folder under `.claude/skills` is that Skill's, which a proposal makes (`storedIn: home`), changes or
removes. Any other file has none. A write that would add one is refused — a template linted or packed, an add, an adoption, an upgrade
that brings a new one — and one a home holds already stops nothing: runs go on reading it as they did, the condition `HomeOwned` and
`nemia doctor` name it with the command that proposes its removal, and the gate shows its whole text. That proposal is the Factory's,
`homeFiles: { <path>: null }`, for good: it keeps the text as long as the factory is kept, served to who may approve it alone, and has
no undo. A skill an agent or a step still names, and would find nowhere else, is not removed (`src/propose/skill-removal.ts`, proved
by `contracts/skill-removal.contract.ts`) unless the same proposal takes the name off.

`nemia start` keeps the home whole once in the frozen store, `frozen/<hex>/`, as it keeps the
workflow's folder, and records the digest as `frozenHome`; a link in it refuses the start before the run has an id. Nothing of it is
written under `runs/<id>/`. Every run that froze the same home shares the one folder, which is read-only throughout: no directory and no
file of it has a write bit, and the wall mounts it read-only to each session that starts in it (`placedOf`, `src/filed/filed.ts`), so none can
give itself write back. On a machine with no wall the write bits alone hold it, which a session that sets out to can undo. The sweep gives
write back as it removes it. Every try of a step starts in
the same folder, so a continued session resumes there (Claude Code finds a session by its id in the project of the folder it ran in, so
runs on one home share one project folder of transcripts), and a change to the tree reaches the runs started after it.

Where the run froze a home, a step on this machine whose harness adds a writable folder (Claude Code) starts in the home
(`sessionStart`, `src/filed/session-start/session-start.ts`, proved by `contracts/session-home.contract.ts`). The home is denied to it
whole: it changes only by a proposal a person approves, never by a session. Its workspace, the worktree a run works in, is added beside
it first: writable by the step's own rules alone (a `ruled` mount, which the runtime gives no allow or deny of its own), or read-only
where its fence writes nothing. The step's rules were written for the folder it works on, and still mean it: a relative path in a
`Read`, `Edit`, `Write` or `NotebookEdit` rule is read in the workspace (`Edit(**)` is filed `Edit(//<workspace>/**)`), and
`${{ workspace }}` anywhere in a rule is the workspace's path, put in at filing, which is how a `Bash` rule names it, as
`Bash(cd ${{ workspace }})` does. The session is told the workspace as `WF_WORKSPACE` and in its brief, and its check runs in
the workspace as before. A factory with no home, a run started before homes were, a step on Codex or a remote agent, and a folder run
start in their workspace, filed as they were.

A harness drops the allow rules of a folder's own `.claude/settings.json` until it trusts that folder, and a trusted parent does not
count (measured in `packages/agent-runtime/docs/harness.md`, *A session in one folder, working on another*). So the run's home is
trusted by its harness's own record before its first session (`trustRunHome`, `src/trust/home.verb.ts`, through the runtime's
`trustFolder`): `nemia start` trusts it for each harness of a step that starts there, and each filing of such a step — its first, a try
that is no answer to a held session, a round — reads the trust again and gives it where it has gone. A trust that cannot be written
refuses the start `Invalid`, nothing left of the run, and leaves a step unfiled with a note, `<step>: not filed — <why and the fix>`,
until a pass finds the file mended. The content is shared, so its trust follows the content: `nemia delete runs` leaves it, and the
daemon's sweep takes back every record at or under `frozen/<hex>` as it removes the folder (`untrustFrozenHomes`, the runtime's
`untrustFolder`), the harness's own records of each folder a session started in included, so its file does not grow with every home; one
it cannot take back is said, and the removal goes on.

A person sees the home as a step does with `nemia factory home <factory> [<repo>]`, a verb of the client's own: the api serves the home
whole, its files and the digest a run keeps it in the store under (`GET /api/factories/:name/home`, `factoryHomeOf`,
`src/factory/object/factory.verb.ts`, read through the Factory door with `homeFilesOf`), and the client renders it read-only into its own
cache under that digest and starts the person's session there, their repository added beside it and the MCP servers the factory records
given alone, as a step's are, one that needs a Secret left out and said (`apps/cli`, *Own session* in its
glossary). Nothing of the store is written, and the live tree is never handed out to edit.

Each volume has two switches, the person's (`nemia apply -f volume.yaml -n <factory>` (spec.claudeMd, spec.skills),
kept by an add that names none; or one set without giving the volume again, by its stored name, by the board's switches, which PUT the Volume
with the mark it holds and the switches given, decided by `volumeSwitched`
(`contracts/volume-switch.contract.ts`); refused in a proposal as every volume is): `claudeMd`, off by default, loads the volume's
CLAUDE.md files into the sessions that start in the home (Claude Code's `CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD`, one switch for
every added folder, so each other added folder is named in the settings' `claudeMdExcludes`, beside the step's own, which Claude Code
skips, measured in `packages/agent-runtime/docs/harness.md`; a step whose settings are a file, which nothing rewrites, loads no added
folder's at all); and `skills`, on by default, offers the skills of
its `.claude/skills` beside the step's own, read from the step's workspace at filing. A run freezes the switches at start. The
repository's skills and CLAUDE.md files stay code a session may change on its branch, reviewed like any other file: steering a
session cannot write is the home's.

### A factory's MCP servers, remote and local

A factory's record holds MCP servers by name, and an agent's or a step's `mcp:` finds a name there or among the library
servers the factory added, and nowhere else. A remote one
is its address (`type: http` or `sse`, `url`, `headers`, `oauth`). A value of `headers` is plain and served as written, or names a key of one
of the factory's Secrets, whose value is the header whole; an `Authorization` header is never plain (`headerRefusal`, `src/factory/servers/servers.ts`,
proved by `contracts/server-header.contract.ts`). **A local one is a package, never a command alone**: `type: stdio` and
`package`, by the MCP registry's own words (`registryType: npm`, `identifier`, one exact `version`), with `command` where it starts another of
the package's programs than its own, `args` and `env`. A value of `env` is plain and served as written, or names a key of one of the factory's
Secrets (`{ valueFrom: { secretKeyRef: { name, key } } }`), which the engine gives that server's process or connection alone (*The orchestrator's model*, `docs/model.md`, *A
factory's Secrets*). An argument or
an environment value may name two folders, `${WF_STEP_FILES}` and `${WF_WORKSPACE}`, each with an optional `:-default`, put in as each step is
filed, so every harness is handed the same finished text; any other `${…}` is refused as the record is written
(`localServerRefusal`, `src/factory/local-servers/local.ts`, proved by `contracts/local-server.contract.ts`).

- **Nemia installs each package once on the machine**, in `tools/mcp/npm/<hash of identifier@version>` under the store's root. The daemon's keeper
  (`serverPackages`, `src/factory/local-servers/keep.verb.ts`) reads what every factory records or adds from the library and makes the one move
  `serverInstallMove` says (`contracts/server-install.contract.ts`). An install is a task of the engine, walled as a check is, with no
  sign-in: the network is open to it, it writes the one folder it fills, and it runs no install script of the package or of what it depends
  on (`--ignore-scripts`), so a package that builds or downloads something as it is installed starts without it. It fills a folder beside
  the package's place and takes that place by a rename, so a package that is there is whole; the lockfile npm writes stays with it. A failed one
  is tried again after a minute, then longer, up to an hour.
- **A step waits for it.** A step, a retry or a round that names a server whose package is not installed is not filed: the pass says so in
  a note and comes again in seconds (`serversReady`, `src/tick/servers-ready.verb.ts`).
- **A name the factory does not hold** is refused where it is written (`src/workflows/named-servers.verb.ts`): a Workflow, an Agent, a hire, an
  attached workflow, an upgrade, and the proposal that carries them, judged over all its objects together, so a server and the step that
  names it go in one proposal. A server or a library add is taken off only once no step names it (`Conflict`, naming each step). A start is
  refused too, since your own library's workflows are judged by no write. A server taken off under a run already started leaves its next
  step waiting, with a note, until it is recorded again. All of them ask `unheldServers` (`contracts/unheld-servers.contract.ts`).
- **It runs inside the step's wall**, one per session, started and stopped with it; its folder is mounted read-only.
- **No read starts one.** Its state is asked of no harness: a listing shows `status.install` (`installing`, `installed`, `failed`, with
  npm's words, or, for a package with no such program, the record's fix) in place of a state, no step waits on its sign-in, and a sign-in to it is refused.
- **A new version is a new record.** A session already filed keeps the program it was handed; the next one filed gets the new version, once it
  is installed. The keeper removes a package ten minutes after the last record stopped naming it, and not while an unfinished session holds it.
- **At a gate it shows whole**: the package, its program, every argument and environment value, on one line, for a record and for a server
  added from the library alike, and a change of any one of them widens access.
- **A plugin brings its own.** `nemia plugins add` takes a server called through `npx` (`npmCommandOf`, `src/skills/plugin/npm-command.ts`,
  proved by `contracts/npm-command.contract.ts`) into the library at one exact version: the one named, or npm's current one, asked once at
  the install (`serversPinned`, `src/skills/plugin.verb.ts`). Any other server that starts a program is left out with its reason and
  what to do. The install prints each one's package and the names of its environment values, and says that the values are recorded as written.

### What a step reads of the store: `reads:`

A step may read what the store holds by its name, never by a path: a folder its tools reach as they reach the workspace, or a figure
said in its brief:

```md
---
reads: inbox, costs   # what of the store this step reads and never writes, from STORE_READS
---
```

- **`inbox`**, the cards waiting to be started, records of the keyspace rendered as `<name>.md` into the run's `runs/<id>/inbox` each
  time the step is filed (`cardsViewed`). The run files that folder read-only for that step alone — its first filing, a try and a
  round (`readsMounts`, in `filedConfig`) — and a new session's brief names it (`mountsLine`). A harness that reads the disk in its
  sandbox (Codex) is filed no mount. A store whose path no permission rule can name refuses `wf start` of such a step, quoting its
  `reads:` line, before anything is written.
- **`costs`**, what recent runs of its workflow cost. A new session's brief — its first filing, a fresh try, a round of a session not
  continued, never a try or round that continues the last session — says it under *What runs of this workflow cost* (`costsSection`):
  over the newest `RECENT_RUNS` finished runs of the same workflow in the same factory, the run being filed left out, per step the
  median and p90 of what it cost a run, every try and round of it summed, and the median and most of its tries a run; and the same for
  the whole run, over the runs every session of which was measured, with the rounds each loop ran to acceptance. The steps follow the
  newest run's order, then any other met: a step a newer run no longer has still shows while it was measured in the window. The facts
  are `wf stats`'s, read off the rows of the newest finished runs (`costsRead`), never a journal; a figure
  nothing measured is left out, never 0. It mounts nothing. What a run of the workflow should cost is the workflow's to say, in the
  step's note: the package holds no line.

A step without the line reads none of it. Refused at load: a name off `STORE_READS`, one given twice, none, and the key on a remote
agent.

### A factory's instruction: `nemia factory words`

A factory has one instruction: what Nemia is to know about it, in markdown. It is hers: no step of a run is told it. What every agent
hired into the factory is told is another file, the factory's rules (`nemia factory words --rules`, *Five layers*, above). Where the instruction
is kept is a key of the factory's file:

- **By default, `NEMIA.md` in its first repository** — the file is the checkout's, edited with the code it speaks of, and read as it is
  on each request; no file there means no instruction yet.
- **`"instruction": { "path": "docs/factory.md" }`** — another file of that folder, by its path from it. A path that is empty, absolute,
  the folder itself or climbs out of it is refused when it is set (`instructionPathRefusal`); a file that is no regular file, or a link
  that leads out of the folder, does not read, and the read says why (`readInstructionAt`).
- **`"instruction": { "store": true }`** — `$WF_ROOT/factories/<name>/NEMIA.md`, beside the factory's file, for a factory whose
  repository a person would rather not write into.

A factory made from a template reads it in its tree, `NEMIA.md` beside its `RULES.md`. Where the template ships one, the factory has it
from the day it is made, its `${{ settings.<name> }}` written in, and it is the person's from then on. An upgrade merges the template's
later changes into it only where the version the factory stands on shipped one too: otherwise the tree's own is kept as it is, and a tree
with none is given none, with no conflict (`instructionMerged`, `src/factory/upgrade/merge.ts`, proved by
`contracts/instruction-merged.contract.ts`). Once the factory stands on a version that ships one, a later change
of its text, or of a setting written in it, is asked about where the factory kept its own or none. A switch to another template adds none
either, and asks about the one the tree holds. A takeover keeps the factory's own in place of the template's, a file of its repository copied into the tree (`ownInstruction`,
`src/factory/own-instruction.store.ts`).

**`nemia factory words <name>`** says where the instruction is kept and reads it (with the rules); `--path <path>` points it at a file of the folder, `--store`
keeps it in the store, and `--clear-place` drops the key, back to `NEMIA.md`. Each writes the whole file through a hidden file renamed onto
it, keeping every other key, and never moves the words: the store's text stays, unread, while a folder's file is read.
**`nemia factory words <name> --instruction <path>`** (`--instruction -` for stdin) writes the words the store keeps, replacing a link there rather
than writing through it, and `--clear-instruction` removes them; both are refused while the instruction is read from the factory's folder
(`Conflict`, naming the file to edit instead), and blank words are refused (`Invalid`). Every one of these writes, and an upgrade that
changes the tree's `NEMIA.md`, asks for `factory-instruction` (`Forbidden`, `Ungranted`); the rules ask for no more than they did. **`nemia delete factories/<name>`** removes the store's folder
for the factory last, its rules with it (*Deleting a factory*). The default factory has no file, so it keeps no instruction and no rules: the
command refuses it.

The api serves both, with the rules (`GET` and `PUT` on `/api/factories/<name>/words`, a put writing one part: `rules`, `instruction` or `place`, each null to clear it), and the board
shows it on the factory's settings page, linked from its floor: the words of a store's instruction edited there, a folder's file shown as
it reads.

### Proposals: a factory's definitions changed by one action, `nemia propose`

A factory's definitions and wiring — its tree's Workflows, Agents and Skills, its Hires and McpServers, and the Factory's attached
workflows, rules, instruction and settings — change through a Proposal (its store and machine `src/proposal/`, made in `src/propose/`,
approved in `src/approval/` and applied in `src/apply/`, its caller `src/caller/`): the very objects apply takes, each at the
`resourceVersion` it was read at, never what is the person's (volumes, harness settings, cost lines, revisions, template). A Factory's
`settings` are named one by one: each named is set, `null` takes its value off, each left out is kept. They are judged as proposed and
again as applied (`settingsJudged`, `src/factory/settings/judged.verb.ts`), by the declaration of the template or, for a name it has none of, of a
workflow the factory offers (`declarationsOf`): a setting nothing declares, a value of another type, one the setting does not list (its `oneOf`: a string's values, each with what it
means) and one that stops
a workflow from loading are refused, but a held setting nothing declares can be taken off. A write of the whole factory (`PUT
/api/factories/<name>`) judges by the same function each setting it adds, changes or leaves out, and none it leaves as it is. For a
proposal, the steps, agents, programs and hires are filled with the old settings and the new to say what
the change lets through or runs anew. A Workflow is judged by its steps' fences and secrets, and by the code it runs (`workflowPairs`,
`src/propose/workflow-access.ts`): each command of a step (`run`, `check`, `checks`, a condition's script), each machine need's check and
fixes, and each script beside the steps that is added or rewritten widens, and is named; so does a command that reads a setting whose
declared default changes, whether or not the factory holds a value of it. A script is any text file beside the steps that no
step names as its `output:`, `view:` or `gateView:` (`scriptsChanged`, `contracts/scripts-changed.contract.ts`), so one a script imports
counts, and no name or extension is listed; a step's text, a schema, a view and a script taken away do not widen. Any agent of a factory proposes in its own (`mayPropose`); a user
approves outright, where its roles grant it the approval (`create` on `proposals/approve`) and every change the proposal makes and it
holds every rule of each Role and RoleBinding the proposal writes (`escalationOf`, refused `escalates`), as Kubernetes holds
that no one grants what they do not hold, and its own proposal only while it holds `own-proposals`, one that widens access `wider-access`, one
that carries the factory's instruction, or a setting its template writes it from, `factory-instruction` (refused `Ungranted`; *A gate that names a role*); or, at `auto` alone, an agent on the same terms, and under a rule for auto the person confirmed (`approve-proposal`, `nemia policy confirm`, refused where it reaches past the agent's roles:
`proposalRuleReach`), never its own agent's proposal (`proposalApproval`). An approved proposal applies at approval, or at its run's
successful end (`applyAt: run-end`), checked again as it applies (`proposalApply`): an object moved makes it stale, a lapsed approval sends
it back to the person, a run called off drops it, and a failed run, which can be retried, leaves it approved. An apply claims the proposal (`applying`, naming its process as `applyingBy`)
before it writes any object, so a decline, which only a waiting or approved proposal takes, can never leave a proposal declined with its
objects written; a write refused midway leaves it failed, and a pass fails a claim whose process ended, saying what to read. The phase is
moved by one function, `proposalMove` (`src/proposal/machine.ts`), which the Proposal door asks before each write; no program writes
a phase. The tick's proposals pass acts on each approved proposal every pass and settles each claim (`src/apply/pass.verb.ts`). Undo is proposing the objects as they stood before (`status.before`).

**A few lines are proposed as edits.** An object of the body a proposal is made with may carry `edits` in place of its spec, for a
Workflow, an Agent or a Skill: each an `old` text and its `new`, of a step (`step`), of another file of the definition (`file`) or, with
neither, of its page. `objectsWhole` (`src/propose/edited.verb.ts`) makes the whole object of them before anything judges it, on the
texts at the `resourceVersion` given, so the checks, the diff, the widening rule, the approval and the undo see an ordinary object, and
the stored proposal never holds an edit. An `old` must stand in its text once (`textEdited`, `contracts/definition-edit.contract.ts`): one
absent or repeated is refused naming the edit, and so is one that changes nothing the object reads (a comment of the frontmatter, a key no
spec carries). What applies is the spec, so a file whose spec changed is written from it, as for any proposal. **`nemia factory
search`** (`definitionsSearched`, `src/propose/search.verb.ts`) finds the lines to edit: those of the factory's own workflows, agents and
skills, what a proposal can change and no more, each by its object, its step or file, its line and the version an edit carries, never by a
path of the tree. Its patterns are JavaScript's regular expressions, where `nemia repo search` reads git's extended ones, and one that
takes too long to match is refused.

<!-- diagram:proposal:begin — generated, from the repository's root: node -e "import('./packages/agent-orchestrator/src/proposal/machine.ts').then((m) => console.log(m.proposalDiagram()))" -->
```mermaid
stateDiagram-v2
  [*] --> waiting: proposed
  waiting --> approved: approved, by the person, or by an agent its roles let, under a rule
  waiting --> declined: declined by the person
  approved --> declined: declined by the person
  approved --> applying: an apply claimed it
  approved --> stale: an object moved since it was read
  approved --> waiting: an agent's approval lapsed
  approved --> dropped: its run called off
  applying --> applied: applied, every object written
  applying --> failed: a write refused midway
  applying --> failed: the process that claimed it ended
  applied --> [*]
  declined --> [*]
  stale --> [*]
  dropped --> [*]
  failed --> [*]
```
<!-- diagram:proposal:end -->

### Schedules: `nemia apply -f schedule.yaml -n <factory>` and `nemia delete schedules/<workflow> -n <factory>`

A factory can start a workflow it has attached on its own, at each fire of a cron. The schedule sits on the attachment, in the factory's
file, since a run needs a factory and a repository and only the attachment knows both: its run works on the repository the factory's
wiring names for the workflow (`nemia edit factories/<factory>`), else the factory's only one, as a card's does:

```bash
nemia apply -f schedule.yaml -n nemia stats-review --cron "0 9 * * 1" --brief "Read the stats" --tz America/Montreal
nemia delete schedules/stats-review -n nemia
```

```json
{ "schedules": { "stats-review": { "cron": "0 9 * * 1", "brief": "Read the stats", "tz": "America/Montreal", "since": "2026-10-08T12:00:00.000Z" } } }
```

- **The words are cron**, five or six fields, read by Effect's `Cron` in `--tz` (an IANA zone; the machine's without it). A cron or a
  zone it does not read is refused with its reason (`Invalid`), and so are a workflow the factory has not attached, naming the attach, an
  empty `--brief`, and a workflow the wiring places on none of a factory of two or more repositories, naming the attach that places it
  (`scheduleRepoRefusal`). A schedule's `repo` is retired, as a card's `repo:` was: a write that sets one, or changes an old schedule's
  (`--repo`, or the Schedule's `spec.repo`), is refused naming the same attach, and nothing is scheduled; an old schedule's still reads,
  is sent back as it is, and is ignored. A second schedule of the workflow replaces the first.
  `since` is stamped when it is written, so a new schedule starts nothing before its next fire.
- **The daemon starts it, whether or not a binding names Nemia**: a schedule is the tick's machinery, never an agent's. A pass that
  started no queued card, with a run slot free and the store not paused, starts the first schedule due (factories by name, then workflows),
  one a pass, through `startRun`: the start a person's `nemia start --factory` takes, with its refusals, its run slot and the runtime's
  admission. No quota is asked: a start asks none today.
- **Level-triggered.** A schedule is due when its latest fire is later than its `since`, than the fire its newest run was started for, and
  than the fire its kept try settled (`scheduleDue`). Only the latest fire is compared, so a daemon down across three fires starts one run.
  The run carries `scheduled: { factory, workflow, due }` on its record, which is how its last run is read; and the tick keeps its last try
  in its row of the `schedule_tries` table, the tick's to write, so a run removed from the store does not bring its fire back.
- **A refusal waits for the next fire**: a start refused (exit 2: the workflow detached, a step no agent fills) is kept for its fire, said
  once by `nemia up` with the line that fixes it, and not tried again until the next fire; any other failure is tried again on the next
  pass, and said again only when it fails otherwise. `nemia pause` holds scheduled starts as it holds the queue's.
- **Detach refuses a workflow still scheduled**, naming the unschedule, so no schedule outlives its attachment.
- **Where it shows**: `nemia get runs` lists a line per schedule after the runs — its cron, its next fire and its last run, and a kept refusal
  under it; `nemia get schedules -n <factory>` lists them; the api answers them on `GET /api/factories` (`schedules`, each with
  the line that takes it back) and writes them on `PUT` and `DELETE /api/factories/<name>/schedules/<workflow>`; the board shows them,
  read-only, on the factory's settings page, with the line that writes one.

## Nemia, the store's own agent: `nemia status` and `nemia memory`

Nemia watches the factories of the store for the person: a long-lived session, woken by the feed, that brings what waits on them with a
recommendation, recaps what moved, carries their answer back as a `nemia` verb, says on each answer whose decision it was
(`--own`, `--word-of`), and does the rest on her own judgement. She is bound by roles, as any agent is, never a run:

- **`nemia status`** says where she is — her session's phase, each binding that names her (the factory and the role), how to reach her
  session (`claude attach <id>` in a terminal, then her web link once its bridge is up, from a phone too, or why it is not), and what a
  person allowed her at a prompt beyond what is built in.
- **A binding turns her on.** The keeper files her session in `$WF_ROOT/nemia/` while some RoleBinding or ClusterRoleBinding names the agent
  `nemia`, and subscribes it to the feed (the subscription `nemia`, hers alone, scoped to the agent, so a factory with no binding is
  left alone). The person writes it, `nemia apply -f binding.yaml -n <factory>` (the board's *Turn on Nemia* writes one per factory
  chosen), and the last one taken away takes her operating away: the keeper drops her subscription, and she stays for the conversation,
  resting after 15 quiet minutes. A store with no binding at all has her off: nothing upgrades into it. A message in her chat starts her
  bound or not, a new task resuming her last session. A session stopped from outside is not filed again until the person speaks.
- **`edit` lets her act.** She acts in the factory; what waits on the person prompts them: an answer to it — `approve` of a
  gate or of a loop out of rounds, `retry --round`, a `retry` of a step at its gate, on its question, out of rounds or at its cap, any
  `--budget` — is refused her by the roles (`edit` does not answer, and her session works in no factory of its own, so every write of
  hers outside a binding is refused too) and asked of the person by her admission (`nemia admit`, a hook asked before each of her shell
  calls), and so is a write that cannot be undone or changes their settings or a factory (`cancel`, `rm`, `factory add`); the rest — a
  read, `start`, `hold`, `say`, `inbox add`, a retry that waits on no one — is hers. Each command's class in the table decides
  (`class` on its entry, `src/admission/class.ts`), and an Always allow never widens what waits. Her folder is Nemia's own, so the
  keeper gives the harness's trust to it before it files her, in the same beat, and no person runs a command for it; only a write the
  harness's file refuses is said, as `untrusted` on `nemia status`, the board and `nemia doctor`, in words that name what to mend. A beat
  of the keeper that fails any other way is said too: her state reads `unkept`, `nemia status` serves the refusal's words and since when
  as `unkept`, her chat's presence carries them as `whyNot`, and the feed gets one `nemia not kept` line where the failing began
  (`reason: "NemiaUnkept"`); the keeper tries again each beat, and the first beat that keeps her clears it.
- **Her session writes only `memory/`.** The wall holds the rest of `$WF_ROOT/nemia/` read-only to it: her record, her filed
  instruction, and any settings there. Of the rest of the store it gives her nothing: the database, her chat in it, is neither read nor
  written by a file of hers (`test/walled-grants.boundary.test.ts`). What she drafts goes in `memory/drafts/`.
- **An Always allow is kept by the keeper**, never by her session: it holds at once in the session it was given in, and the keeper writes
  its rules to `$WF_ROOT/nemia/allows.json` (`{ "allow": [...] }`, a rule a line), which each later session of hers is filed with. To take
  one back, delete its line and keep the file valid JSON (no comma after the last rule): one that does not read allows nothing, and the
  next Always allow moves it aside to `allows.unread-<n>.json` beside it, never over it, and says so in `nemia daemon log`. A rule with a
  parenthesis inside its own holds for its session alone, since no session can be filed with it. Rules an older Nemia kept in
  `.claude/settings.local.json` are not read: she asks once more.
- **Look at a `.claude/settings.json` or a `CLAUDE.md` in her folder.** Nemia writes neither, and leaves one that is there, since it
  cannot tell who wrote it; her session reads both. Before the wall held her folder her session could write them, so delete what you did
  not write.
- **`admin` lets her answer too.** It is `edit` with one difference: an answer the person's confirmed list allows in the run's
  current state is let through unasked, since the roles grant her the answer; anything else asks, as under `edit`. A rule names the
  answer (`approve`, `retry`), the steps it holds at, a dollar line the run's spend stays under (`under`), and its
  conditions over the run's state: `recommends` (the step signed `done`, and each question it asks carries a recommendation),
  `checked` (its check exited 0: a step with no check does not meet it), `accepted` (no loop asks for another round, and none was
  accepted by a person over what it found), `withinBudget` (no step past its budget) and `nothingOpen` (no question, nothing the
  closeout needs, and no other step waiting on a person). The builtin
  rule, "decide when all agree", approves when all five hold; it is in force until the person confirms a list, which replaces it,
  seeded with it, marked Default. **`nemia policy <agent>`** reads the list in force, the agent's proposal and the custom instruction;
  **`nemia policy propose <agent> --file <path>|-`** writes what the agent proposes from the custom instruction, its rules in words
  generated from their fields and the words the machinery cannot hold kept as guidance; **`nemia policy confirm <agent> <id> --words
  '<words>'`** and **`nemia policy rm <agent> <id>`** are the person's, on the board's Settings, and asked of them every time an agent
  calls them. **`nemia policy reach <agent> (--factory <name> | --run <runId>)`** reads which steps at their gate the rules in force
  could ever approve unasked: a step with no check never
  passed one, so a rule needing one never reaches it. It says why each other rule misses, of a run what keeps a rule now, and
  suggests, for each step no rule reaches, the rule asking all that can hold there, in the words a confirm checks. `nemia auto …`, the group's former name, still runs as `nemia policy …`, with a hint on stderr naming it, and admission
  reads it as the new name; the store's folder `auto/` keeps its name, so no confirmed rule is orphaned. A confirm carries the rule's words as the person read them, and is refused (`Conflict`), writing nothing, once the rule
  under that id reads otherwise. A rule nobody confirmed allows nothing, a try that raises a step's cap is always asked, and a list that
  does not read allows nothing. At the api the roles alone decide; the rules are the gate beside them.
  Roles say what she can do; what she should decide is the factory's word, `Involvement:` in its instruction, whose table is in her own
  (`nemia/agents/nemia.md`, *Who decides*). The word is guidance: no check reads it, and it grants nothing.
- **`nemia memory [<fact>]`** reads what she keeps, one fact a file in `$WF_ROOT/nemia/memory/`. She alone writes it: to prune it, ask
  her.

What she is is built into this package's `nemia/` folder, a plugin: her instruction (`agents/nemia.md`, with her fence), her skills, and
the store's MCP port as its server (`.mcp.json`), so a coding agent that installs it is the same Nemia from outside. The person's own words
for her are their custom instruction (`$WF_ROOT/custom-instructions/nemia.md`, written with `nemia agents custom nemia` or on the
board's Settings, though no place names her), read as her session is filed; a write or a clear while she is kept is told to her open
session at the keeper's next beat, through the runtime's `say`, with no restart, then recorded in her filed instruction. A change to the plugin itself (her instruction, her skills) cannot be said that way: the keeper
notices that her open session was filed with another definition than the one shipped (a fingerprint of the plugin folder, kept in
`session.json`), and once nothing waits on her (idle, no message or answer owed, no question open) rolls it: her task is stopped as a
rest stops it and, where she is wanted, filed again continuing her conversation (`resumeFrom`) with the new definition. `nemia status`,
the board's Nemia page and the feed (`definition behind`, then `definition current`) say it while her session runs the older one; a
factory's rules are its instruction (above), which she reads before acting in it. Her session is listed that plugin's skills alone (`enabledSkills`, `herSkills`), and none of the skills of a factory's folder mounted for her to read, none of Claude Code's bundled ones and none from `~/.claude/skills`; a harness that cannot close a session's skills refuses her filing. Her machine and what was built: `docs/features.md`, *Nemia, bound by roles*.

Her chat, `src/chat/`, keeps only what nobody else holds, as rows of the store's database: a row of `chat_lines` for each line, by the
chat and the part it is of (`ChatPart`) — the words written to her (`outbox`), the turns the person stopped and their answers, written by
the api's routes; the keeper's copies of her asks and its marks of what it delivered, what it carried and what became of each call — and
the person's read mark, the chat's row of `chat_reads` (`chatRead`). `readChat` reads all of it in one query. A release before kept them in
files under `$WF_ROOT/nemia/chat/`, made rows once as the store is first opened. An outbox
entry says who wrote it (`from`, a `Speaker`): the caller the send's token says (`stepSpeaker`), the person under any token of theirs,
the board's cookie included, over plain http as over https, or an agent under its own name, by its session's token or a standing one
minted for it; a line with none is the person's. A send whose `from` names an agent is refused (`Invalid`, `fromRefusal`, naming
`nemia token add <name> --user <user>`), and an agent under a name no agent speaks under (`Invalid`, `speakerRefusal`). The rest is
projected on every read (`projectChat`): her words and her tool calls from her transcripts, attempt by attempt with a line between them, and what was said to
her from the runtime's `said`, the entry's where a mark claims it — the person's message, or a `peer`'s under its name — else the
keeper's quiet marker. The keeper delivers while she is kept and her session live, framed by who wrote it (`framedFor`: the person's as
they always were, an agent's under its name and never as the person's), and before it says it looks for the same words said since and
unclaimed, so a restart between the say and the mark never says them twice.

## How much runs at once: `WF_MAX_CONCURRENT` and `WF_MAX_RUNS`

Two ceilings, both read from the environment the store's daemon runs in — the api's process or `wf up` — through Effect's `Config` (`src/config/config.store.ts`), and both said in
words when it starts:

```text
$ WF_MAX_CONCURRENT=4 WF_MAX_RUNS=2 wf up
up — every 4000ms, ^C to stop
   sessions at work per pool: at most 4 at once — claude, codex, checks each a pool, programs under none (WF_MAX_CONCURRENT)
   runs in flight: at most 2 at once — a run with nothing filed waits for a slot, oldest first (WF_MAX_RUNS)
```

- **`WF_MAX_CONCURRENT`, 2 unless set, counts sessions at work, not runs.** It is the tick's own ceiling, per pool, and the only one (thin runtime stage 4c;
  the engine's `maxConcurrent` until part 1, retired from the engine in part 2, which now refuses it): `claude` has one; `codex` has its
  own; and a step's check runs on the `check` harness, a pool of its own, so a suite never waits behind a session (`POOLS` in
  `src/cap/cap.ts`); a factory's programs, which never end, are in a pool with no ceiling (`PROGRAM_HARNESS`), counted by memory alone. Both steps of `dev` are on `claude`, so one run's review competes with another run's implement for the same slots.
  A task holds a slot while its session works, while it is starting, and once it is admitted until it starts; a session its harness lists
  `blocked` holds none, since it makes no API calls, and one held open for an answer none (`holdsSlot`).
- **The tick admits; the engine starts.** Every task the run files is filed `queued` (`src/runtime-client.ts`), and the engine starts
  none of it until it is admitted. The engine keeps no ceiling, pools or order of its own: it starts what it is given, and its `running`
  counts sessions at work per harness, not per pool. After the engine's pass, the tick takes the views that pass built off its one look at each harness
  (`TickReport.views`), works out what each pool has room for (`toAdmit`), and admits those (`admit`); the engine starts them on its
  **next** pass. So a new filing, and a slot freed by a session that ended, starts one pass — about 4 s — later than when the engine
  admitted and started in one pass. Admission asks no harness anything of its own: one pass makes one `claude agents` call for it
  (`test/pool.test.ts` counts them). A task filed past the ceiling waits, `pending`, and the timeline counts the wait as queued, as before.
- **A run in flight keeps its momentum.** A waiting task goes before another in its pool by momentum, then by the earlier filing, then by
  the lower id. Every filing after a run's first steps — a step after another, a try, a round, a check — has momentum (`MOMENTUM`,
  `stepMomentum`), and a run's first steps none, so a run's next step waiting for a slot goes before a newer run's first step. It is read
  off the run records on each pass (`momentumOf`), not carried on the filing; a task no run names — a store edited by hand, a run removed
  while its task waited — has none. Nothing running is stopped for it, and `WF_MAX_RUNS` and the queue are unchanged.
- **A restarted daemon starts nothing it has not admitted.** A store written before stage 4c has filings with no `queued` key, which the
  engine reads as queued, so `wf up` restarted onto it counts what is at work first and admits the rest in the order above, the way the
  engine did before it: at the default of 2, two sessions at work fill `claude`'s pool and no claude task is admitted until one ends, while
  `codex` and `check` fill their own. Its first pass admits and its second starts (`test/restart.test.ts`). An engine from before stage 4c,
  run on a store this one wrote, reads each task as it did. A filing from before carries a `priority` the engine now folds unread:
  momentum is read off the run records, so nothing is lost. A `wf up` started before part 2 keeps its engine, and its
  `maxConcurrent: Infinity`, until it is restarted; restarted, it builds its engine with no ceiling, and a tree only half merged —
  a client that still passes `maxConcurrent` to an engine that refuses it — fails where the engine is built, exit 2, rather than
  running with a ceiling nobody keeps.
- **`WF_MAX_CONCURRENT` is a whole number from 1**; unset, empty or blank, it is 2. Anything else — `0`, `-3`, `1.5`, `two` — is refused
  by name, exit 2, by `wf up` before it takes the store, and by `wf tick` (`maxConcurrent`).
- **`WF_MAX_RUNS`, unset or 0 for no cap, counts runs in flight.** A run is in flight while a task of it — a step's or a check's — is filed
  and not settled, or while it has started and the tick files something of it on the pass: a run between two steps is still in flight. One
  that waits on a person, or has finished, is not; one called off is, until the engine has stopped what it had in flight. A run with nothing
  filed files its roots only while fewer runs than the cap are in flight (`runAdmitted`, pure, beside `runReady`). Anything else is refused by
  name, exit 2, by `wf up`, `wf tick` and `wf get runs` (`maxRuns`): read as no cap, `WF_MAX_RUNS=two` would lift the cap it was set to hold.
- **A pass admits serially, oldest first, and carries nothing.** The tick advances every run that has started first — the cap never holds
  one — and counts those in flight once each pass is done. Then it takes the runs with nothing filed by `createdAt` (`admissionOrder`), each
  judged against the count so far and counted, once it has filed, for the next — as the tick admits its tasks. The next pass counts again,
  so a run finishing, or called off and stopped, frees its slot on the pass that sees it.
- **A run of a one-step workflow that says `slot: none` is not counted, and never waits.** It is a session that watches the runs the
  cap holds — the supervisor, above — so it files its step at a full cap, counts against nothing and holds nobody behind it
  (`takesNoSlot`, read by `slotNeed`, `runAdmitted` and the pass's count). It takes a session slot like every session. A queued inbox
  card of such a workflow still waits for a free slot to be started, since the queue starts one card a pass whatever it is.
- **A run waiting on `--after` counts only once it is filed.** Until its parents land it wants no slot, and a run started after it takes one;
  once they have, it waits for a slot in `createdAt` order like any other.
- **`wf get runs` says it on the roots**, where `waiting` would be: `waiting for a run slot (2 of 2 in flight)`, judged over the whole store as the
  next pass would judge it (`heldRuns`). `wf tick` puts it on the run's line, `wf decide` says it and nothing else, and the first pass that
  holds a run writes when on its record (`slotHeldAt`) and says so once.
- **`wf get runs` and `wf decide` judge by the cap the last pass ran with, not their own shell's.** `WF_MAX_RUNS=2 wf up` sets the cap on the daemon
  alone, so every pass writes the ceilings it ran with to the row of `pass_ceilings`, when they change, and `wf get runs` and `wf decide` read the cap
  there. Only before any pass has written it do they read their own `WF_MAX_RUNS`.
- **The wait is on the timeline.** A run the cap held counts `createdAt` → its first filing as queued — from the pass that first held it, on a
  run that waited on runs — on a `run slot` row of its own, and in the run's `queued`: `still waiting` while nothing is filed, `not known`
  where no view of its tasks says when its first one was filed. A run the cap never held has no such row.

### Cards that start themselves: `wf inbox queue`

```text
$ wf inbox queue cache-the-engine-s-views-bet-9prl
cache-the-engine-s-views-bet-9prl  queued at 2026-09-16T10:00:00.000Z, 1 of 1  workflow: dev  factory: myapp
the tick starts it on its own once its turn comes and a run slot is free — take it back with wf inbox queue cache-the-engine-s-views-bet-9prl --off
$ wf up
up — every 4000ms, ^C to stop
   sessions at work per pool: at most 2 at once — claude, codex, checks each a pool, programs under none (WF_MAX_CONCURRENT)
   runs in flight: no cap (WF_MAX_RUNS)
10:00:04  started cache-the-engine-s-views-bet-9prl as cache-the-engine-s-views-bet-k2q9
10:00:09  cache-the-engine-s-views-bet-k2q9  filed implement
```

- **`wf inbox queue <name>` marks a card to start on its own.** It writes `queued:` on the card, the ISO time it was queued,
  which orders the queue; `--workflow <w>` writes `workflow:` too. `wf inbox queue <name> --off` takes the mark back, and
  `wf delete cards/<name>` drops the card. The card's file is written whole, through a hidden file renamed over it, so a pass never reads
  half a card — and its modified time is set back to what it was, since a card has no filing time of its own but that time, and a
  board that orders its cards by it would put a card queued at the top of the list. A queue is no edit of the idea.
- **Each pass, after every run has been advanced, the tick starts the oldest queued card** while a run slot is free — always,
  with no cap. By `queued:`, then by name (`queueOrder`), through `startFromInbox`, the start any card has: its `workflow:`,
  its `factory:`, and the repository its factory's wiring names for its workflow; a card of the default factory, the
  repository `wf up` runs in, as `wf start` takes `.` (`queueRepo`). Its base is its base branch as it is at that
  moment, and its brief is frozen then. One card a pass: its run has nothing filed, and the next pass counts it against the cap
  before another card is started. `--after` stays for cards that depend on one another.
- **Started, the card stays in the inbox**, listed as started, its `queued:` line taken off, and `wf up` and `wf tick` log
  `started <card> as <runId>`. A line that cannot be taken off is said on that log line; the card's record keeps it out of the
  queue all the same (`queueOrder` leaves out a `started` card), and neither a pass nor a person starts it again.
- **A start the package refuses is written down, not tried again.** The workflow gone, the repository gone, whatever
  `startFromInbox` refuses by name (exit 2): `wf up`'s line names it, `wf get cards` says `not started at <time>: <why>` beside
  the card's place, and the card is left as it is. The tick keeps the refusal, a `MissedStart`, in the card's row of the `card_tries` table, with the card's
  text and the repository it was tried on, and passes over the card while both are the same: one try, no hot loop, and the card
  behind it has its turn. Edit the card, or take it back and queue it again — or attach its workflow with the repository it
  works on, or, for a card of the default factory, run `wf up` in another repository — and the next pass tries it again.
- **A start that fails otherwise is tried again.** Git failing on the repository, a file that cannot be read: no verdict on the
  card, so the next pass tries it again, where it keeps its place and the card behind it waits. `wf up` says it once, and again
  only if it fails differently — once by each `wf up`, which goes by what it has said itself rather than by what the pass before it
  wrote down, since that pass may have been another daemon, on a terminal that is gone; `wf get cards` says `failed at <time>: <why>`. Git's own stderr is not the daemon's: it is read off the
  failure and said in that one line, so a repository with no git in it does not print `fatal: not a git repository` on every
  pass. A queued card that no longer reads as a card keeps its place all the same: `wf get cards` lists why beside `queued 1 of 2`,
  the tick tries it and names the refusal, and `--off` takes it back.
- **Refused by name**, exit 2, before anything is written: a name with no card, naming the cards there are; a card with no
  `workflow:` and no `--workflow` — `--workflow <w>` writes both; a `--workflow` that is a path, not a workflow's name, or that the
  card's factory does not attach, naming the attach; a card already queued, with its place, and `--off` to take it
  back first; a card a run was started from; a card that names no factory, or `default`, as its start would be refused
  (`queueFactoryRefusal`): the line says `factory: <name>` to write on the card and the factories there are; and `--off` beside
  `--workflow`. `--off` on a card not queued says so, exit 0, and is never refused for a factory: a card queued before this rule,
  or by hand, leaves the queue, and the tick refuses its start until then.

## A task the runtime cannot move: `stalled`

The runtime moves a task only along an edge of its lifecycle (`packages/agent-runtime/README.md`), and an event it has no edge
for is refused: nothing is done to the task, and it is asked again on every pass. The shipped machine has an edge for every move a
pass makes, so a refusal means the runtime has met a state its machine does not know — a bug to report, never a step's fault. It is
not quiet: the runtime's pass reports each (`TickReport.refused`), and `wf up` logs it, stamped beside its other lines, once while it
lasts and again if it clears and comes back (`refusalLines`), rather than every 4 s:

```text
14:02:11  add-a-flag-k2q9-implement  stalled: its lifecycle has no edge from working on SESSION_LIVE, so nothing is done; it is asked again each pass
```

`wf tick` prints every refusal of its one pass. Nothing is observed for it that the pass did not already observe, and a settled
task is never refused, however many passes read it.

## A machine's needs: what a run waits on before its first session

A workflow declares the machine needs it has in its WORKFLOW.md's frontmatter (`needs:`, which a template's page holds the same way,
rendered there), and a builtin place declares its own (`PlaceDeclared.needs`: the git place's `git-identity`). A need is a shell
`check`, exit 0 met, any other exit missing, no answer in its time `unknown`; its `fixes`, each a command, the answers it `asks`
(given to it as `NEMIA_ANSWER_<NAME>`) and the pattern of a `code` its output shows; and `fills`, a place need whose fixes its own go
before. The daemon runs the declared checks on a sweep beside its passes (`src/needs/sweep.verb.ts`): the builtin places', and those
of a factory's workflows only where its places are trusted (`trustedOf`), an untrusted factory's needs read unknown, naming `nemia
factory trust <factory>`; each with the tools folder's
`bin` first on PATH and `NEMIA_TOOLS` set, a workflow's check told its folders (`WF_WORKFLOW_FILES`, `WF_CARRIED_FILES`) and its
factory (`WF_FACTORY`, as Kubernetes' Downward API tells a container its namespace), so a check can ask the api of its own factory's
objects (`nemia get mcpservers/<name> -n "$WF_FACTORY"`), and every pass hands each run its reading: a run that has filed nothing waits while a need
reads missing (`needsHolding`, `contracts/needs.contract.ts`), listed `waiting on <need>: <fix>`, takes no slot, and its first step is
filed on the pass after the need reads met. A run that has filed a step is held by one need alone, the wall's.

**The wall.** Every session runs inside a wall, which keeps it to the folders it was given. Whether this machine can make one is the need
`wall`, read from the runtime (`Engine.wall`) and never by a second check. While it reads missing no session of any run starts: a run not
begun files nothing, and one begun keeps its status, lets a session at work finish, and waits at its next step (`NeedRead.everySession`).
Installing what it names is seen within ten seconds, with no restart. A person may instead let every session of the store run with no wall:
`nemia bare allow [--why "<words>"]`, taken back by `nemia bare off`, and `nemia bare` says how the machine stands (`GET /api/wall`, `PUT`
and `DELETE /api/wall/bare`). The word is `bare.json` at the store's root (`src/wall/bare.store.ts`), read at each pass and each start; a
file that does not read allows nothing. Only a person writes it: `admin` alone by role, and an agent's session is refused `PersonOnly`
whatever its roles. The daemon warns in its log while sessions may run bare. A fix, an upgrade and a factory's program still start (`machine` and
`program` tasks, on the host: `HARNESSES`), since they are how a person gets out. A machine that can wall always walls, allowed or not.

`nemia doctor` reads every piece the machine needs before a factory's first run, each with its fix, and `nemia doctor fix <need>`
starts one: filed on the runtime as a `machine` task, on the host, its output followed to its end. A workflow's fix runs only where its factory's
places are trusted (`fixRefusal`, `nemia factory trust <factory>`). A fix installs into the tools folder, `<WF_ROOT>/tools`, which the
daemon puts first on its own PATH as it starts, the places' `toolsPath` folders after it and the daemon's own Node's folder last, with
the places' `toolsEnv` set under it.

A fix says its kind (objects' `FIX_KINDS`): one the server runs (`puts`, a fix that says none); one a person types on the server
(`typed`), offered not startable and refused `Invalid` by `startFix`, naming its command, since it asks for what a task cannot read, a
code pasted back; and one that takes a met need away (`removes`), offered on a met piece alone and refused `Conflict` while an unfinished
run needs it (`runsHoldingRemoval`, `contracts/harness-needs.contract.ts`), naming `nemia cancel <run>` for each.

**A harness is two needs** its runtime adapter declares (`HarnessDeclaration.needs`, `harnessNeedsOf` in `src/needs/harness.ts`):
`<harness>`, its program installed at the version the release was tested with into `<tools>/harnesses/<harness>/<pin>` and linked into
the tools folder's `bin` (the install, then its removal), and `<harness>-sign-in`, its sign-in. A run needs the harnesses its frozen
steps run a session on (`harnessesOfRun`), the default where a step names none, so a template that wants Codex says nothing beyond its
`harness:` lines. The default harness's sign-in check runs with the token the store keeps. The read says a harness at its pin `tested`,
any other version `untested` (it still runs), and none `unread` (`harnessVersionWord`). The engine is told the tools folder's `bin` as
`harnessBin`, which the runtime looks in first at every spawn, so a harness activated after the daemon started is run.

**A repository need** (`scope: repository`) is checked and fixed in each trusted factory's repository, read per factory in the area
`repository` and fixed with `nemia doctor fix <need> --factory <factory>`: the git place's `repository-toolchain`, whose check is
mise's `mise install --dry-run-code` and whose fix is `mise install`, beside its machine need `mise`. A repository says its tools in
mise's own file (`.tool-versions`, `mise.toml`); one where mise reads none is met, and says so. A workflow's own need may say it too:
its check and its fix then run in its factory's first repository, still told the workflow's folders (`WF_WORKFLOW_FILES`,
`WF_CARRIED_FILES`), and a run's in the run's repository (`ownCheckOf`); read under its workflow and fixed with `--factory <factory>
--workflow <workflow>` as any of the workflow's needs, and unmet, saying why, where there is no repository. A workflow's need that says
no scope runs in the store's folder.

**The carry.** `nemia doctor carry` installs, at this release's pins, each harness the tools folder holds activated and each a release
of the store carries in its own tree (`upgradeCarries`, `src/release/carry.ts`). `nemia upgrade` runs the new release's before it
switches, a carry that fails refusing the upgrade with nothing switched; and the daemon, at its start, adopts the Claude Code an older
release carried into the tools folder where it holds none (`adoptBundled`), then files each carried install as a fix.
Last, on a machine that cannot wall with nobody having allowed bare, the carry is refused once (`carryVerdict`), in one line that names
what to install and, to go on with no wall, `nemia pause`, the upgrade, `nemia bare allow` and `nemia resume` in that order; the same upgrade
typed again goes on (`wall-warned.json` is the mark).

**The tools folder's `nemia`.** On an install, `<tools>/bin/nemia` is a link to `releases/current/bin/nemia`
(`src/release/nemia-link.store.ts`), so the `nemia` run outside the wall, where the tools folder is first on the PATH,
follows every switch of the pointer. A walled session is given the folder of the release its daemon runs and not the pointer, so
the link names nothing there: the daemon puts that release's own `bin/` next on its PATH (`toolsOnPath`), and the session's `nemia` runs
from it, the same one for the session's whole life, whatever the pointer names since. The installer makes it, `nemia doctor carry` makes it where it is not (`linkNemia`), so a
store installed before it gets it at its next upgrade, and the read's `tools` piece, on a process that runs an archive's release, reads
it missing where it is not, offering `nemia doctor fix tools`, the store's own need (`toolsNeed`). A store with no pointer, which a
checkout runs, gets none: its person has their own `nemia`.

## One daemon per store: `daemon.json`

The tick keeps one writer per file, and two ticks are two writers. So the store's daemon takes the store for itself, through a file of its
own, `$WF_ROOT/daemon.json`, which it alone writes. The daemon is the api's process (`npm start` in `apps/api`), which answers the board's
`/api` as it ticks (the board itself is the web's server, which proxies to it), or `wf up` on a machine that serves none: both run `up` (`src/daemon/up.verb.ts`), which takes the store before anything else,
and the file names which one holds it (`by`, `"api"` or `"up"`; a file written before, with none or `"wf up"`, reads as `up`) and where an api serves (`url`, written
once it listens). An api started with `--no-tick` answers on 8788, behind the vite dev server, and takes nothing: it ticks no store, so a run filed on it
moves on the daemon's next pass.

```json
{ "pid": 51234, "startedAt": "2026-09-22T10:00:00.000Z", "startedMono": { "boot": "446eb266-…", "ms": 9120004 }, "cwd": "/home/me/repo", "every": 4000, "passedAt": "2026-09-22T10:41:07.311Z", "passedMono": { "boot": "446eb266-…", "ms": 11587315 }, "beatAt": "2026-09-22T10:41:09.002Z", "beatMono": { "boot": "446eb266-…", "ms": 11589006 }, "procStart": 1627402 }
```

`pid` is the node process that ticks, `every` its interval, `passedAt` when its last pass completed (`null` before the first), `beatAt`
when its timer last wrote the file, and `procStart` when its process started (clock ticks since boot, `/proc/<pid>/stat`), which with the
pid names the process: a pid reused after the daemon died without a word names another process, and holds nothing. Beside each of its
start, its pass and its beat, `startedMono`, `passedMono` and `beatMono` are the machine's monotonic clock at the same moment, in whole
milliseconds under the boot's id (`/proc/sys/kernel/random/boot_id`), written with their stamp or left out where the machine does not say
its boot (`instantNow` in `src/daemon/daemon.store.ts`). It is written as the store is taken, after every pass, on a beat of its interval whatever the pass is
doing, and once more as the daemon stops on a signal or a failure, with `stoppedAt` — always through a hidden file renamed over it, so a
reader never reads half of it. Where the store stands is judged purely (`daemonStanding` in `src/daemon/daemon.ts`): no file, a file that does
not read, a holder that `stopped`, one whose process is `gone` (`kill(pid, 0)` fails, or the pid's start is not `procStart`), one alive that has been silent for a long while
(`stalled`), or one `ticking`. The interval is a whole number of milliseconds from 1 to 2147483647 and anything else is refused, exit 2,
before the store is taken: `wf up -5` would write an interval the file does not read back, and a holder that does not read holds nothing.

The lease also names what the daemon's own engine holds, `serves` (`holder` before, read as `serves`): the cards it serves on its port, by the harness each is for, written
right after it took the lease and held its engine (`heldServes`), by that process, which is the one writer of the file — the api's url and
the holder's cards are both facts of the process that holds it. Another process on this store reads them (`servesOnStore`) to follow one
of those sessions live over that port rather than off the files, and reads them afresh at every follow: a holder's port is ephemeral, and
a process that read it once would dial a dead port after any restart. Nothing is answered for a lease that stopped, whose process is gone
or that has gone silent — there is no port to dial — nor for a lease the asking process itself holds, which would be a viewer dialling
itself.

Nothing secret is on the lease. The bearer token that port asks for is the holder engine's own, kept 0600 in the runtime's store, and a
viewer asks the runtime for it at the moment it dials (`holderTokenOf`); it is on no line of a log, in no answer of the api, and on no
screen of the board.

- **A second daemon is refused by name, exit 2, while the store is ticked**, both ways round — an api while a `wf up` ticks, a `wf up`
  while an api does, and either while one of its own kind does — naming the pid, where and since when it ticks, its last pass,
  and how to stop it: `kill <pid>`, that pid, which is the node process and not an `npm exec` wrapper around it (killing the wrapper can
  leave the child ticking, reparented to init). Anything else is taken over, and the daemon says from whom when it was not a clean stop:
  `took ~/.agent-workflows over from pid 51234, whose process is gone`.
- **Stale is ten of the holder's own intervals of silence, never under fifteen minutes** (`staleAfterMs`), measured from the latest of its
  start, its last pass and its beat, each measured with `elapsedMs`: on the monotonic clock when the stamp and now carry readings of one boot,
  so a wall clock stepped forward never makes a live daemon stalled, nor one stepped back a silent one live; on the wall clock across a boot,
  or for a stamp with no reading. The ages a person reads — `last pass 3s ago`, `stopped 2m ago` — are on the wall clock, said and never
  decided on. A pass has no bound — it files every ready step of every run, each perhaps behind a worktree to cut — so
  the pass alone cannot say the daemon is alive; the beat, on a timer, is written while the pass awaits. What silences it
  is the event loop held by synchronous work, or the process stopped (`^Z`); the floor leaves those room, and at the default 4000 ms it
  decides. A daemon taken over while it lives — stalled — reads the file at the start of its next pass, finds another pid in it, and stops
  rather than be a second writer. A pass that awaits for ever keeps beating, and holds the store until it is killed: `wf get runs` says so —
  `last pass 40m00s ago (…), a pass under way since — alive 3s ago (…)` — rather than letting a second daemon in beside it.
- **A command that files work starts the daemon where none ticks** (`ticks` in the command table, `ensureDaemon` in
  `src/demand/demand.verb.ts`): the store's login service if one is installed, else the daemon it would run, detached, into
  `$WF_ROOT/daemon.log`, waited for up to 60 s and named in one line with `kill <pid>`. It has the service's environment, not the shell's:
  `PORT`, `WF_MAX_CONCURRENT`, `WF_MAX_RUNS` and `OTEL_EXPORTER_OTLP_ENDPOINT` come from `nemia service install --env`. A daemon that ticks is
  left alone; `NEMIA_DAEMON_START=off` starts none, and says so.
- **The daemon's log is read by the page, however the daemon was started** (`nemia daemon log`, the port's `daemon_log`, `GET
  /api/daemon/log`; `daemonLog`, `src/daemon/log.verb.ts`): its last lines, 200 unless `limit` says otherwise and 2,000 at most
  (`DAEMON_LOG_PAGE`), out of 256 KiB at most. The process that answers is the daemon, so it finds the log by its own output and never by
  what is installed (`daemonLogPlace`, proved by `contracts/daemon-log-place.contract.ts`): systemd's journal where `JOURNAL_STREAM` is the
  identity of its stdout or stderr, read by `journalctl` under the unit its cgroup names and stopped once the page is full; else the file its
  stdout is, the store's `daemon.log` or the one launchd writes among them, read by the runtime's `filePage`. A page gives the position of the
  lines before it and of those to come: the place's digest, then the file's byte or the journal's own cursor, so one kept after the log moved
  is refused (`daemonLogAsked`, `contracts/daemon-log-asked.contract.ts`), and so is one past the end of a file emptied in place; a file emptied
  and already grown past the position again cannot be told apart, and is read from that byte. A daemon that prints to a terminal or a pipe has no
  log to read, nor, on macOS, which does not say what file a stdout is, one that prints to a file other than those two, and an api beside another daemon
  names that daemon instead. The log shows every factory's work, so `daemon/log` is an access resource: `admin` reads it, and `view` and `edit` do not.
- **`nemia service restart` restarts the service's daemon gracefully** (`src/service/restart.verb.ts`), as `nemia service install
  --take-over` and `nemia upgrade` take a daemon over (`takeOver`, `src/service/takeover.verb.ts`): it pauses the store unless a person's
  pause stands, waits up to the timeout for the calls in flight of the daemon's own sessions, sends SIGTERM to the pid it confirmed,
  starts the unit once the system says the unit no longer runs that pid (`unitRunning`, read from `systemctl --user show`'s `MainPID`
  or `launchctl print`'s `pid`: the daemon lets the lease go before its process exits, and systemd answers a start of a unit still
  active as done and does nothing), and resumes the store once the new daemon has completed its first pass — never on a daemon that
  only ticks. It waits
  on no check: each runs on its worker through the restart, and the new daemon reads its result. The
  pause it puts and the drain it holds the sessions by each name the process that put them, so a restart killed while it waits leaves
  neither standing past the daemon's next pass (`liftLapsedPause`, `putDrain`). A new daemon that stops before that pass, or a lease that does
  not come back, is refused (exit 2) naming the service's log and `nemia service status`, the store left paused; where the unit then runs
  no process, the refusal says it is not running and names the command that starts it (`systemctl --user start <unit>`), never "was
  started", and a start the system refuses carries its first line. A daemon started by hand
  is not the service's to start again: it is named with `nemia service install --take-over <pid>`, whether a service is installed or
  not; where nothing ticks, the service is started and waited for the same way, and a person's pause is left standing and said.
- **`wf tick` by hand is refused the same way while a daemon ticks**, with no force: the daemon runs the same pass within its interval,
  and every case a hand tick helps in — the daemon stopped, gone or stalled — already passes. A hand tick never writes the file.
- **Two starts on an empty store cannot both win**: the file is claimed with a link, which fails when it appeared in between, and the
  loser judges again. Two takeovers of one stale file both rename; the loser finds out at its first pass.
- **`wf get runs` ends on a line saying whether a daemon ticks and when it last passed**: `wf up: ticking, pid 51234, every 4000ms — last pass
  3s ago (…)` or `api: ticking, pid 51234 at http://127.0.0.1:8787, …`, or `stalled`, `none ticking — pid 51234 is gone`, `stopped`, and `none has held this store` — so a run `waiting` is told
  apart from a store nothing ticks.
- **Liveness is this host's.** A store on a shared disk ticked from another machine reads as gone here. A pid reused after a daemon was
  killed with `-9` is another process's, told by its start, and the store is taken over at once. Where the start cannot be compared — no
  `/proc`, or a file with no `procStart` — a live pid still holds, since two writers are the worse mistake, but no line hands it over as a
  pid to kill as it stands: it is said unconfirmed, with `ps -p <pid> -o lstart=,args=` to check it first. A daemon resumed from `^Z`
  after it was taken over finishes the pass it was in before it reads the file again.

## What the daemon says: its lines, and OTLP — `OTEL_EXPORTER_OTLP_ENDPOINT`

The daemon says each pass through Effect's log (`logPass` in `src/daemon/up.verb.ts`), and its process chooses where that goes, with one
layer it provides around `up` (`telemetryLayer`, `src/telemetry/telemetry.store.ts`): `nemia up` in `src/cli/main.ts`, and the api's
process in `apps/api/src/main.ts`. So the api's daemon, silent before, now prints the lines `nemia up` prints: a summary when one is due,
a line when something changed, each stamped `08:09:10  …` — Info on stdout, a warning or worse on stderr. A line about a run is annotated
with its `run`, and one about a step with its `step` too; the runtime's journal says each append at Debug, with its `task`, `kind` and
`attempt`, which the lines leave out.

- **`OTEL_EXPORTER_OTLP_ENDPOINT`** — unset or blank, nothing leaves the process. Set, as `http://localhost:4318`, the daemon also exports
  its spans, its logs and its metrics over OTLP/HTTP as JSON, to `<endpoint>/v1/traces`, `<endpoint>/v1/logs` and `<endpoint>/v1/metrics`,
  through Effect's own exporter (`OtlpTracer`, `OtlpLogger`, `OtlpMetrics`), under one service and resource. The spans are the verbs' own
  (`Effect.fn`): `tick` > `pass` > `advancePass` > a filing (`fileReady`) > the runtime's `file` > its journal's `append`, each annotated
  with the run, the step and the task it was for. A pass spans the work it does: a run answered from memory, a settled task with nothing
  to release and a harness that reports no quota make no span; `pass` counts the runs it listed (`runs`), and the runtime's `tick` its tasks and those it kept (`tasks`, `kept`). The metrics are every one in the process's registry (the pass's and the steps', below),
  cumulative, posted every 10 s and once more as the process ends. A collector that does not answer costs a failed post, never a pass.
- **Each step's session exports too, to the same endpoint.** `engine(env)` hands the runtime the collector (`telemetry: { endpoint }`), and
  a ready step, a try and a round are filed with their run and step as labels (`stepLabels`): the runtime starts each session exporting
  its metrics, logs and traces with `run`, `step` and its `task` on every signal, in the trace of the filing that started it where its
  harness takes one. A check is filed with no labels, and the runtime hands a check's command no telemetry at all; without an endpoint, no
  child is handed any. How each harness is told is the runtime's (`packages/agent-runtime/README.md`, *What a session exports*).
- **`OTEL_SERVICE_NAME`** — the service the export is under, `nemia` unless set. Without an endpoint it does nothing.
- **`NEMIA_TOOL_DETAILS`** — unset, blank or `0`, a session exports no tool's input. `1`, with an endpoint, makes each session the
  daemon starts export its tools' inputs too — a command's text, a file's path, an error's words — to that collector, wherever it is:
  set it only for a collector you would hand those to. A session given a Secret of its factory's exports none of them. Without an
  endpoint it does nothing; any other value is said on stderr and left off (`sessionTelemetryOf`, `toolDetailsRefusalOf`).

```sh
$ OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318 OTEL_SERVICE_NAME=factory nemia up
```

## What a run gets of the daemon's environment

A session, a check, a `nemia exec` and a program do not inherit the daemon's environment. Each gets what any program needs, what its
harness signs in by (`packages/agent-runtime/README.md`, *What a task's process inherits*), `WF_ROOT`, `NEMIA_DAEMON_START`,
`NEMIA_ON_INSTALLED` and `MISE_DATA_DIR` (the places' `toolsEnv`), and the names listed in one setting of the service:

- **`NEMIA_PASS_ENV`** — names separated by commas, `JAVA_HOME,DOCKER_HOST`: each reaches every run of every factory, so a token never
  goes there. Unset, none. A name that is no variable's, one of Nemia's own (`WF_`, `NEMIA_`, `AE_`) or one of its telemetry is said on
  stderr and left out (`namesPassed`, `src/pass-env/pass-env.ts`).

A token is kept in a Secret, which a step, a check or a program names in its `env:`. `nemia doctor`'s `environment` piece names, never with
a value, what stays behind: it is missing where a name reads as a credential's, or where a listed name may not pass. A program's task is
filed under a new id when the names let through change, so it is started again. A machine need's `check:` runs as a program on the host
does: with those, and with `SSH_AUTH_SOCK` and `DBUS_SESSION_BUS_ADDRESS`, which no session or step's check gets unless they are listed. So
a need whose check asks the ssh agent can read met where the step finds none.

## What a pass costs: `wf up --stats` and `wf passes`

Every pass is measured as it runs, phase by phase (`src/meter/tally.store.ts` counts, `src/meter/meter.ts` composes and words it), and what it cost is
written to the row of `pass_cost`, over the last pass's. Nothing decides on it; it is there to say where a pass's time goes.

- **The phases** are `records` (the run records, with the files beside each), `asks` (a person's asks, approvals, acceptances and
  answers), `journals` (the runtime's journals, read through the engine), `revisions` (the workflow folders,
  agents, skills and factory rules a run's kinds are resolved from, and the revisions they are numbered at — one read of each folder a pass,
  shared by every run on it), `observe` (asking each harness what runs), `runtime` (the
  runtime's own pass, less its observe), `place` (every question asked of the place, a call each: the git processes it starts and
  its time, whether it judged where a branch stands or acted — so it is a phase of its own rather than part of `act`), `assess` (the judgement — which queued tasks to admit among it — and any time counted as no other phase) and `act`
  (filing, admitting, stopping, collecting artifacts, and writing the record, the feed and the ceilings). A phase inside another counts as the inner one, so the phases add up to the pass's
  time, which is measured apart from them; `src/meter/tally.store.test.ts` holds the one against the other.
- **Each phase says its time, its calls, the bytes read and the processes started.** The bytes are those read through the store's
  readers and the runtime's (a thin wrapper each, not a syscall tracer), so what a place's script reads is not in them. The runtime reports what it
  read and started, and each harness's observes — how many, their time, what they listed, the processes they started (`Engine.io()`,
  `TickReport.observed`); the orchestrator puts them in their phases. A pass observes its harnesses at once, so its observe is the
  slowest's time, and the harnesses' own times overlap.
- **`wf up` says one line a minute** of the passes since the last, whatever its interval: `cost: 15 passes in 60s, 38.2 ms a pass
  (slowest 71.0) — observe 402, journals 91.3, records 40.2 ms in all — 3.1 MB read, 15 processes started; measuring 1.20 ms`. It keeps
  those numbers between passes, and nothing else.
- **`wf up --stats` prints the last pass whole**, read off the file: it runs no pass and takes nothing, so it is the one to use while a
  `wf up` holds the store. Where none does, `wf tick --stats` runs a pass and prints what it cost; beside a daemon it is refused like any
  hand tick, and the refusal names `wf up --stats`.
- **Measuring is measured.** The counting done inside the pass, composing its cost and writing the row are the cost's `overheadMs`,
  and said as `measuring`. On a copy of a working store's 191 run records (2026-09-25, a fake engine), a pass took 470 to 600 ms and
  measuring it 1.8 to 2.9 ms, under half a percent; git took 400 to 480 ms of the pass, in 233 processes, and the records 13 to 28 ms for
  their 2.8 MB. Outside a pass the readers count nothing, at the price of one comparison. The api serves the last pass beside the ceilings (`/api/daemon?include=ceilings`), and the Factory's header says `a pass takes N ms`.
- **The last 150 passes are kept** in the `passes` table, a row each (`RECENT_KEPT`, `src/meter/meter.ts`): each pass's
  time and its phases' times, the run records it read and those answered from rest, the journals it read, and what it saw — the runs
  the store listed, the tasks not settled, the sessions queued and admitted (`Seen`). The tick alone writes it, one row added a pass and those past the
  last 150 removed (`recordRecentPass`, `src/meter/passes.store.ts`); a row that does not read is left out, and a restarted daemon goes on
  from the rows. `wf passes [--last <n>] [--json]` (`nemia daemon --include passes`, `src/meter/passes.verb.ts`) reads it: the passes counted in a histogram
  over `PASS_BOUNDS` (10 ms to 5 s, and one bucket past the last), what the time went to, phase by phase on average and heaviest first,
  and the median, the slowest, the journal reads and what the last pass saw (`passHistogram`, `passParts`, `passSummary`); `--last` takes
  a whole number from 1, and anything else is refused as `Invalid`. The api serves the same at `GET /api/daemon?include=passes` (`&last=<n>`).
- **The ticking process keeps Effect metrics of its passes** (`PASS_METRICS`, `recordPassMetrics` in `src/meter/meter.verb.ts`), in
  memory, in the registry of the runtime that ticks: `pass.duration` and `pass.phase.duration` (by `phase`), histograms in ms over
  `PASS_BOUNDS`; `pass.journal_reads`; and the gauges `store.runs`, `sessions.queued` and `sessions.admitted`, as the last pass saw them.
  The api serves its own process's at `GET /api/metrics`, with `api.poll.reads`: the files the runtime read for each request, by the
  route's pattern. A process that does not tick (an api started with `--no-tick`, or beside a `wf up`) has none of the pass's. Once
  `up` holds the store, before its first pass and before `onTaken`, it births at zero and exports so the series a collector reads by
  their increase (`seriesBorn` in `src/telemetry/telemetry.store.ts`): the pass's histograms (`PASS_SERIES`), the feed's
  `feed.follow.beats`, `feed.follow.reads` and `feed.follow.lines`, its event loop's delay, `nodejs.eventloop.delay` (`DAEMON_SERIES` in
  `src/daemon/up.verb.ts`), and the series its caller hands it (`UpOptions.series`: the api's `api.step.follows`). `api.poll.reads` is not
  born: its routes are known only once served.
- **The daemon watches its event loop** (`eventLoopWatched`, `src/telemetry/event-loop.store.ts`), since the api serves in the process
  that ticks and a pass that holds the loop delays every request: Node's measure of the loop's delay (`monitorEventLoopDelay`) is read
  every 10 s into `nodejs.eventloop.delay`, a histogram in ms (`EVENT_LOOP_DELAY`), and a stall of a second or more is logged once as a
  warning annotated with how long the loop was held (`heldMs`) and the span of the daemon's most recently started and still open as it
  came back (`span`, its parents in `spans`), kept by a wrapping of the process's tracer (`openSpans`). A reconcile gives the loop up between
  two runs it judges in full, and so does a judgement of many runs (`judgementsOf`).
  The factory controller's pass gives it up between two factories, and makes nothing of a template again but where a file it reads
  changed (`TemplateReadings`). What the passes cost the loop on a
  copy of the store is `tools/store-measure/loop.ts`'s, and what the heap holds there, and which memo holds it, is `tools/store-measure/heap.ts`'s.
- **And records its memory** (`memoryWatched`, `src/telemetry/memory.store.ts`), so a leak or a burst shows as a line: every 10 s,
  `process.memoryUsage()` and `v8.getHeapStatistics()` are read into gauges in bytes (`MEMORY`), named by OpenTelemetry's semantic
  conventions for a Node runtime where one exists — `v8js.memory.heap.used` and `v8js.memory.heap.space.size` (the heap allocated and
  the heap committed, each summed over V8's spaces), `process.memory.usage` (the resident size) — and in the same family where none
  does: `v8js.memory.heap.size_limit` (V8's `heap_size_limit`: the convention's `v8js.memory.heap.limit` is the deprecated name of
  `v8js.memory.heap.space.size`, a heap committed), `v8js.memory.external` and `v8js.memory.array_buffers`. **System**'s row **Memory** draws them. A gauge is no series read by its
  increase, so none is born at zero.
- **And metrics of its steps** (`STEP_METRICS`, `recordStepMetrics` in `src/meter/meter.verb.ts`), recorded by the tick once a pass, off
  what each run's full pass already read — no read of the store or the engine of their own. A run's pass takes each of its tasks it
  reads settled that the run's mark does not hold (`settlesCounted`, `settlesDue`), a task shared by tries once, and reads each of its
  facts (`settledFacts`, `src/meter/step.ts`): `step.cost` (USD, where measured), `step.tokens.input` and `step.tokens.output` (where
  measured), the input by kind, `step.tokens.cache_read`, `step.tokens.cache_write` and `step.tokens.uncached`, each where every attempt
  of the session measured it, so the three add up to the input, and `step.duration` (ms, over a minute to two hours) of a session that settled; `step.tries` by how the session ended
  (`done`, `blocked`, `failed`, `stopped`); `step.checks` by the check's verdict (`checkEnding`: `passed`, `refused`, `unfinished`); `step.rounds`,
  `granted` on the pass that files a round and `exhausted` on the settle that leaves its loop out of rounds; `step.tasks`, one for a step of
  a run, on the settle of its first try (`stepTaskId`), kept without an outcome, which the Spending dashboard divides cost and tokens
  by. Each is kept by `factory`, `workflow` (the folder's name), `step`, `agent` (`none` for none) and `outcome`,
  and by nothing else: a fact that carries another key, a run's id or a task's, is refused (`boundedAttributes`). The tasks counted are
  marked on the run record by the pass that counts them, before the metrics are recorded: a settle is counted once, by whichever daemon
  first reads it settled, one that happened while no daemon read included; a daemon that dies between the two loses that pass's facts,
  and none is counted twice. A session held open and answered is one try, however many answers it took. A run started before the mark
  existed counts no settle. Each series a pass's facts write
  is first exported at zero, then at its value (`recordStepMetrics`, `seriesBorn` and `exportedNow` in
  `src/telemetry/telemetry.store.ts`, each export waited for 2 s at most): a collector that reads a counter by its increase counts a step's first try, and reads a series a daemon
  restarted brings back as a reset.
- **A call a harness denied a session is a span, `step.denied`, and no metric** (`DENIED_SPAN`, `deniedCalls` in `src/meter/step.ts`): one
  for each denial of each attempt that ended, a call denied twice being two, whatever the attempt's turn signed and whatever came of its
  try, as `nemia stats` counts them. It is a root of its own trace, at the moment its attempt ended, and carries `run`, `task` (the
  session's task in the runtime), `tool`, `call` (the call as a permission rule names it, `Skill(look)`: a command's own words leave for
  the collector with it), `unchecked` (why nobody judged the call, or `none`) and the step's `factory`, `workflow`, `step` and `agent`.
  What is counted is marked on the run record
  (`deniedCounted`, each session's attempts from the first), by the pass that counts, before the span is made: a daemon restarted
  counts none twice, one that dies between the two loses that pass's, and a run started before the mark existed counts none.
- **A finished run's timeline is spans, `run.timeline`, and no metric** (`TIMELINE_SPAN`, `timelineFacts` in `src/meter/step.ts`): one
  for each number of the timeline its page shows (`timelineRows` in `src/timeline/rows.ts`): a try's time queued, its own time at work and
  its own cost, its check's two times, a step's tries, a round's wall time, and the run's wall time with its time queued, in its checks,
  at its gates and waiting on a person's answer to a step that signed off blocked (`answer`, `answerWaitOf` in `src/timeline/turns.ts`:
  from the end of the turn that asked to the first spawn of the turn the answer started). A try that answered an earlier try's session
  has a row for its own time at work and one for its own cost, counts in the step's tries, and has none queued: the session was filed once, by the try before it. Each is a root of its own trace, of no length, at the moment it is made, and carries `value`, `of`, `part` and `row` (a
  step's place in the workflow and its name, so the rows sort into the workflow's order), its `run`, its `try` where it has one, and
  `factory`, `workflow` and `outcome` (`succeeded` or `cancelled`), with `step` and `agent` on a step's rows. They are made once, on the
  first pass that reads the run over with nothing in flight, off every try's view (`everyTryOf`, read on that pass alone), and the run
  is marked (`runTimed`) in the record that pass writes, before the spans are made: a daemon restarted makes none twice, one that dies
  between the two loses that run's, a run started before the mark existed is never handed over, a run retried after it was is not
  handed over again, and a run called off with nothing filed has no timeline and is left unmarked.
- **Their names in Prometheus**, through an OTLP collector, measured on the side Grafana: `pass_duration_bucket` (`_count`, `_sum`),
  `pass_phase_duration_bucket`, `pass_journal_reads_bucket`; the gauges by their bare name, since effect 4.1.3 exports one with no
  unit with an empty unit rather than `1`, which took `_ratio` (`store_runs`, `sessions_queued`, `sessions_admitted`, `admission_wait`,
  `machine_load`, and the disk's, in bytes: `disk_bytes`, `disk_free`, `disk_size`, and `disk_unread`); the counters
  with `_total` (`step_cost_total`, `step_tokens_input_total`, `step_tokens_output_total`, `step_tries_total`, `step_checks_total`,
  `step_rounds_total`); and `step_duration_bucket`.
- **The system's series are kept as rollups**, so what the recent passes say outlives the ring (`src/series/`). Each pass also keeps among
  the recent its oldest queued session's wait since it was filed (`waitMs`), the machine's load (the one-minute load average over the
  cores), the checks it filed, by factory, workflow, step and agent, and the quota the daemon last read; the daemon asks each harness
  for its quota at once and every 10 minutes (`QUOTA_EVERY_MS`, `askedQuota` in `src/daemon/up.verb.ts`), and keeps a harness's last
  reading while it does not answer; a reading a harness's sessions heard is a good reading once per hearing (the api's
  `daemonQuota`). Each good reading also sets the gauges `quota.used` (percent) and `quota.resets_at` (seconds since
  the epoch) by `harness` and `window` (`QUOTA_METRICS`), none until the first. The api hands its daemon the ask its board reads
  through (`UpOptions.quota`, its `QuotaAsker`), so the two share one keep, one backoff after an `unanswered` answer and one ask in
  flight; `nemia up` with no api asks the engine itself, every 10 minutes, with no backoff. After writing the ring, the pass rolls the minutes it holds that are done and not yet kept into
  `$WF_ROOT/metrics/minute/<YYYY-MM-DD>.jsonl`, a line a series a minute: its count, sum, least, most and last, and for a histogram its
  buckets with an exact p50 and p95 (`SERIES`, `rollMinutes`). Once an hour is done it merges its minutes into
  `$WF_ROOT/metrics/hour/<YYYY-MM-DD>.jsonl`, the percentiles read off the summed buckets (`rollHours`). What is due is read off the
  files' last lines on every pass, so a restart rolls nothing twice. A line's labels are only `factory`, `workflow`, `step`, `agent`,
  `phase`, `harness`, `window` and `part`, and a line with another is refused, never written: a run's own detail stays in its record. A pass
  that cannot keep its series says so on stderr and goes on.
- **What the store takes on the disk is measured on a sweep of the daemon's, never in a pass** (`disk`, `diskOnce` in
  `src/disk/disk.verb.ts`): once the first pass has answered and every 10 minutes after (`DISK_EVERY`), it lists the store's root and
  walks every name under it, a burst of `WALK_BURST` names at a time, with `lstat` and `readdir` and no process (`walk` in
  `src/forget/prune/freed.store.ts`), but a root of a run the last pass found at rest is walked again only when its stamp moved or
  an hour has passed (`DISK_REST_EVERY`, `diskWalked`, proved by `contracts/disk-walked.contract.ts`): its tally, kept with its
  stamp, answers for it between, so a figure for a resting run may be up to an hour old. Each name is in one part: `worktrees`, `runs`, `engine` (the folder handed to the runtime),
  `checks`, `series` (`metrics/`) or `other`; a name under `runs/` or `worktrees/` is its run's, and through it its factory's, the
  default factory's for a run of none, and its part's alone for a folder of no run the last pass answered. The sweep asks the runtime,
  through the client, what it keeps by task (`kept`), and gives each task to the factory of the run that filed it (`runTasks`,
  `withKept` in `src/disk/disk.ts`): `engine` is said by factory, a task's journal, the bodies it is first to name and its harness's
  files, and `engine` alone is the walked whole less those, so what belongs to no run the last pass answered stays in no factory. `sessions` is
  what each factory's harness folder holds, walked with the rest (`harness`), its sessions' records said apart (`harness-records`), which
  the runtime alone finds and measures. The records in the harness folder of the machine's user (`home-records`) are in no folder of the
  store, and may be on another file system than `disk.free` describes. A runtime that keeps no record of a session answers none, and no `sessions` entry is made, never one at
  zero; a record whose run was removed is named by no task and leaves the part, though it stays on the disk. An ask that fails leaves
  `engine` whole and `sessions` unread, with no bytes. A file hardlinked from
  outside the store counts nothing, and a worktree's packages, its own, count whole; a name that does not read is counted unread and is in no byte,
  never a zero. Each part is said by kind too (`DISK_KINDS`), its kinds adding up to it, in the walk itself (`kindAt`, `kindIn`): under
  `runs`, a step's handed `pictures` (by their image type) and other `handed` files, its `inputs`, the folders it worked in (`work`), the
  `records`, a person's `marks` and `runs-other`; under `worktrees`, the `checkout` and its `dependencies` (under a `node_modules`); under
  `engine`, as the runtime says it (`kept`'s `output` and `harness`), `session-output`, `check-output` (a task filed on
  `HARNESSES.check`), `session-files`, `journals`, `bodies`, and `engine-other`, what no task names; under
  `sessions`, `harness-records`, `harness` and `home-records`; and under `other`, `clones`, `tools`, the `release` in use and each
  `old-release`, `imported`, `uploads`, `caches`, `database`, `factories`, the `unknown` names and the rest. Releases and unknown names are
  said one by one (`items`), at most 20 unknown ones named.
  The reading is handed to each pass, which keeps it among the recent and so in the series: `disk.bytes` (by `part`, `kind`, and
  `factory`), `disk.unread` (by `part`), `disk.free` and `disk.size`, the room on the file system that holds the store — under WSL
  the Linux virtual disk, not the Windows drive that is the real limit. The same four are exported as gauges (`DISK_METRICS`), a
  label set that is gone said at zero once, and each of the ten largest runs is a span, `disk.run`, with its `run` and its bytes as
  `value`, since no metric carries a run. A sweep that fails warns once and leaves the passes no reading until one succeeds.
- **What the store takes is one read of the last reading kept** (`storageNow`, `src/disk/storage.verb.ts`, at `GET
  /api/server?include=storage` and `nemia server --include storage`): one query for the newest pass that holds a reading, which the
  trim of the passes spares, so it answers with `--no-tick` and after days with no sweep, and it walks nothing. Each row says what
  becomes of the part, `Kept`, `Leaves` or `Yours` (`storageFate`, proved by `contracts/storage-fate.contract.ts`), from what the code that
  removes it answers: the factory's days of `retentionOf`, the release sweep's `releaseStands`, what the feed said of a folder with no run
  and of the files moved aside. A factory whose runs' two endings keep different days says both on its row. With no reading it says so, never
  zero. A name at the root Nemia does not know is `Yours`, and so are `revisions/` and `started/`, which earlier releases left. A pass of
  a newer release whose kinds this one does not know is dropped whole, and refuses nothing.
- **What Nemia fills outside the store is sized when a person asks** (`scanStarted`, `scanStopped` and `scanNow`, `src/scan/scan.verb.ts`, at
  `POST` and `DELETE /api/server/scan`, `GET /api/server?include=scan`, and `nemia server scan`): each factory's volumes, the runtime's own
  store where it is apart, and the command line's cache (`clientCacheIn`), those outside the store. Starting and stopping ask what a write of
  the server asks (the built-in `edit` and `admin`), reading it what the server's read does. What is in the store is the sweep's, and no scan
  enters it. A harness's own folder (`harnessHomes`, the runtime's to say) is the person's: it is left out of a volume that holds it, and
  read only where a person mounted it, or a folder inside it; a home is never walked (`scanReach`, proved by
  `contracts/scan-folder.contract.ts`). It runs in a thread of its own (`src/scan/scan-worker.verb.ts`), which alone touches the folders, a
  link's resolution included: `readdir` and `lstat`, no file opened, nothing written, no link followed inside. It reads for 8 ms and rests
  three times as long as that took, at the lowest priority a thread may have on Linux, so the sessions that share the disk come first. A file of several
  names counts once, at the first met, and one that has a name in the store too is counted here alone, since the sweep leaves it out. Each
  row says its fate (`scanFate`): `Yours` where every factory only reads it and it is no repository, `Kept` otherwise; one judged `Yours`
  with a repository further down says it was judged at its root (`judgedAt`).
  One scan runs at a time. Its whole state is `storage-scan.json` (`src/scan/scan.store.ts`, its one writer), which the scan's fiber writes
  once a second and every read answers from, so a second process that serves the store and a daemon started again say the same. Where it
  stands is read from that file and the process table (`scanPhase`): one with no end whose process is gone, or that said nothing for a
  minute, has failed. The store asks `scanMove` before each move, and the last whole result goes only when a newer one takes its place. A
  stop waits for no thread: one held in a read of a dead network mount ends when that read does, and its late answer is not taken.

<!-- diagram:scan:begin — generated, from the repository's root: node -e "import('./packages/agent-orchestrator/src/scan/scan-machine.ts').then((m) => console.log(m.scanDiagram()))" -->
```mermaid
stateDiagram-v2
  [*] --> None
  None --> Running: a person starts one
  Running --> Stopped: a person stops it
  Running --> Succeeded: it read every folder it was asked
  Running --> Failed: it could not go on, or its process ended
  Succeeded --> Running: a person starts one
  Stopped --> Running: a person starts one
  Failed --> Running: a person starts one
```
<!-- diagram:scan:end -->

- **Minute lines are kept 30 days and hour lines until deleted**: `WF_METRICS_MINUTE_DAYS` (a whole number from 2) and
  `WF_METRICS_HOUR_DAYS` (a whole number from 1; unset, every hour is kept) delete the days past them on each pass, and any other value
  is refused by name (`metricsMinuteDays`, `metricsHourDays` in `src/config/config.store.ts`). `nemia series [--range 24h|7d|30d|all]
  [--json]` reads them: a point a minute over the last day, an hour over 7 or 30 days, a day over all of them; it writes nothing, and a
  range it does not take is refused as `Invalid`. The api serves the same at `GET /api/series?range=<range>`, reading a past day off a
  memo while its file has not moved, and `nemia stats` says the period's health off the hour lines (`seriesHealth`).
- **A finished run costs the daemon nothing.** The run controller reconciles one run at a time, from a work queue of run keys
  (`src/workqueue/workqueue.store.ts`): a write that names a run (its record, an ask, a marker: `runOfKey`), the runtime's feed of tasks
  and a thirty-second backstop over every run not finished each put a key on it, and a key taken is one run read and judged
  (`reconciled`, `src/tick/reconcile.verb.ts`) in the working set (`src/tick/working-set.verb.ts`). What decides across runs — the cap's
  admission, the queue's starts, the pause, the proposals, the inbox, the feed — is the store step (`src/tick/store-step.verb.ts`), asked by
  a key of its own. A run that is over leaves the working set once nothing more is owed (`leavesWorkingSet`, proved by
  `contracts/working-set.contract.ts`), only a write that names it brings it back. A start reads the rows of the runs not
  finished and no other. The working set lives in the
  daemon's memory and nowhere else, and a restart rebuilds it from those rows: it never decides what a full read would not.
  The tests that tick set `WF_VERIFY_REST=1`, which judges every run the informer answers in full as well, throws where the two differ
  while what the run was judged on still stands (a write landing between the two is no difference),
  and refuses an unfinished run whose row is not open. It takes `1` or `0`, and unset or empty is off;
  anything else is refused by name, exit 2 (`verifiesRest`).

## Calling a run off

A run could be started and watched but never stopped: the only recourse was killing the session by
hand, which left the run's own record insisting it was still running. `wf cancel <runId>` asks the
engine to stop the step in flight and writes the cancellation on the **run**.

That last part is the whole decision. Everywhere else a run holds no status of its own — whether it
is finished is a question about its steps' tasks, and the engine can answer it, so copying the
answer here would just go stale. Cancellation is the exception because there is nothing to copy:
the engine has tasks, not runs, and "file nothing further" is not a fact any one task can hold.
Stopping the session ends the work burning right now; the mark on the run is what stops the next
tick cheerfully filing the step after it.

The mark is a column of its own — `cancelled` in the run's row, not a field in the run's json — and that
is not fussiness. The json has a writer that rewrites it constantly: a tick reads the record,
spends seconds observing sessions and cutting worktrees, then writes back what it filed. `wf
cancel` is a second writer, and the whole point of it is to be typed while that daemon is running.
Two writers doing read-modify-write on one file lose updates, and this one did — a cancel landing
mid-pass was overwritten by the tick's stale copy, and the run went on filing steps as if nobody
had said anything. Re-reading before writing narrows that window rather than closing it. Two
writers, two files, composed on read: the tick owns the steps, a person owns the cancellation, and
neither can erase the other.

For the same reason the mark is enforced by **every** tick, not only by the verb that wrote it.
`wf cancel` stops what it can see in flight, and a pass already underway may file a step a moment
later; the next tick finds it and stops it too. The mark is the desired state and each tick
reconciles toward it — the same level-triggered rule the engine runs on one layer down.

Cancelling a run with nothing in flight, one already finished, or one already cancelled are all
normal things for a person to do, so none of them is an error and each says which it was. A run
with a step waiting on a person is not finished — at its gate, blocked, unsigned, a refused check,
out of rounds or budget, denied (`holdsTheRun`, the rule `wf get runs` says *waiting on you* by) — so
it is called off: that is how a person sets it aside and keeps its record, and it stops being listed
as waiting on them. A finished run, one that succeeded or failed with nothing waiting on anyone, is
deliberately **not** relabelled — a run that succeeded succeeded, and stamping it
cancelled would make `wf get runs` lie about work that succeeded. Cancelling twice keeps the first
time and re-asks for whatever is *still* in flight, because the engine carries a stop out on its
next tick: running it again is how a person deals with one that slipped through, not a no-op.

## Forgetting a run: `wf rm`

The store only grows. Every run leaves its record, a directory of its files, sometimes asks and a
cancellation, a worktree per step with a `node_modules` of its own (one installed by `npm ci` on this
machine is 1.1 GB), and a branch per step. Removing them by hand leaves git's worktree list stale and a
record pointing at nothing. `wf rm <runId> [<runId> ...]` forgets runs that are over. Each run is judged
on its own and gets one line saying what happened. A run not forgotten makes the verb exit 2, once every
run has had its line.

**What it removes, through git first.** Each worktree git lists inside `worktrees/<id>/`, and nothing
outside it: never the repository a run stored with `isolate` false worked in, never another run's directory. What a
worktree holds uncommitted is committed first under its step's name, as the hand-off does, since a failed
or stopped step's work lives only there. What git ignores (`node_modules`, `.e2e/`) is not work. Then
`git worktree remove`, never with `--force`, and `git worktree prune`. Some worktrees are left as they are,
each named with what to do:

- **locked**: git refuses, and so does `wf rm`. The line gives the `git worktree unlock` that frees it.
- **on no branch**: a session stopped in a rebase, a bisect or a checkout of a commit leaves HEAD detached.
  Removing it would leave its commits, and a hand-off onto it, on no branch. It is held unless it is clean
  and its HEAD is on a branch already.
- **a hand-off git would not commit**: a signature failed. The line gives git's words; commit it there yourself.
  The repository's hooks are not run, since a session may have written them.
- **a directory in `worktrees/<id>/` git does not know**, for a person to look in.

Any of these holds the run: its record, files and branches stay, so `wf rm` finds it again and finishes
once the worktree is dealt with.
Then the record, and every file under `WF_ROOT` keyed by the run's id (the table below): its closeouts, inputs, byproducts and check logs,
and the files its steps produced, unless `--products keep` leaves those (`productsFateOf`, `packages/objects/src/delete-switches.ts`). Kept
files are listed first, so each has its row; where they cannot be listed the run is refused, and nothing is removed.

**Then the engine's tasks of it, through the runtime's `forget`.** Every task the record names — each
step's, its earlier tries and its checks (`runTasks`) — is written down once nothing refuses, before
anything is removed, in `forgetting/<id>.json` (the Run door's `forgetting`). Once the record is gone, the
engine's `forget` removes each settled task's journal, its session files, its transcript where Nemia's own store holds it, and its feed
lines in one call. A transcript in the person's own harness folder is never touched: the answer names it, with its path, and counts in
`transcripts.waiting` the sessions still ending, of whose transcripts nothing is known yet. That done,
and the marker is lifted; the line says how many tasks went, and the bytes and lines with them. A task
`wf rm` has just closed, held open for a word, has not settled yet: the line says it waits, and the
daemon's passes forget it once it settles, from the marker (`finishForgetting`), as `wf rm <id>` again
does. A marker beside a record is a `wf rm` cut short, and no pass touches it. The engine refusing a
settled task by name — a harness it no longer has, a session its harness still holds, a journal it cannot
read — sets that task apart as refused, not waiting, and asks again for the rest, one call more for each.
A refusal, of a task or of the whole call, is not a refusal of the run: `wf rm` exits 0, the line gives
the engine's words, the marker keeps the ids and every pass asks again and warns, lifting the marker once
the engine forgets them; only a person removes the marker, with the `rm` the line gives, once nothing of
those tasks is wanted. A marker that does not read is said on every pass, the same way.
A run held lifts its marker and forgets nothing: it is still there to be read.

The marker's code is a feature folder of its own, `src/forget/forgetting/`, beside `src/forget/`, which removes
the run: `forgetting.ts` (pure) shares the engine's answer out by run and words it; `forgetting.verb.ts`
(a verb) asks the engine to forget and lifts the marker, for `wf rm` (`forgetTasks`) and the tick
(`finishForgetting`). `wf prune` asks it dry through `runsForgetting`, in `src/forget/forget.verb.ts`
beside `forgetRun`, so it reads each run's tasks as `wf rm` does.

**What it keeps.** Branches, by default, and the line says so: a branch is where the work is.
`--delete-branches` deletes each one merged into the run's base branch, as git says it. One that is not
merged is kept, and the line says why, unless `--force-unmerged` is given beside it. Alone,
`--force-unmerged` is refused. Only `wf/<id>/…` branches are ever named.

**What it refuses**, naming every reason at once and what to do about each:

- **a task in flight**: a step or its check, filed and not settled, including one a pass filed and died
  before writing down. Forgetting is not cancelling, and `wf rm` never stops anything: `wf cancel` first,
  then `wf rm` once the tasks have settled. A cancelled run whose tasks have settled is forgettable.
- **anything a pass would file**: a step ready, a check, a try or a round due, on a run nobody called
  off. A pass may be filing it at that moment, into a worktree about to go. A run waiting on runs
  (`--after`) is held the same way, since it files its roots once they land.
- **an ask no pass has spent** (`wf retry`, `nemia retry --round`), on a run nobody called off. One the next pass
  files is the case above. One no pass files as the run stands is taken back by deleting its file, which
  the refusal names.
- **a step waiting at its gate**, on a run nobody called off: an approval would file what waits on it. The refusal names the
  `wf approve` it waits for; `wf cancel` first, to forget the run instead.
- **a run another run waits on and has not started on**, naming the runs it would strand. Forgotten,
  each would read `waiting on <id> (no such run)` for ever. Let them start, or `wf cancel` them.

**A pass halfway through a run it forgets writes nothing back.** The tick reads a run, spends seconds on
the engine and git, and writes the record back. A pass that wrote a new file would bring back a record
`wf rm` had just removed. So the tick opens the record `r+`, which never creates one, and moves an ask
into `done/` without making the asks directory again. A record removed between the tick listing the store
and reading it is skipped, where it used to fail the pass for every run on the machine.

**Nor does it file into one.** A pass that read a run before `wf cancel` may be cutting a step's worktree
when the cancel lands. `wf rm` then sees a cancelled run with nothing in
flight. So the pass reads the record and the cancellation again before it cuts a worktree and before each
filing, and files nothing once either says the run is called off or gone. Nor does it hand a step off or
collect its files once the record is gone: the workspace of a run stored with `isolate` false
is a person's checkout, so nothing of it is ever handed off, and nothing more is filed for it: the run says to start it again. A step a pass filed and died
before writing down is looked for on the engine, as a check, try or round is: `wf rm` counts it in flight,
and a cancelled run's pass stops it.

**Normal, not errors:** a run the store has no record of (`no such run`, and whatever is left under its
id is removed and named), a worktree or branch already gone, and a run whose tasks the engine no longer
knows. An id that is not one `wf start` mints — lowercase letters, digits and dashes — is refused before
anything is read. `r-xyz.json`, as `ls runs/` gives it, would name another run's record as a run's own
directory, and `..` or a path a directory that is not the run's; one with a file's suffix is told the id.

**A record from before runs froze their workflow reads its folder on every pass**, so that folder cannot
be deleted while the record exists. With it gone, `wf get runs`, `wf decide` and the tick die with `no workflow
folder`, the tick for every run on the machine. Forget such runs first, then delete the folder. `wf rm`
still forgets one whose folder is already gone, since no pass can file anything of it: its tasks in
flight, its asks and the runs that wait on it are judged as any run's, and its line says the workflow
never froze.

What is under `WF_ROOT` (`~/.agent-workflows` by default), and what `wf rm` does with it:

| path | what it is | written by | `wf rm` |
|---|---|---|---|
| `db/state.db`, its `-wal` and `-shm` | the store's keyspace: each run's record, the claim it holds on its card, and its asks for a try or a round, approvals at a gate, acceptances of a loop out of rounds, and those spent under `done/` | `wf start`, `wf retry` (and `--round`), `wf approve`; the tick, while the run's record exists | the run's records removed, its record first |
| `runs.cancelled` | when it was called off | `wf cancel` | removed |
| `runs.pruned` | when `wf prune` removed its worktrees, and each with its size | `wf prune` | removed |
| `runs/<id>/inputs/` | files given with `wf start --input` | `wf start` | removed |
| `runs/<id>/work/<step>/given/` | a folder step's copy of the run's inputs and of the folders it waits on | the tick, as it makes the folder | removed with the run |
| `runs/<id>/artifacts/<step>/` | a step's files | the step; the tick collects into it | removed |
| `frozen/<hex>/`, and the row `<hex>` of the `frozen` table | what runs froze (a workflow, its carried files, its dependencies' plugin, a step's rendered agent), kept once under the digest of its content and shared by every run that froze the same | `wf start`, `wf refresh` | **kept** while a run names it: the daemon's sweep removes it once no run names it and a day has passed since it was last kept |
| `checks/<id>-<step>[-try<n>]-check.stderr`, `.stdout` | a check's streams, from before the runtime kept them | the check | removed |
| `worktrees/<id>/run/` (`worktrees/<id>/<step>/` for a fork) | the run's line of work, or a fork's, with its own `node_modules` | the tick (`git worktree add`) | committed, then removed through git |
| `pass_cost` table (`db/state.db`) | what the last pass cost, phase by phase, one row (`PassCost`): what `wf up --stats`, the api and the Factory's header read | the tick (`recordRecentPass`), each pass over the last | not touched |
| `passes` table (`db/state.db`) | the last 150 passes, a row each: its time, phases and what it saw (`RecentPass`), what `wf passes` and the api's `GET /api/daemon?include=passes` read | the tick (`recordRecentPass`), the oldest removed past 150 | not touched |
| `models.json` | the models each harness lists, by canonical id, as the harness answered the daemon (`recordedModels`): what a load, a start, a retry and the template lint judge a model by, and what `GET /api/models` serves | the daemon, at its start and every hour (`askedModels`), a harness's answer replacing its own entry whole | not touched |
| `feed` table (`db/state.db`) | what the tick judged of each run and step, a line each time it changed, and a line each time a daemon takes the store (`nemia watch`) | the daemon: its tick, and `up`'s start | kept: the run's lines stay, and the next pass writes its one `removed` |
| `forgetting/<id>.json` | the engine's tasks of a run `wf rm` removed, until the engine forgets them | `wf rm`; the tick lifts it | written, then lifted once each task is forgotten |
| `tasks`, `task_events`, `task_packs` and `packed_tasks` tables (`db/state.db`), and `engine/` | the engine's tasks and their events (`src/task-events/`): a row an event in `task_events`, until the task has been settled for more than three days with nothing appended since; then the daemon moves its events into a compressed pack in `task_packs`, and `packed_tasks` says which pack holds each task; and under `engine/` the bodies and the harnesses' records | the engine; the daemon's hourly sweep packs | each task of the run forgotten through the runtime's `forget`, once settled: its rows deleted, and its events taken out of their pack in the same transaction |
| `wf/<id>/run`, in the repository (`wf/<id>/<step>` for a fork) | the run's line of work, or a fork's | the tick | kept; `--delete-branches` |

**What it leaves for the daemon.** What a run froze (its workflow, its carried files, its agents) is kept once and shared by every run
that froze the same content, so deleting a run does not remove it with its folder. It goes when the last run naming it is deleted and a
day has passed since it was last kept: the daemon's sweep (`frozenSweep`, `src/frozen/sweep.verb.ts`) tries to delete its record, which
the keyspace refuses while any run, in flight or finished, names it, and removes the folder once the record is gone. `wf rm` wakes it; its
timer is the backstop.

## Freeing the space: `wf prune`

A worktree is most of what a run leaves on disk — its `node_modules` alone was 1.1 GB — and it is the one
thing of a finished run nobody reads again. `wf prune [<runId> ...]` removes the worktrees of runs that are
over, and nothing else of them: the record, its asks, closeouts and cost, its branches, its files under
`runs/<id>/` (artifacts and inputs), its check logs and the engine's tasks are all kept; so is what the run froze, which the record still names and which goes only once the run is deleted (`wf rm`) and no other run names it. The run stays on
`wf get runs` and the board as it ended. What `wf rm` would forget of the engine's tasks is said under each run,
counted by one dry `forget` over the tasks of every run listed (`runsForgetting`), which removes nothing:
each run read as `wf rm` reads it, with what a pass filed and never wrote down; a run that does not read
is said not counted, and why.

**It lists before it removes.** Without `--yes` it prints each run it would prune, each worktree with the
space removing it frees, and the total, then `nothing removed`. The space is read by a walk in Node
(`freedBytes`): a worktree's packages are its own and count whole, a file hardlinked from elsewhere counts
nothing while its other name holds it, a link is never followed, and a file two worktrees share between them counts for neither run's
own prune, so the number is a floor. At a terminal it asks, and removes on a `y`; anywhere
else it removes only with `--yes`. With no run named it reads every run in the store: the runs not over
are summed up on one line, a run with nothing to prune is not said, and the rest are listed.

**Many runs are judged side by side, and removed a few a turn.** The listing judges and sizes 4 runs at
once (`PRUNE_A_TURN`, `judgingMany` in `src/forget/prune/prune.verb.ts`) and prints them in the order named,
whatever order they ended in. The removal goes in turns of 4 runs in that order, one turn after another
(`freeingMany`): within a turn the runs of one repository go by one `remove` asked of the place
(`freedByRepo`, which the daemon's sweep shares), repositories side by side, so a repository's own git
writes are never two at once, and each turn's lines are printed as it ends. Under `--yes` a run is
removed on the listing's judgement: it is judged once, and a late run of a long prune is removed on a
judgement as old as the removals before it — git still refuses a worktree changed or locked since.
After a `y` at the prompt, time has passed, so each run of a turn is judged again just before that
turn's removal, and one no longer ready says why and is kept.

**A run's mark is written on the file as it reads.** A prune marks a run before it removes anything and
again once the removal is over, each time over the mark the file holds then (the Run door's `runs.pruned`),
never the one it judged: a worktree a mark lists is never dropped, and a prune that removed nothing
takes its own mark back only while a worktree it listed still stands. So a person's prune and the
daemon's sweep of the same run leave it marked with every worktree either removed, and a `remove` that
was not heard and removed all the same leaves the run pruned. The read and the write are one stretch of
one process, not a lock: two processes can still cross inside it.

**The daemon tears an ended run down itself**, by the same judgement and the same removal, with no person's act: *A run's teardown*,
below. Beside it, in the same loop:

- **A run at rest for an hour has its installed dependencies cleared** (`clearIdleDeps`, `src/forget/prune/deps.verb.ts`, run by the teardown's loop
  after its sweep): failed, waiting on a person or at a gate included, and every finished run, whatever its outcome, whether
  the pass found it at rest or not and whether its row is closed or still open. It stays apart from the teardown: it reaches runs that have
  not ended, and takes no worktree. Each of its worktrees' `node_modules` goes (`DEPS_IDLE`, an hour at one
  stamp, proved by `contracts/deps-idle.contract.ts`; 4 runs a sweep, `DEPS_A_SWEEP`); the checkout, the branches and everything a person reads to
  decide the run stay. The next step, try, round or approval installs them again before it runs, by a copy of the main checkout's or by
  `npm ci`, and the run's log says how long that took. A process working in a worktree keeps its run's dependencies, and
  `WF_KEEP_WORKTREES=1` keeps all of them. Someone who opens such a worktree by hand runs `npm ci` there.
- **Nothing a finished run started runs on.** It stays apart from the teardown, which comes days later. The runtime ends a session's scope with the session; behind it,
  each sweep reads this user's processes (`processesNow`, through `src/runtime-client.ts`), tells each one's run
  by the folder of this store its environment names (a session's `WF_STEP_FILES`, else a check's
  `WF_ARTIFACTS`, under `runs/<id>/`: `runOfEnvironment`; a bare `WF_RUN` names no store, and attributes
  nothing), and of a run whose row is closed and that succeeded or was cancelled, a folder run's
  too, or that failed once its teardown is due, ends each one still running — SIGTERM, then SIGKILL after `LEFT_GRACE` (2 seconds) — whatever
  `WF_KEEP_WORKTREES` says, and writes one `left running, ended` line a run on the feed (`endLeftBehind`,
  `src/forget/prune/left-behind.verb.ts`; `leftBehindOf`, proved by `contracts/left-behind.contract.ts`).
  Until then a failed run's are left: it may be tried again. The daemon's own process is never ended, nor a process
  no session of the run started.
- **A worktree another process works in is not removed.** A process of no session of the run's — a person's
  shell, an editor, another run's session — whose working folder is in an ended run's worktree holds it: once the run is due, the
  sweep reads it `kept` / `InUse` on its row, and `nemia up` warns `<id>  not torn down: pid … (…) works in …` once
  while the same processes hold it.

A retry, a round, an approval or a merge of a run whose worktree was removed brings it back (*A run's setup*, below).

`wf prune` is then for what the rule leaves: a run whose worktree is wanted gone before its delay (`--unmerged`), a run's files
(`--artifacts`), and a store no daemon ticks.

**What it removes, and how:** each worktree git lists inside `worktrees/<id>/`, by `git worktree remove`,
never `--force`, then `git worktree prune`. What git ignores (`node_modules`, `.e2e/`) goes with it, and
nothing a link inside it points at: it is on no branch, so a worktree brought back later does not have it. Unlike `wf rm`, it commits nothing: a worktree with changes no commit
has is refused, not handed off.

**What it refuses**, naming each reason and its fix, with exit 2:

- **a run not over** — running, or with anything a pass would file. Pruning is not cancelling: `wf cancel`
  first, then `wf prune` once what was in flight has settled.
- **a hand-off still owed**: a step settled and no pass since, whose uncommitted work and files the hand-off
  takes out of the worktree. Let a tick run first.
- **a finished run not merged into its base**, unless `--unmerged`: its branch is the one place its work is left. A cancelled
  run needs no `--unmerged`: it could not be tried again anyway. It is not said beside what `wf rm` refuses
  (below), since `--unmerged` gets past none of that; once that is cleared, the next `wf prune` says it.
- **a worktree that is dirty** (its files named), **locked** (with the `git worktree unlock`), or
  **detached on a commit no branch holds** (with the `git switch -c` that keeps it).
- **a folder run** (`place: folder`): its steps' folders are its work: they go by its days (*A run's teardown*), and never by a prune.
- whatever `wf rm` refuses, and for the same reasons: a step waiting at its gate, an ask no pass has spent.

**A pruned run is marked, and set aside until a person asks something of it.** `wf prune` writes the `pruned` column of the run's row — when, and each worktree
with its size — before it removes anything, so a pass that reads the run mid-prune files nothing into a
worktree about to go. The mark is a person's fact beside the record, composed on read as a cancellation is.
`wf get runs` prints `(pruned)` beside the run, `wf decide` says when and what it kept, and the board's run page
has a `torn down` row. The run waits on nobody, and the tick files nothing for it, whatever ask is written by hand. `wf retry` (with or
without `--round`), `wf approve`, `--accept` and a merge are still offered and taken: the ask is written and the mark taken back in one transaction
(`broughtBack`, `src/setup/brought-back.store.ts`), so an ask that is not written leaves the run pruned, and the next pass makes the worktree
again. An ask made while the removal still runs, or of a run marked between the ask's read and its write, is not written and is
refused, to be asked again in a moment. Pruned with `--artifacts`, the run refuses them all (`filesGoneRefusal`): the files its later
steps read are gone, and nothing makes them again. `wf rm` still forgets it, the mark with it. A run pruned again — a worktree git refused the
first time — is marked with the later time, and every worktree either prune removed.

## A run's setup

What must be ready before a run's steps are filed is a list of **duties**, worked out from the record and the disk on each pass and each
read, and served as the run's `status.setup`. Each has a name, a holder, whether the run needs it (`required`), a state (`pending`,
`done`, `failed`), a reason and a message. A run that works in worktrees has two: `worktree`, required, and `dependencies`, which is not:
a failed install shows there and is tried again, and the step starts and is told to install. A run in a folder has neither. The setup duties the
factory's programs hold come after them, in the same shape, for a run in a folder too (*A program's duty*, below).

- **A failed duty the run needs holds the steps that need it.** The run stays `running`, the step reads `waiting on setup: <why>` (reason
  `Waiting`, `on` setup), and a pass tries again after 5 s, then longer each time up to 5 minutes, and files the step once it is done. A run
  with nothing at work while its setup fails takes no place among the runs in flight.
- **A worktree that is gone is made again** before anything is filed on it, on its branch and at the same path, so a resumed session finds
  its folder: after a prune, once a person asks, and after a folder removed by hand. It holds what is committed on the branch, and not what
  git ignores.
- **With the branch gone too**, the duty is `failed` with `SourceGone` and says how to go on: put the branch back, or start a new run.
- **Nothing of Nemia's own duties is a state written down.** Only a duty's last failure is recorded (`Run.setup`), by the pass, so a daemon restarted in the
  middle finishes the setup on its next pass (`src/setup/setup.ts`, proved by `contracts/run-setup.contract.ts`).

## A run's teardown

An ended run gives back what it holds by one rule: its worktree, whatever its workflow's last step is and whether or not its branch still
exists on a remote; a folder run's work folder, by the same days; and the transcripts of its sessions, later. Its files, its check logs, its
closeouts, its inputs and its record have no clock: they go when the run is deleted. A sweep looks every 5 seconds at the rows that are due, and at no others (`teardownOnce`, `src/teardown/teardown.verb.ts`):

| The run | Its worktree, or a folder run's work folder, goes |
| --- | --- |
| succeeded, every result branch on its base | at once |
| succeeded, not merged | 3 days after its last activity (`WF_TEARDOWN_SUCCEEDED_DAYS`) |
| failed or cancelled, merged or not | 7 days after its last activity (`WF_TEARDOWN_FAILED_DAYS`) |
| any of them: its transcripts | 30 days after its last activity (`WF_TEARDOWN_TRANSCRIPTS_DAYS`) |

A run whose row is closed, held or already pruned is looked at as soon as it is due; one that ended and never comes to rest, as where the
repository refused to commit what a step left, is looked at from a minute after its last activity, so its unsaved work is said and counted.

Each setting is a whole number of days from 0, or `never`, read when the daemon starts. A factory may set its own over any of them, shorter
or longer: `nemia retention <factory> --succeeded-days 10 --transcripts-days never`, a row of the database (`retention`) and never a file of
its tree; `server` follows the server again, and `--dry-run` says what is past the days already (`daysKept`, `src/teardown/retention.ts`,
proved by `contracts/folder-retention.contract.ts`). The last activity is the last thing written of the run: a step's
end, a retry, an approval, a condition. What a prune or the teardown writes is none. A run tried again starts its delay anew at its next end.

- **Where it stands is served beside the result**, which never changes: `status.teardown`, null while the run has not ended, else a state, a
  reason, since when, a message that says what to do, and its duties in the shape a setup's have: `worktree`, or `work` for a run in a
  folder, and `transcripts`, held by Nemia, each with the day it goes (`dueAt`), and each teardown duty a program of the factory holds.

  | State | Reason | Why |
  | --- | --- | --- |
  | `waiting` | `NotDue` | its delay runs: the message says until when |
  | `waiting` | `NotSettled` | something of it is still to settle, or no sweep has looked yet |
  | `kept` | `Held` | cancelled while held: lift the hold |
  | `kept` | `KeepWorktrees` | `WF_KEEP_WORKTREES=1` keeps every worktree of the server, and a run with none left goes on to its duties |
  | `kept` | `Locked` | `git worktree lock` keeps it |
  | `kept` | `InUse` | a process works in it, named |
  | `kept` | `Unread` | the place did not answer, or its status did not read |
  | `kept` | `Unsaved` | it holds changes no commit has, or a commit on no branch |
  | `owed` | `DutyAsked` | its work is saved and its delay past: it waits for a duty a program was asked for, 24 hours at most |
  | `owed` | `DutyOwed` | nothing of it is left on the disk, and a program's duty is still not done |
  | `owed` | `RemoveFailed` | git would not remove it: tried again after 30 seconds, then longer each time up to 10 minutes |
  | `done` | | nothing of it is left on the disk |

- **Saved work comes first.** A worktree goes only once all of it is committed and on a branch of the server's repository; it is never removed by
  force and no branch is deleted. What git ignores in it does not come back. `nemia doctor` counts the worktrees kept for unsaved work and their disk.
- **A run that something still needs loses nothing.** Only a run that succeeded, failed or was cancelled is due: one in flight, at a gate or
  held keeps its work folder and its transcripts, and so does one a run that is not over was started `--after`.
- **What went is refused, and said.** A folder run whose work folder went runs nothing more: a retry is refused, naming a new run. Where only a
  transcript went, a retry that continues its session is refused (`TranscriptGone`), naming a fresh try. The feed says each that went, with
  its size (`FoldersGone`). A transcript something else removed first is said gone, and is no failure.
- **A transcript goes through the runtime** (`Engine.removeRecords`), marked on the run first (`letGo`). One in the machine user's own folder
  is theirs: it has no row and no clock, and Nemia sets none.
- **A run that had ended before its folders had days is given a week.** The upgrade writes a date on its row (`folders_not_before`). Past its
  days, it is announced on the feed with its size and the date (`FoldersDue`), and goes 7 days after that line at the soonest, whenever it was
  written. `nemia doctor` counts what was announced and says when the first goes.
- **Files left beside a worktree are kept.** What is in `worktrees/<id>` and in no worktree moves to `runs/<id>/artifacts/.beside-worktree/<time>/`
  once the place says no worktree is left there and no process works there (`keepBeside`, `src/store-files/paths.store.ts`), and the message says so.
  `nemia prune <id> --artifacts` removes them with the run's files. Such a teardown marks nothing on the run, so a list reads that its folder is
  gone (`onDisk.worktrees`) off the teardown, never off the status recorded before it.
- **A run that waits is not in the daemon's memory.** Its row holds its last activity, what the last look found and when to look again, so it
  comes due by the clock. A look that finds a worktree kept is repeated after 10 minutes, or at once when the run is written: a merge on the base
  or a worktree a person cleaned writes nothing to the store.
- **A restart in the middle finishes.** The run is marked pruned before anything is removed, and a marked run with a folder still standing is due at once.
- **At most 4 runs a sweep** are judged and removed (`TEARDOWN_A_SWEEP`), by one `git worktree remove` pass a repository. `nemia up` warns
  `<id>  not torn down: …` once while the words stand, and says `<id>  torn down: removed 1 worktree, 13.2 MB; …` of one that went.

The rule is `src/teardown/teardown.ts`, proved by `contracts/run-teardown.contract.ts`; the work folders and transcripts are
`src/teardown/folders.verb.ts`'s, at most 20 runs' transcripts a sweep.

## A program's duty

A run freezes the duties its factory's programs declare when it starts, each a row of `run_duties` (`src/runs/duties.store.ts`). A program added
later adds none to it, and who holds each is read off the factory as it is now, by the duty's name: a program renamed keeps its duties.

- **Setup.** They are asked before anything of the run is filed, its worktree included. While a required one is not done the run files nothing,
  takes no place among the runs in flight, and its steps read `waiting on setup: <why>`. An optional one is asked, shown, and holds nothing.
- **Teardown.** They are asked once the run is due and its work is known to be saved, once for that end of the run. The worktree goes when each is
  done, or `WF_TEARDOWN_DUTY_HOURS` (24) after it was asked, or at once where no program holds it any more. Whatever is not done by then stays
  owed (`DutyOwed`), and is still the program's to answer. A duty answered False changes nothing of the run's result.
- **The answer is a condition written on the run**, `nemia condition <run> <duty> --status True`, with no step (`src/condition/duty.verb.ts`): True is
  done, False failed, Unknown still at work. Only the program that declares the duty now writes it, or a person, which is how one is skipped. It
  is for one asking (`--try`): an answer to an asking before is refused. It is no activity of the run, so it never restarts the teardown's delay.
- **Late.** A duty not done `WF_DUTY_LATE_MINUTES` (60) after it was asked says on the run which program holds it, whether that program runs, and
  the command that skips it, and still why it failed where its last answer was False (`asked.message`). A setup's is late no more once the run ends. The daemon warns of a teardown's once while the words stand.
- **No program holds it** (`HolderGone`): a setup goes on without it; a teardown duty keeps no worktree, and stays owed until a person skips it or
  a program that declares it again answers it. A factory whose file does not read changes nothing: the duty holds as it did.
- **A run that goes on again is asked again.** A retry before the teardown is due finds everything as it was. Once a teardown duty was asked, a
  retry reopens the run's duties: its setup is asked before anything is filed, and its teardown at its next end. A
  run whose worktrees were taken back is asked its setup again too, before they are made.
- **A program finds what it owes by a field selector**, `status.owes=<duty>`, on the runs list and its watch: the runs whose duty was asked and is
  not done. A setup duty of a run that ended is owed no more.

Both settings are whole numbers from 0, read when the daemon starts. A duty's moves are `dutyMove` (`src/duty/duty.ts`), which the Run door asks
before each write; what holds, what is late and who may answer are beside it, proved by `contracts/run-duty.contract.ts`:

<!-- diagram:duty:begin — generated, from the repository's root: node -e "import('./packages/agent-orchestrator/src/duty/duty.ts').then((m) => console.log(m.dutyDiagram()))" -->
```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> asked: its phase asks it
  asked --> done: answered True
  asked --> failed: answered False
  asked --> idle: what it was asked of goes on again
  failed --> done: answered True
  failed --> asked: answered Unknown
  failed --> idle: what it was asked of goes on again
  done --> idle: what it was asked of goes on again
```
<!-- diagram:duty:end -->

## Choosing the model per step

Verified against the transcripts (then on `claude --bg`): `--model haiku` really does run Haiku
(`claude-haiku-4-5-20251001`), while the default was `claude-opus-5`. So `model:` on a step works,
and the transcript records what actually ran.

**But the model and the permission mode are coupled, and getting it wrong stalls the step.** With
`model: haiku`, the session printed `auto mode unavailable for this model` and fell back to
**manual** — then sat asking permission for a one-line edit. Both concurrent steps did, and the
board showed them as `needs-human` within seconds, which is the system working: the wrong
combination is visible rather than mysterious. Check that a cheaper model supports the permission
mode you are relying on before you put it in a workflow.

### A step's model for one run: `wf start --model`

```bash
wf start ./flag.md --workflows build --model implement=fable   # implement runs on fable in this run; review and every other run keep their agents'
```

A step's `model:` is its workflow's, and so every run's. A run can be told otherwise when it is started: `--model <step>=<model>`,
once per step, or an inbox card's `model: <step>=<model>, …`, a `--model` for the same step taken over the card's. The models are
frozen on the run's record as `models`, by step, and set on the steps it freezes, so every filing of the step reads its model where it
reads a step's `model:` — a retry and a round included, `wf retry --model` still starting a fresh session on another — and the board's
Details and `nemia get runs/<run>` say it as the step's. A revision the run takes after it (`wf refresh`, a factory that follows revisions)
keeps them (`withModels`). Its other steps, and every other run of the workflow, keep their agents' models: the Kubernetes test, a
Pod's container takes its image per Pod. `wf start` says them (`models: implement=fable`).

Refused before a run is written, exit 2, naming where the model was said: a step the workflow does not have; `inherit`; a step on a
remote agent, which runs as its operator configured it; and, where the daemon has recorded the step's harness's list of models
(`models.json`, `GET /api/models`), a model that is no id of the list (an alias such as `opus` is refused, naming the id it resolves to) or that drops the step's mode or effort, naming the ids, as `wf retry --model` is refused. What the step's harness then refuses of the
config it would be filed with is refused as any start's (`configRefused`). `wf start <folder> --model` is refused by name, and so is a
`--model` sent to another machine's api: say it on the card there.

## Measured: what a handoff actually costs

Before optimising the handoff, we measured it. From the three-step run above, and from two
trivial sessions run to isolate the floor:

| | |
|---|---|
| `claude --bg` spawn call returns | **0.45s** |
| cold session, spawn → done, smallest possible turn | **4.5s** |
| **resumed** session, spawn → done, same turn | **3.0s** |
| engine tick detection (configurable; default 3–4s) | **~3s** |
| **fixed overhead per handoff** | **≈ 6–7s** |
| work steps in the real run | 36s, 56s, 121s |
| overhead as a share of the 266s run | **~4.5%** |

So a session is cheap: the whole lifecycle of spawning one, doing a turn and finishing is under
five seconds, and continuing an existing one is three.

**And then we measured cross-session messaging itself**, rather than inferring it:

| | |
|---|---|
| message → recipient acts (idle recipient), sample 1 | **7.9s** |
| same, sample 2 | **18.8s** |
| for comparison: cold session, spawn → done | 4.5s |
| for comparison: resumed session, spawn → done | 3.0s |

**Messaging an idle session is slower than starting a new one.** The docs say why: *"When the
receiving session is idle, Claude Code starts a new turn with the message."* A message to an idle
peer is not a cheap wake-up — it is a prompt, and it costs a whole turn. Same-machine delivery
travels over a per-session Unix socket and never touches a server, so the transport is not the cost;
the turn is.

That reverses the conclusion and, more usefully, reframes the capability:

- **Not** a faster handoff between sequential steps. It is measurably slower than `resume:`.
- **Yes** a way to reach a session that is *already working*: *"The receiving Claude reads the
  message between tool calls during an active turn, so a running tool is never interrupted."*
  Messaging a **busy** session is nearly free, because it rides a turn that is happening anyway.

So cross-messaging is for **mid-flight steering**, not for review loops. And the docs prescribe our
design for the other case outright: *"A message is a piece of text one Claude writes to another,
never the sender's conversation history or files. To move a whole conversation or its context,
resume the session instead."*

Three operational notes for anyone who does wire it up later:

- A session in `bypassPermissions` **holds** inbound messages for human approval. Sessions in
  `auto`, `acceptEdits` or `dontAsk` receive them. A fleet on bypass would stall silently.
- A `claude -p` worker needs `crossSessionInbound: accept` in its `--settings` to take messages
  unattended.
- Message loops are rate-limited, identical repeats are dropped and the queue caps at 50, so a
  ping-pong between two sessions stops on its own.

## Permission modes, the hard-won part

The first run of this workflow **stalled waiting for a human**, because the default was
`acceptEdits`: it approves file edits and `mkdir`/`mv`/`cp`, but not `npm test`. An agent that
wants to run its own tests stops and waits for someone who, in a fleet, is not there.

| mode | runs without asking | use for |
|---|---|---|
| `acceptEdits` | reads, edits, common filesystem commands | work you are watching |
| **`auto`** *(default)* | everything, with background safety checks | **long unattended tasks** |
| `dontAsk` | reads + pre-approved tools; anything else is **denied** | locked-down CI, where you enumerate the tools |
| `bypassPermissions` | everything | isolated containers only |

`auto` is now the engine's default. `dontAsk` never stalls either, but it *denies* instead of
asking — which fails quietly rather than visibly, and is right only when you have enumerated the
tools a step may use. Set `permissionMode:` on a step to choose.

Since thin runtime stage 2 part 2 (2026-09-23) a step runs as a job, on the Agent SDK since 2026-10-21, and **a job waits on
nobody in any mode**: a call that would ask is denied, the session carries on, and the attempt records
what was denied (agent-runtime's issue 28, M1). So a mode no longer decides whether a step stalls,
only what it may do. Choose by role: a step that only reads — a planner, a reviewer — runs `dontAsk`,
fenced by the checkout's `.claude/settings.json` allow list, which a job honours (M11); a step that edits and runs its own tests
runs `auto`; and a long-lived session runs `dontAsk` with an `allowedTools:` of its own.

Whichever you pick, the engine makes the consequence visible rather than mysterious: a session
waiting on a person is reported as `needs-human`, and a step's `deadlineSeconds` is what stops one
holding a concurrency slot forever.

## Layout

| file | |
|---|---|
| `src/workflow.ts` | the format — pure, the entry `agent-orchestrator/workflow`: each name it exports re-exported by name from the folders below, and nothing else |
| `src/step/step.ts` | a step's shape — pure: what a step file is once read (`Workflow`), its closed list of keys (`NODE_KEYS`, `NODE_KEY_MEANINGS`), the fields every closeout carries (`CLOSEOUT_FIELDS`, `outputFields`), and what every reader of a markdown file shares (`WorkflowError`, `splitFrontmatter`) |
| `src/harness/harness.ts` | the harnesses — pure: `HARNESSES`, `DEFAULT_HARNESS`, and a step on a remote agent, how it is named (`remoteNameOf`) and the keys it may not set (`REMOTE_REFUSED_KEYS`) |
| `src/keys/keys.ts` | a step's keys read one each — pure: a value as written, the value the step carries, or the refusal that names the fix (`wordOf`, `contextOf`, `budgetOf`, `gateOf`, `slotOf`, `outputOf`), and skills or a system prompt a step's sessions cannot reach (`composedRefusal`) |
| `src/keys/tools.ts` | a step's tool rules — pure: its `tools` (`toolsOf`), its allow and deny rules, a write named as anything but `Edit` refused (`rulesOf`), and the rule offered for a call a fenced step was denied (`allowRuleOf`, `disallowedBy`) |
| `src/keys/denied-apart.ts` | a session's refused calls split once, for every reader: the judged ones, and those nobody judged, each with why (`deniedApart`, `refusedCallsOf`) — pure |
| `src/near/near.ts` | the words a refused one may have meant — pure: those of a list equally near it, by its stem and then by the letters that differ (`nearestWords`, proved by `contracts/nearest-words.contract.ts`), and what a cause says of a word that takes the place of the one written (`nearTo`) |
| `src/former/former.ts` | a key under the name it had before — pure: `FORMER_KEYS`, and an agent's own `FORMER_OWN_KEYS` with its words (`harnessPromptNamed`), read in a file (`readKeys`) and on a frozen record (`asNamed`), written back in the form the file has (`formerKeyWritten`), and the fence a step asks for under either key (`modeOf`) |
| `src/frontmatter/frontmatter.ts`, `frontmatter.verb.ts` | a frontmatter block as YAML 1.2 — pure: the one reader of every step, agent, skill and card (`readFrontmatter`, `frontmatterOrNull`), the former line form refused at its line, the YAML to write named (`inFormerForm`), a list key's value as its one string (`flatValue`), the one writer (`renderFrontmatter`), a key set or taken out (`withKey`), the keys a write does not change kept as written (`blockKept`), a former file rewritten (`rewriteFormer`); and `nemia frontmatter rewrite` (`FRONTMATTER_REWRITE`) |
| `src/frontmatter/markdown.store.ts` | the markdown files under a folder (`markdownIn`), as `nemia frontmatter rewrite` walks a person's folders and the store's files layer the inbox; at the bottom of the store's tree |
| `src/workflow/step-kept.ts` | a step's file written over the one on disk, the text of each key the write does not change kept — pure (`stepTextKept`) |
| `src/workflow/step-file.ts` | one step file — pure: read into a `Workflow` through each key's reader, an unknown key refused (`parseWorkflow`), and written back, the parser run backwards (`renderStep`) |
| `src/workflow/validate.ts` | a folder's steps checked together — pure: a cycle, a dangling `after`, a covered `after`, two producers of one handoff, a handoff nothing produces, a workspace, a mode or a loop the team cannot run (`validate`), and the graph the `after` edges draw (`orderSteps`, `upstreamOf`, `terminalSteps`) |
| `src/folder/folder.ts` | a folder of markdown from its text — pure: its step files (`stepFiles`), the names a step and the folders beside it may take, and every step read and checked together (`parseFolder`) |
| `src/agents/agents.ts` | an agent — pure: its keys (`AGENT_KEYS`), read and written back (`parseAgent`, `renderAgent`), the skills it names and what they cost a turn (`skillTurnCost`), and its card (`agentCard`); and the agent rendered for Claude Code, kept in the frozen store (`frozen/<hex>/`, `agentFilesAt`): its prompt (`renderedPrompt`), its plugin (`pluginOf`), its flags (`renderedFlags`) and the brief it leaves (`briefBody`) |
| `src/skills/skills.ts` | a skill on an agent — pure: the entry its card lists (`skillEntryOf`), a SKILL.md written back from a draft (`renderSkill`, `skillDraftOf`), and its `preload:` line (`withPreload`) |
| `src/folder/folder.store.ts` | the format read from disk: a folder's steps (`loadWorkflows`), the steps of a folder of workflows that name an agent (`agentUsers`, beside `workflowsIn`, since it reads step files, not agents), its page's description (`workflowDescription`), needs (`workflowNeeds`) and body (`workflowBody`), and what refuses a folder with no page (`workflowPageRefused`), the workflows a folder holds (`workflowsIn`), and a workflow folder found by a path or by its name under `<repo>/workflows/` (`workflowFolder`) |
| `src/plan/plan.ts` | a plan — pure: parse a folder of cards, and refuse a key a card does not have, a card with no workflow or no brief, and an `after:` that dangles or goes round; the order `wf start <folder>` starts the cards in, and what it prints |
| `src/inbox/inbox.ts` | the inbox — pure: an inbox card, and refuse a key it does not have, a key set to nothing, a workflow written as a path (`cardWorkflowRefusal`) and a `queued:` that is not a time or has no workflow; the card `wf inbox add` writes, and the one `wf inbox queue` writes (`queuedText`, `queueRefusal`); a name that would leave the folder; what `wf get cards` lists, `started as` composed from the records and a queued card's place and refusal; the queue's order (`queueOrder`, `nextQueued`); and which path is a card of the inbox |
| `src/inbox/queue-factory.ts` | the factory a queued card asks for — pure: why `wf inbox queue` refuses a card that names no factory, or `default`, as its start would be (`queueFactoryRefusal`) |
| `src/factory/factory.ts` | a factory — pure: its name, a lowercase slug (`FACTORY_NAME`, `factoryNameRefusal`), the one default factory, which is no file and is read, never written (`defaultFactoryRefusal`; its record is `DefaultFactory`, `src/factory/factory.model.ts`), what a missing factory says (`noFactoryLine`), the workflows it offers: a workflow's name (`workflowNameRefusal`) and a start of one not attached (`unattachedRefusal`), and its hires: their shape (`hireRefusal`), one workflow's (`fillsOf`), and the steps they leave unfilled (`unfilledRefusal`) |
| `src/run.ts` | the entry `agent-orchestrator/run` — pure: each name it exports re-exported by name from the folders below, and nothing else |
| `src/tick/assess.ts` | **`assess`** — pure: which steps are ready, due a check, another try or another round, blocked, done, off each step's standing (`stepStatus`, `status/status.ts`), and the run's one word (`status`): `failed` where a step broke, `awaiting approval` or `waiting` where only a person stops it (`stoppedOnWord`) |
| `src/round/round.ts` | a loop's rounds — pure: those due (`roundsDue`) and the steps once one is filed (`roundFiled`), what `nemia retry --round` and `nemia approve` of a loop ask and refuse (`roundAsk`, `acceptAsk`), and what `wf get runs` and `wf decide` say of a loop (`roundDueNote`) |
| `src/cancel/cancel.ts` | what cancelling a run has to do, and what to tell the person who asked (`cancelPlan`) — pure |
| `src/forget/forgetting/forgetting.ts` | what the engine forgot of a run's tasks, pure: each run's share of one answer (`forgettingOf`), whether nothing is left (`forgettingDone`), and its words (`engineWords`, `uncountedWords`) |
| `src/forget/forget.ts` | `wf rm` from the run's side — pure: **`forgetRefusal`**, whether a run may be forgotten, which worktrees, branches and check logs are its own (`runWorktrees`, `branchFates`, `checkLogsOf`), and the line a refusal says of a run it did not forget (`notForgottenLine`) |
| `src/start/inputs.ts` | the files `wf start --input` gives a run and the cards `--card` hands it — pure: why one is refused (`inputRefusal`, `cardsRefusal`), how a brief and `wf decide` name them (`inputsLine`, `inputsNote`), what a brief says of the folders a step is filed with, a handed run's among them (`mountsLine`), and where a run came from (`fromNote`) |
| `src/decide/decide.ts` | what is left for a person to do about a run (`decision`), and the cost lines `wf decide` prints (`costLine`, `runCostLines`, `runCostWords`) — pure |
| `src/list/list.ts` | what `wf get runs` shows of a run and its steps (`listing`), and the words it and the board say of a wait (`waitingWords`, `harnessWaitLine`, `deniedWords`, `onYouWords`) — pure |
| `src/brief/brief.ts` | what a step is told — pure: its brief (`composeBrief`), or on a remote agent its remote brief (`remoteBrief`), with what the runs it waited on concluded (`ParentCloseout`) |
| `src/brief/brief-sections.ts` | the sections of a brief — pure: `## From <step>`, `## From run <id>`, `## Approved`, `## Gates after you`, `## Try <n>` and `## Round <n> of <N>` (`fromSection`, `approvedSection`, `gatesAfterSection`, `retrySection`, `roundSection`, `loopSection`), and the lines `wf decide` prints of a gate and an accepted loop (`gateLines`, `acceptedLines`) |
| `src/brief/handed.ts` | what a run is handed of another — pure: its `## From run <id>` section, labelled waited on, or read as context succeeded or not succeeded, not judged (`handedSection`, `contextSection`), and a task split into its parts (`handedParts`) |
| `src/brief/handed.verb.ts` | what a run's roots are handed of other runs, read off their records and the engine (`parentCloseouts`, `handedOf`) |
| `src/record/record.ts` | a run's record, as data — pure: its shape (`Run`, `RepositoryRun`, `FolderRun`, `placeOf`), the facts a person files beside it (`Hold`, `Approval`, `Acceptance`, `Pruned`), a step's status words and its own record (`StepStatus`, `StepRecord`, `refusedCheck`), the task ids a run files (`stepTaskId`, `checkTaskId`, `stepTasks`, `runTasks`), the try a step is on (`tryOf`), why a run is left unjudged (`unjudgedWords`), and the small words the run's judgement shares (`andList`, `fenced`, `oneLine`); `record.store.ts` reads and writes it |
| `src/step-meaning/step-meaning.ts` | what each step word means to what reads it — pure: **`STEP_MEANS`**, one table over `StepStatus` (`stepMeaningOf`), and the readers over it (`satisfiesAfter`, `stopsFollowers`, `takesATry`, `breaksRun`); proved by `contracts/step-meaning.contract.ts` |
| `src/status/status.ts` | where one step stands — pure: **`stepStatus`** and `ownStatus`, a gate's facts (`hasGate`, `approvalOf`, `atGate`), what a step may spend (`taskSpend`, `overBudget`, `budgetRefusal`), its momentum (`stepMomentum`), and a loop's (`roundOf`, `loopOf`, `owedFields`) |
| `src/usage/usage.ts` | what a step consumed — pure: summed (`sumUsage`) and in words (`readWords`, `usedLines`, `durationWord`) |
| `src/money/money.ts` | dollars in words (`dollars`) and a budget as its author writes one (`budgetWord`) — pure |
| `src/run-state/run-state.ts` | a listed run's state — pure: waiting on a person, in flight or finished (`kindOf`), its wall time and outcome, and the factory a read keeps (`runInFactory`) |
| `src/engine-verbs/engine-verbs.verb.ts` | every verb of the runtime's engine once (`ENGINE_VERBS`): the meter's phase it is counted in and what it changes of a task |
| `src/run-events/run-events.ts` | a run's lifecycle events — pure: **`runEventsDue`**, which occurrences a pass writes and what the run's row keeps of them, what a run shows now (`runShown`) and the feed's line of each (`runEventLine`); `run-events.verb.ts` beside it tells them in the pass (`tellRun`) |
| `src/step-machine/step-machine.ts` | a step's lifecycle as a machine — pure: **`stepMove`**, whether two words read on two passes are a move it draws (`STEP_EDGES`), and its drawing (`stepMachineGraph`, `stepDiagram`); it decides nothing, held to `stepStatus` by its replay |
| `src/wait/wait.ts` | what a run waits on before its steps are filed — pure: **`runReady`**, whether a run's roots may be filed yet (`--after`, `waitsOf`), where a wait on one run stands (`waitStanding`: succeeded, released by a person, or yours), the holds a person put on it (`holdsOf`), their words, and what they refuse (`holdRefusal`, `afterRefusal`) |
| `src/artifacts/artifacts.ts` | the files a step leaves — pure: what its brief says of them (`artifactsContract`), where one it names is found (`artifactPlace`), and what one the run does not have is said as (`lackLines`); `artifacts/artifacts.store.ts` copies them |
| `src/forget/prune/prune.ts` | a finished run pruned — pure: what a prune kept (`prunedKept`), whether it may run again (`pruneAgain`), what it refuses (`pruneRefusal`), what a run whose files went or a held run refuses (`filesGoneRefusal`, `heldRefusal`), and what it frees (`pruneLines`); and the teardown sweep's backstop: the run a process is of by its environment (`runOfEnvironment`), what the sweep does with it (`leftBehindOf`, proved by `contracts/left-behind.contract.ts`), and its words (`leftLineNote`, `heldWords`) |
| `src/ending/ending.ts` | a run's end, for a person — pure: what is left to decide (`toDecide`, `gateRefusal`) and the steps whose gate ends the run (`endingSteps`) |
| `src/gate/gate.ts` | a gate from a person's side — pure: **`approvalRefusal`**, whether `wf approve` may approve a step at its gate, the words refused with an approval (`approvalWordsRefusal`), and whether a task held open waits for a person's word (`holdsOpen`) |
| `src/held-task/held-task.ts` | a task a step filed held open — pure: **`heldTaskAct`**, whether a pass closes it or leaves it (proved by `contracts/held-task.contract.ts`), the session tasks of a step it is asked of (`heldTasksOf`), and what the record says of one its step left behind (`setAsideTold`) |
| `src/gate-files/gate-files.ts` | a gate that asks a yes for files — pure: which are owed, which answers are refused, what they accept and decline, whether an approval still covers the branch, whether one may be read at a commit (`gateFileAsked`, proved by `contracts/gate-file-asked.contract.ts`), and the answers a step keeps and its tries serve (`answersKept`, proved by `contracts/files-answered.contract.ts`); read off the branch by `gate-files.verb.ts`, answered by `answers.verb.ts` |
| `src/resource/file-type.ts` | the type a file is served with and what the board does with it, by its extension — pure (`typeOf`) |
| `src/picture-header/picture-header.ts` | a picture's format and sides, off its first bytes — pure (`headerOf`) |
| `src/template/icon.ts` | the picture an add-on names as its icon — pure: what its bytes say it is (`iconRead`), why it is refused (`iconRefusal`, proved by `contracts/add-on-icon.contract.ts`; `iconRefusals`) and what it is served as (`iconTaken`) |
| `src/branches/branches.ts` | a run's result branches — pure: the steps that are its result (`resultSteps`) and their branches (`resultBranchesOf`), the checks its work was judged by (`workChecks`), the tips a pass records (`tipBranches`, `tipsSeen`), and what `wf decide` shows of a branch: the numstat grouped by blast radius (`radius`); `branches/branches.store.ts` reads git |
| `src/base-file/base-file.ts` | what a read of a file at a run's base comes to — pure, proved by `contracts/base-file.contract.ts`: the file served, or the one reason it is not (`baseFileVerdict`) |
| `src/changed-file/changed-pictures.ts` | which pictures a branch of a run changed — pure: those of one changed file, a rename as its two ends (`changedPicturesOf`, proved by `contracts/changed-pictures.contract.ts`), of every one (`picturesIn`), and the addresses each is read at before and after (`picturesServed`) |
| `src/repository/repository.ts` | which commit a read of a factory's repository takes, and which branch a run's work is on — pure, proved by `contracts/repository-asked.contract.ts` (`repositoryAsked`) and `contracts/run-branch-read.contract.ts` (`runBranchRead`) — with a page's token, a file's address and where a long line is cut |
| `src/file-before/file-before.ts` | which file is the before of a picture a closeout named — pure, proved by `contracts/file-before.contract.ts`: what decides it (`beforeBy`), which claims are kept, one before for one after (`beforesTaken`), and the `x-before` name of an `x-after` (`beforeNameOf`) |
| `src/say/say.ts` | words said to a running step (`wf say`) — pure: what the engine journalled (`Said`), who said them read back off the words (`saidBy`, `saidOf`, the frame's phrases `AGENT_OPENS` and `AGENT_WRITES`), what is refused before the engine is asked (`sayRefusal`), and how `wf get runs` and `wf decide` show them (`saidLines`) |
| `src/daemon/daemon.ts` | who ticks the store — pure: `daemon.json` read, judged against both clocks and a liveness answer (`daemonStanding`: none, unreadable, stopped, gone, stalled, ticking), the silence measured with `elapsedMs` (the runtime's, copied for the daemon's lease), how stale is stale (`staleAfterMs`), and what a refusal, a takeover and `wf get runs` say of it, and whether the store is up or down as `nemia watch` says it (`livenessLine`) |
| `src/timeline/timeline.ts` | where a run's time went — pure: each try's session and check on the clock, the totals per round and for the run, the wait for a run slot, and the sentence of a try that shares a session |
| `src/closeout/closeout.ts` | the closeout — pure: the schema a step is filed with (`closeoutSchemaOf`, a loop's target's `replies` included), reading the statement a session gave (`parseCloseout`), what of it a step declared and owes (`declaredOutput`), how `wf decide` prints that, and what every step is told about finishing |
| `src/retry/retry-ask.ts` | trying again — pure: how a person asks for another try (`wf retry`'s modes, its ask, `messageRefusal`), the tries a step's record keeps and what they have spent (`retriesSpent`, `signoffsSpent`), a record once a try is filed (`nextTry`), the model a continued session keeps, and the words for a try due and an answered one; what reads a step's standing (`retryable`, `retriesDue`) is `retry/retry.ts`'s, and `retryRefusal` `retry/retry-refusal.ts`'s |
| `src/retry/retry-refusal.ts` | what `wf retry` refuses — pure: `retryRefusal`, the ask read first, then the step's standing, each refusal a named phase asked in the order a person is told them |
| `src/retry/retry.ts` | a person's try from the run's side — pure: what may be asked (`retryable`), the tries due now (`retriesDue`), and what `wf get runs` and `wf decide` say of them (`tryNote`, `overBudgetLine`) |
| `src/step-ways/step-ways.ts` | what a step that stops on a person for itself answers (`stepBlocker`): why, and which ways out the run takes now (`stepWays`, proved), the one that keeps most of its work first |
| `src/waited-ways/waited-ways.ts` | the same for a run waited on, held until or joined as a part, that never succeeds without a person (`waitedBlocker`, `waitedWays`, proved) |
| `src/setup/setup.ts` | a run's setup — pure: its duties and where each stands (`setupOf`, `dutyStanding`), whether they hold the run (`setupHolds`), what a pass does about a missing workspace (`workspaceMove`), and the last failure and when to try again; `setup.verb.ts` beside it makes what is missing (`setUp`), and `brought-back.store.ts` takes a pruned mark back (`broughtBack`) |
| `src/duty/duty.ts` | a duty of a run — pure: its moves (`dutyMove`) and their diagram, how it is served (`dutyStands`), what holds (`dutyHolds`), what is late (`dutyLate`) and who may answer (`dutyWriteRefusal`); `duties.ts` beside it is a run's list of them: who holds each, what waits, and what a person reads (`dutyWords`) |
| `src/teardown/teardown.ts` | a run's teardown — pure: when it is due (`teardownDueAt`), where it stands (`teardownStanding`, `teardownDuty`), when the sweep looks again (`teardownLook`), what a person reads of each reason, and the teardown as served (`teardownOf`); `teardown.verb.ts` beside it is the sweep (`teardownOnce`, `teardown`) |
| `src/cap/cap.ts` | which queued tasks a pass lets start, the only ceiling on sessions since the runtime retired its own — pure: the pool each harness counts against (`POOLS`, `poolOf`), what holds a slot (`holdsSlot`), each task's momentum off the run records (`momentumOf`), and the tasks to admit under the ceiling, per pool, in order (`toAdmit`); **`runAdmitted`**, whether the cap on runs in flight leaves a run a slot, and which runs it holds (`heldRuns`), one run's step in a repository's own checkout at a time (`heldCheckouts`), and what is still in flight when a run is called off (`inFlight`) |
| `src/rest/rest.ts` | a finished run a pass may answer from memory — pure: what makes a run at rest (`atRest`), and which runs a task on the runtime's feed names (`evictedBy`) |
| `src/script-gone/script-gone.ts`, `src/script-gone/script-gone.store.ts` | a script a step names that its frozen folders do not hold — pure: the files a line names (`scriptsNamed`), the sentence (`scriptGoneWords`) and the line that prints it when it fails (`sayingOnFailure`); and what looks for them on disk as a step's line is filed (`lineSaid`, `scriptGone`) |
| `src/check/check.ts` | the check — pure: the command the run files on the command harness, the verdict, the contract |
| `src/workspace/workspace.ts` | what a worktree is given — pure: the `node_modules` plan, `.worktreeinclude`, and the line a step is told; where a step works and what a folder step is given (`workspacePlan`, `givenPlan`), where a step finds the run's inputs copied into its workspace, a folder or a worktree (`inputsGiven`), and which finished steps hand their work off on a pass (`handOffDue`) |
| `src/record/record.store.ts` | the run store under `WF_ROOT`: a run's id (`runId`), its record read and written (`runRecord`, `listRuns`), the files a person owns beside it — a cancellation, a pruning, each ask, approval and acceptance — and where a check's stderr and a run's inputs are kept |
| `src/view-fill/view-fill.ts` | a closeout's view and its gate's, filled over one output — pure: `viewsOf`, which a served try and a preview both call |
| `src/view-preview/preview.ts`, `src/view-preview/sample.ts` | a view's preview — pure: what is refused, by its part and its place, and the sizes (`previewRead`, `PREVIEW_SIZES`), the view filled with no run (`previewAnswered`), and the sample made from a schema (`sampleOf`) |
| `src/scan/scan-machine.ts`, `src/scan/scan-folder.ts` | the scan of what Nemia fills outside the store — pure: where the last one stands and what an event does to it (`scanPhase`, `scanMove`), and which folder it enters and what becomes of each (`scanReach`, `scanFate`) |
| `src/scan/scan.verb.ts`, `src/scan/scan.store.ts`, `src/scan/scan-worker.verb.ts` | the scan started, stopped and read (`ScanFiber`), its file, and the program its thread runs |
| `src/view-preview/sample-check.verb.ts`, `src/view-preview/sample-worker.verb.ts` | the sample checked against the schema in a worker thread, with its limits and its turns (`sampleChecked`), and the program that worker runs |
| `src/agents/beside/beside.ts` | the files written beside an agent's, its result schema and its two views — pure: each by its key (`BESIDE`), read off an agent (`besideOf`), and the views checked against the schema the agent has (`viewsJudged`) |
| `src/agents/agents.store.ts` | a run's agent files: where a step's rendered agent is kept in the frozen store (`agentFilesAt`), the render at `wf start` (`agentFilesOf`), and what the board's Agents page writes: an agent and its files (`writeAgent`, `removeAgent`, refused as `NotFound`, `Conflict` — with the steps that still name the agent as `details.users` — or `Invalid`), and the agents it lists (`agentPlaces`, `listAgents`, `findAgent`) |
| `src/agents/read.store.ts` | the agents read: every agent a workflow's steps may name, in its own folder and its places (`agentsFor`), the agents of one folder (`loadAgents`) and an agent's version (`agentVersion`), with a person's custom instructions for each (`customInstructionsFile`, `readCustomInstructions`); one level above the bottom of the store's tree, on the skills read alone |
| `src/daemon/ceilings.store.ts` | the ceilings the last pass ran with, the one row of `pass_ceilings`: written by the tick when they change (`recordCeilings`) and read (`lastCeilings`) |
| `src/daemon/daemon.store.ts` | the two ceilings read from the settings (`ceilings`), and `daemon.json` read, judged by `src/daemon/daemon.ts`, and written: the store taken, held, beaten and let go (`takeStore`, `beat`, `releaseStore`), each stamp with its monotonic reading (`instantNow`) |
| `src/feed/feed.store.ts` | the feed's table: its rows read and appended to through the Feed door (`FeedDoor`, `feedDoorAt`), a cursor refused where it is no row id, a feed file of before the table imported once (`feedImported`), and this process's one fold of it (`feedPass`) |
| `src/feed/answer-acts.ts` | the answers people gave on a run as the feed's one-shots — pure: each approval and each loop accepted said `Approved`, each retry with words and each no at a gate of files said `Answered`, with who gave it and whose decision they say it was (`answerActs`) |
| `src/feed/asked.ts` | what a step's line that waits on a person says of the wait — pure: what blocks it and its two counts (`askedOf`, `askedIn`), and the end of the line as it is printed (`blockersLine`) |
| `src/feed/line-owed.ts` | whether the feed owes a line, by the word and its codes, the note and what blocks (`lineOwed`, proved by `contracts/line-owed.contract.ts`; `owed`) |
| `src/feed/cursor.ts` | the feed's cursor as a reader holds it — pure, proved by `contracts/feed-cursor.contract.ts`: the text of a row id (`feedCursorText`), and a cursor read against the feed's end as a row, `expired` or `refused` (`feedCursorRead`) |
| `src/feed/denied-once.ts` | a refused call as the feed's one-shot — pure: `ToolDenied` or `ToolUnchecked` (`denialOnce`), the key every one-shot is counted under (`onceKey`), and the `ToolDenied` lines a call later found unjudged gives back (`takenBack`) |
| `src/feed/feed.verb.ts` | the feed's one verb and its live readers: a pass's lines, a daemon's start, the teardown sweep's processes ended and the keeper's failing beats written once — appended, logged and published to the process's hub (`emitFeed`, `emitDaemonStarted`, `emitStoreLines`, `FeedHub`, `feedHubLayer`) — and read as they come, from the hub where it can and the file where it must (`followFeed`, `FEED_FOLLOWERS`) |
| `src/following/following.ts` | one step's session followed live, pure: the moments a follower is handed (`StepMoment`), and where a following goes each time the step is read again — another attempt, a wait on the feed, or its end (`nextOf`) |
| `src/following/following.verb.ts` | one step's session followed live across a person's answer, the next turn and a try, waking on the step's lines of the feed between them (`followStep`) |
| `src/meter/tally.store.ts` | a pass counted as it runs: the time in each phase (`within`, `metered`), the run records read, and the bytes and processes counted by its thin wrappers (`countRead`, `execCounted`); at the bottom of the store's tree, open only during a pass |
| `src/frozen/frozen.store.ts`, `src/frozen/files.store.ts`, `src/frozen/sweep.verb.ts` | what a run froze, kept once by the digest of its content (`FrozenDoor`, `workflowFilesOf`): its records and what the sweep lets go of, the bytes in `frozen/<hex>/` being the layer's (`src/store-files/frozen-files.store.ts`), and the sweep of what no run names (`frozenSweep`) |
| `src/store-files/` | the one layer that keeps the store's files: the classes of what the store keeps, where each lives and what stays in files (`store-files.ts`), the paths and what is done on them (`paths.store.ts`), what the run writes in a step's files folder and what is there (`step-files.store.ts`), a run's inputs, work, cache and worktrees, a clone's cache and the inbox's markdown files (`run-files.store.ts`), what runs froze, written, read and removed (`frozen-files.store.ts`), the uploads (`uploads.ts`, their bytes `upload-files.store.ts`, their rows `uploads.store.ts`), the products' states and when a folder is listed (`products.ts`), one list of them all (`product-list.store.ts`, `product-list.verb.ts`, its selector `product-field.ts`), the removal of one (`product-removal.ts`), their rows (`products.store.ts`) and those a deleted run left (`products-gone.store.ts`), the folders a run leaves behind (`folders.ts`, their rows `folders.store.ts`) and what a step left in its own (`left.ts`), the sweep that lists them (`products.verb.ts`), the folder of old files earlier releases moved aside, and when it goes (`imported.ts`, `imported-folder.store.ts`), and what a run's page and a step's read of them (`read.verb.ts`) |
| `src/engine-output/sweep.verb.ts`, `src/engine-output/compact.verb.ts` | the daemon's daily pass over the output of ended runs (`outputSweep`), ten minutes after its first pass and once a day after, and the program it starts and waits on, which asks the engine's `compact`, so that no output is read in the daemon's memory |
| `src/record/places.store.ts` | where a folder run's steps work (`place: folder`): a step's directory under `runs/<id>/work`, made before it is filed with what its brief names copied in (`folderPlace.make`), and nothing to hand off but the files where the step left them; at the bottom of the store's tree beside `skills/read.store.ts`, and reads no git |
| `src/workspace/worktree.store.ts` | git and a repository run's worktrees: the `git` helpers, a step's worktree cut and merged (`workspaceFor`), what `.worktreeinclude` copies into it, its `node_modules` (`provisionDeps`), and the hand-off commit |
| `src/branches/branches.store.ts` | where a run's result branches stand, read off a `BranchReader` over the place's `standing`: whether each is merged and where it stands (`standingsOf`, `branchStandings`, `resultBranches`), and a parent run as its record and the standing say it (`parentRecord`) |
| `src/standing/standing.verb.ts` | where a pass's repositories stand, read once a pass (`passStanding`): one `standing` of the run's place for each repository, place and base branch, of the result branches of every run waited on there, within 15 s (`STANDING_DEADLINE_MS`); the reader the pass's `parentOf`, `runReady` and holds ask through (`standingReader`), and the heads its memo of runs at rest, its tips and a filed run's base are read from (`headsFor`), read afresh for a run that handed off on the pass. An unread `standing` reads as not merged, which `nemia decide` says; a wait reads none of it |
| `src/standing/standing.store.ts` | what the last pass read of where the branches stand, a row of `standing_places` for each repository and base branch, and in `standing_read` when: written by the tick alone, the rows that moved and no other (`writeStanding`, by `rowsMoved`), and decoded by its schema, a row that does not decode refused (`Invalid`) naming the repository (`readStanding`) |
| `src/meter/passes.store.ts` | the recent passes, the `passes` table: one added a pass (`recordRecentPass`) and read oldest first (`recentPasses`); and with it what the last one cost, the one row of `pass_cost` (`lastPassCost`) |
| `src/keyspace/daemon-state.store.ts` | the migration that makes the tables of what the daemon keeps for itself, and makes rows once of the files an earlier release kept it in |
| `src/keyspace/chat-tables.store.ts` | the migration that makes the tables of the chats, and makes rows once of the files an earlier release kept Nemia's chat in; where a file of marks does not read whole, what no mark names is taken as carried (`marksAssumed`, `src/chat/marks-assumed.ts`, proved by `contracts/marks-assumed.contract.ts`) |
| `src/keyspace/state-files.store.ts` | what those two share: an old file read at its place or where a cut open moved it, moved under `imported/state/` once it read whole, and named for the feed where it did not |
| `src/chat/chat.store.ts` | a chat's rows, the one reader and writer of `chat_lines` and `chat_reads`: all of a chat in one query (`readChat`), where its record ends (`chatStamp`), and one insert a line; a row that does not decode is refused (`Invalid`), naming it |
| `src/branches/merges.verb.ts` | whether each branch ahead of a run's base still merges onto it, by the place's trial merges (`mergesOf`): what a run's decision says under each branch ahead |
| `src/branches/changes.store.ts` | what a repository run's branches changed, as its place's `report` says on each read: with a decision's diffs (`changesOf`), or with none, its files and what they touched, a branch git no longer has read by its recorded tip (`branchesChanged`): nothing kept between reads, and an answer the place does not give said as not known |
| `src/object/changed.verb.ts` | what a run changed, merged or not (`runChangedOf`): each branch its decision shows (`branchesOf`) in counts and groups, with the commit it is at, the commit it is measured from and the pictures it changed, which the run's record read answers as its `changed` part |
| `src/changed-file/changed-file.verb.ts` | one picture a branch of a run changed, as it is at one of the two commits its change lies between, asked of the run's place (`CHANGED_FILE`): the api calls it by its name, and no command says it; a list kept may only say yes, and anything else asks the place again before it is refused |
| `src/changed-file/changed-lists.verb.ts` | the pictures each branch of a run changed, as its place reports them, and those of the 32 runs read last, kept by a caller that lives long (`changedMemo`) |
| `src/gate-files/gate-file.verb.ts` | one file a gate asks a yes for, as it is at one of the two commits the gate compared, asked of the run's place (`GATE_FILE`), each reason the gate does not let it be read refused in its own words: the api calls it by its name, and no command says it |
| `src/base-file/base-file.verb.ts` | one file of a run's repository as it was at the run's recorded base, asked of its place (`BASE_FILE`, the place's `read`), each reason it is not served refused in its own words: the api calls it by its name, and no command says it |
| `src/base-file/commit-file.verb.ts` | one file of a run's repository at a commit its caller judged may be asked (`fileAtCommit`), for `GATE_FILE` and `CHANGED_FILE`: its bytes, or the reason the commit gives none, in the words both share |
| `src/repository/repository.verb.ts` | the reads of a factory's repository at one commit: its files, a file's lines or bytes, the lines that match and the log, each asked of the place and refused by its cause (`REPOSITORY_FILES`, `REPOSITORY_LINES`, `REPOSITORY_CONTENT`, `REPOSITORY_SEARCH`, `REPOSITORY_COMMITS`) |
| `src/repository/fetched.store.ts` | when each repository's base branch was last fetched, and the fetch asked for one not fetched in the last minute, once for the reads that come together (`fetchMemo`, `freshened`) |
| `src/step-files/step-files.ts` | a file of a step as the api serves it — pure: the files a closeout named and those its folder holds (`filesNamed`, `filesHeld`, `fileHeld`), each with its size and state, and the address it is read at |
| `src/file-before/file-before.store.ts` | the files of a step's closeouts with their pairs laid on them (`filesPaired`), the facts read off the step's folder and asked of the run's place |
| `src/file-before/file-before.verb.ts` | a step's tries with the pairs of the files their closeouts named (`pairedTries`): what the api's read of a step serves where its files are asked |
| `src/artifacts/artifacts.store.ts` | the files a step hands over, copied out of its workspace (`collectArtifacts`), each it named that the run does not have, off the disk alone as the step signs off (`filesLacked`), those there for the step after (`filesHanded`) and one file of a step's folder, read by its name and never by a path (`fileIn`) |
| `src/folder/write.store.ts` | what the board's builder writes: a workflow folder from its steps (`writeWorkflowAt`, which `writeWorkflow` in `workflows.store.ts` calls), refused where it is no place the board lists (`workflowPlaceRefusal`) |
| `src/skills/skills.store.ts` | what the board's skill picker and skill page write: a skill copied from another folder of skills (`copySkill`), and a skill made or changed (`writeSkill`), refused as `NotFound`, `Conflict` or `Invalid` |
| `src/skills/read.store.ts` | the skills read: where a workflow's agents and skills are looked for (`lookupRoots`), each skill an agent may give (`skillsFor`, with the package's builtin skills, `BUILTIN_SKILLS`, found last), a skill's rules (`readSkillRules`), its version (`skillVersion`), an agent card's entries (`cardSkills`) and whether a skill is told whole (`preloads`); at the bottom of the store's tree |
| `src/skills/listed.store.ts` | the skills a harness lists of a folder a session starts in or beside (`projectSkillsIn`), a workspace, a volume or a run's home; at the bottom of the store's tree |
| `src/real-path/real-path.store.ts` | a path as git names it, every link followed as far as it exists (`resolved`); at the bottom of the store's tree |
| `src/plan/plan.store.ts` | a plan folder's cards read from disk (`readPlan`) |
| `src/config/config.store.ts` | the `WF_` environment, each variable an Effect `Config` with its default, read by a plain reader that refuses a value the variable does not take by name, exit 2 (`wfRoot`, `maxConcurrent`, `maxRuns`, `verifiesRest`); at the bottom of the store's tree, and reads no disk |
| `src/inbox/inbox.store.ts` | the inbox's cards read, filed, queued, dropped (`readInbox`, `addToInbox`, `queueInInbox`, `dropFromInbox`) through the Card door (`CardDoor`, `src/cards/cards.store.ts`), and a path named as a card (`inboxNameAt(home, path)`) |
| `src/factory/factory.store.ts` | the factories on disk (`factoriesDirAt`): read, a file that does not decode listed with why (`readFactoriesAt`), one read for a start (`readFactoryAt`), filed through a hidden file linked onto its name (`addFactoryAt`), given workflows and relieved of them, hired into and fired from, the file rewritten whole (`attachWorkflowAt`, `hireAgentAt`, `fireAgentAt`), removed (`removeFactoryAt`), each taking the store's root first, called by the Factory door alone |
| `src/factory/harness-folder/harness-folder.ts` | where a harness keeps what it writes for a named factory (`harnessFolderOf`, `<store>/factories/<factory>/harness/<harness>`), the host's folder: its server-state reads, its sign-ins and its unwalled sessions run under it, and its walled ones are started from it and leave their transcripts in it (`harnessFolderFor`: none for the default factory or a harness that declares no folder), pure |
| `src/factory/rules/rules.ts`, `rules.store.ts` | a factory's rules — the file's name and where it is kept (`FACTORY_RULES_FILE`, `rulesFile`) and what it may not open with (`factoryRulesRefusal`), pure; read without throwing, written whole and removed (`readRules`, `writeRules`, `clearRules`), store |
| `src/factory/words.verb.ts` | `nemia factory words` (`FACTORY_WORDS`), the one command that reads a factory's rules and instruction and writes one part of them a call, and the reads and writes of each part it calls (`factoryRules`, `ruled`, `factoryInstruction`, `instructed`, `placed`) |
| `src/runtime-client.ts` | the runtime client, the one file that imports agent-runtime: the engine (`engine`, over the runtime's `Engine` service as a layer; `engineOf` over any such layer, as `testEngine` of `agent-runtime/testing` gives one to a test), which files every task `queued` and is built with no ceiling, the harnesses it runs (`HARNESSES`), `nameFor`, the lifecycle as data the board draws (`lifecycleGraph`), and the runtime's types, passed through |
| `src/views/views.verb.ts` | the programs `taskPhasesRead`, `checkReportsRead`, `refusalRead`, `parentRead` and `parentsRead`; what the engine's views of a run's tasks say: whether its closeout was asked and signed (`closeoutAsked`), its check's exit (`exitVerdicts`), what it consumed (`consumption`), its closeout (`closeoutOf`), and a parent run (`parentRead`) — what a consumer that words a step as `wf get runs` does uses off the views it already has, with no `logs` call |
| `src/views/views-words.ts` | a step's phase off its view (`phaseOfView`), and the words `wf get runs` and `wf decide` say of how its session ended (`endWords`, `wordOfView`) — pure |
| `src/start/start.verb.ts` | a run started (`wf start`), refused before a byte is written: the program `startRun` |
| `src/plan/plan.verb.ts` | a plan's cards started (`startPlan`) |
| `src/inbox/inbox.verb.ts` | an inbox card started (`startFromInbox`), and a queued card started by the tick (`startQueued`) |
| `src/tick/tick.verb.ts` | a step over the runs it is given, or every run not finished: the engine's pass and the queued tasks it reported admitted, the runs reconciled (`tickStep`), and `tickRun`, the step over every open run |
| `src/tick/advance.verb.ts` | a pass over one run (`advanceRun`), which writes its record, and what a pass filed and never wrote down, adopted |
| `src/tick/file.verb.ts` | what a pass files a step with: the first steps given what the runs they waited on and read concluded (`handedOf`), and the step as it is told (`toldOf`) |
| `src/rules-told/rules-told.ts`, `rules-told.verb.ts` | the rules of its factory a session at work is owed (`rulesOwed`), when it can be told with no wait (`tellAt`) and in what words (`rulesWords`), pure; and the pass's telling of them, a few sessions a pass (`tellRules`) |
| `src/line-diff/patch.ts` | the unified diff between two texts (`patchOf`), cut past a bound, which the audit log and a telling of rules draw — pure |
| `src/frozen/rules.store.ts` | the text of rules a session was told, kept in the frozen store by its digest (`rulesFilesOf`, `rulesKept`) |
| `src/cap/cap.verb.ts` | the runs the cap on runs in flight holds between passes (`runSlots`) |
| `src/meter/meter.verb.ts` | the engine metered, each verb counted in its phase (`meteredEngine`), and a pass's cost (`costOf`) |
| `src/cancel/cancel.verb.ts`, `src/retry/retry.verb.ts`, `src/gate/gate.verb.ts`, `src/say/say.verb.ts`, `src/wait/wait.verb.ts`, `src/round/round.verb.ts` | what a person asks of a run: the programs `cancelRun`, `retryRun`, `approveRun`, `sayRun`, `roundRun`, `acceptRun`, `hold`, `unhold` and `release` (`src/wait/release.verb.ts`) |
| `src/forget/forget.verb.ts` | a run forgotten (`wf rm`): the program `forgetRun`, and what it would forget of the engine's tasks of each run, counted dry for `wf prune` (`runsForgetting`) |
| `src/forget/forgetting/forgetting.verb.ts` | the engine's tasks of a removed run forgotten through the runtime's `forget`: by `wf rm` (`forgetTasks`), and by the tick for what had not settled (`finishForgetting`); asked dry by `runsForgetting` (`engineForgetting`) |
| `src/forget/own/own.ts`, `src/forget/own/sweep.verb.ts` | the tasks Nemia files for itself, of no run: which may be forgotten, pure (`jobsLetGo`, `programsLetGo`, proved by `contracts/own-tasks.contract.ts`), and the daemon's sweep that forgets them and removes their records (`ownTasksSweep`) |
| `src/forget/prune/prune.verb.ts` | a finished run's worktrees pruned (`prune`, `wf prune`) |
| `src/forget/prune/left-behind.verb.ts` | what a finished run left running ended by the teardown sweep, said on the feed, and the processes that hold a worktree answered (`endLeftBehind`, `LEFT_GRACE`) |
| `src/list/list.verb.ts` | what a person reads of the runs: `wf get runs` (`list`) |
| `src/decide/decide.verb.ts` | what a person reads of a run: `wf decide` (`decideRun`) |
| `src/decide/decision.verb.ts` | a run's decision, the one read model of it (`decisionRead`, `runDecision`): objects' `RunDecision`, which `GET /api/runs/:runId/decision` serves and `wf decide` prints its screen off |
| `src/runner.ts` | the package's root: each name it exports re-exported by name from the file that holds it, and nothing else |
| `src/meter/meter.ts` | what a pass costs — pure: its phases (`PHASES`), its cost composed (`passCost`), the passes of an interval (`addPass`, `summaryDue`), and the line `wf up` says once a minute and the breakdown `--stats` prints (`summaryLine`, `breakdownLines`) |
| `src/feed/feed.ts` | the feed of what the tick judged — pure: the line, a run's, a daemon's (`startedLine`) or the store's (`storeOnce`, its pause put and lifted; `leftEndedLine`, a finished run's processes ended; `unkeptLine`, the keeper's beats failing), the fold of the lines and what a pass owes it (`foldFeed`, `feedChanges`), a line in words (`src/feed/said.ts`), and a run's steps as the feed says them (`feedWords`); the file is `src/feed/feed.store.ts`'s |
| `src/proposal/news.ts` | what the feed says of a proposal as it is filed or moved — pure: the reason and the wait (`proposalNews`) and its line (`proposalLine`) |
| `src/watch/selector.ts` | the feed's selector grammar — pure: the keys a selector may name (`SELECTABLE_KEYS`, the labels and the reserved ones, which no label may take: `labelKeysRefusal`), every malformed form refused by name (`selectorsRefusal`), the parse of checked text (`parseSelectors`), what a line offers a selector (`selectableOf`) and whether it is selected (`selects`) |
| `src/cli/main.ts` | the verbs' table: `main`, which looks up the command in the table and runs it, or prints the help; and the runners of the commands the CLI runs itself (`RUNS`): `wf tick`, `wf up` and `wf watch` — with its liveness (`livenessLines`) — and `wf rm` and `wf prune` |
| `src/controller/run.verb.ts`, `factory.verb.ts`, `program.verb.ts`, `nemia.verb.ts`, `subscription.verb.ts` | the controllers, one loop and its pace per kind they own (`runController`, `factoryController`, `programController`, `nemiaController`, `subscriptionController`), each calling the pass that stays in its kind's folder; started by `up`, listed in `docs/architecture.md`, *The controllers* |
| `src/daemon/log.ts` | where the daemon's log is kept and what a read of it is of — pure: the place (`daemonLogPlace`), the unit off a cgroup (`unitOf`), how many lines or the refusal (`daemonLogAsked`), a position's spelling and what `journalctl` is given |
| `src/daemon/log.store.ts` | what this process sees of its own output (`outputSeen`), and a page of systemd's journal by `journalctl`, stopped once it is full (`journalRead`) |
| `src/daemon/log.verb.ts` | a page of the daemon's log (`daemonLog`), the machine it reaches given as `DaemonLogHost` |
| `src/daemon/up.verb.ts` | the daemon's loop, one for its two kinds, the api's process and `wf up`: `up`, which takes the store's lease in its scope and lets it go as the scope closes; `holdUrl`, which writes into the lease where the api serves; and `runMain`, which runs either as the process's command |
| `src/cli/flags.ts`, `src/cli/start.ts`, `src/cli/runs.ts` | what the CLI's verbs and runners share: the help, a usage refusal, a person's yes; the runners of `wf start` (a brief, or a folder of cards) and `wf inbox add`, which read the files and folders their command line names; and the runners of `wf agents custom`, `wf rm` and `wf prune` |
| `src/command/commands.verb.ts`, `src/command/entry.verb.ts` | the command table, the in-process CLI's: every entry listed once in `nemia`'s help order (`COMMANDS`, `TABLE`, `RAN`), each defined in its feature's folder (`src/<feature>/commands.verb.ts`: `retry`, `revisions`, `say`, `list`, `cap`, `roster`, `object`, `stats`, `series`, `steps`, `cancel`, `wait`, `forget`, `pause`, `tick`, `watch`, beside `gate`, `inbox`, `labels` and `start`); an entry's two shapes (`Command`, `Ran`) and what the entries share (`checked`, the selector and label flags) |
| `src/start/commands.verb.ts`, `src/inbox/commands.verb.ts`, `src/factory/factory.verb.ts`, `src/custom/custom.verb.ts` | entries of the command table: `wf start`, a folder or a brief (`START`); `wf get cards`, bare, `add`, `queue` and `rm`, and a card's page, which the api alone serves (`INBOXES`); `wf factory add`, `attach`, `detach`, `hire`, `fire` and `rm` (`FACTORIES`); `wf agents custom` (`AGENTS_CUSTOM`) — each its usage, help, arguments, handler and route |
| `src/steps/commands.verb.ts`, `src/agents/library.verb.ts`, `src/skills/skills.verb.ts`, `src/workflows/workflows.verb.ts` | entries of the command table the api alone serves, each with why (`only`): a run's page and its steps' files, path and conversation (`PAGES`); the agent library's writes, removal, try and read (`LIBRARY_ENTRIES`); the skill library's read and writes (`SKILLS_READ`, `SKILLS_WRITE`); the workflow builder's reads and writes (`WORKFLOW_ENTRIES`) |
| `src/cli/exit.ts` | what `nemia` exits with (`exitCodeOf`) and prints of a refusal (`refusalWords`), imported by each bin, `bin/nemia.ts` and its alias `bin/wf.ts`, before the package |

The package's contract is its `exports`: `agent-orchestrator` (`src/runner.ts`), `agent-orchestrator/run` (`src/run.ts`)
and `agent-orchestrator/workflow` (`src/workflow.ts`); the root exports the refusals by kind, which the api answers by kind:
`NotFound` 404, `AlreadyExists` and `Conflict` 409, `Invalid` 422, `Forbidden` 403. Since 2026-09-23 `./workflow` is the format alone, pure, and what reads a
folder from disk — `loadWorkflows`, `loadAgents`, `agentUsers`, `agentVersion`, `workflowDescription`, `workflowFolder`,
`workflowBody`, `workflowsIn` — is exported from `agent-orchestrator`, where the api's imports of them moved (`docs/architecture.md`).

The store, under `WF_ROOT` (`~/.agent-workflows` unless it is set). It is read once, as the package loads (`wfRoot`), and must be an
absolute path: a relative or empty one is refused by name, exit 2, since each process would read a store under its own working directory.

The store keeps the package's former name on purpose. The package became `agent-orchestrator` on 2026-09-23 and the
store did not follow: every run record, the inbox, the feed and its cursors, the daemon's lease in `daemon.json` and the
engine's board under `engine/` are read at this path, and a new default would orphan them all. `WF_ROOT` keeps its name
for the same reason, and so does the `wf` command.

| path | |
|---|---|
| `db/state.db` | the store's keyspace: a run's record, the tick's to write — `slotHeldAt` among it, once the cap on runs in flight held the run, and `gates` from its start; beside it the claim it holds on its card and a person's asks — retry and round asks, approvals at a gate, and acceptances of a loop out of rounds; a person's markers are records beside it, in the run's row of the `runs` table (`cancelled`, `pruned`, `hold`, `unheld`, `lifted`, `assignee`, `unassigned`, `labels`, `refresh`), its words in `run_said`, and `nemia delete runs`'s in `run_forgetting`; the factories, their access, servers and status are rows of tables of their own (`factories`, `access`, `servers`, `applied`), as the frozen store's, the conversions' marks and the definition index are |
| `imported/` | the old files earlier releases moved aside as their records became rows. No release reads them again, but that an open cut short as it moved `imported/state/` is finished by the next. The daemon's disk sweep says the folder on the feed once, with its size and its date, and removes it seven days later; an empty file `imported/keep` keeps it, and `nemia doctor` names it and its date. `docs/database.md`, *What stays in files*, says what the store keeps in files and why |
| `runs/<id>/` | the run's own files, outside every git workspace: `inputs/` (`wf start --input`, and `inputs/cards/` for `--card`) and `artifacts/<step>/`, each mounted read-only on the steps of a run handed this one (`--from`); a folder run's (`place: folder`) steps work here too, in `work/<step>/`, each given a copy of what its brief names in `work/<step>/given/` |
| `frozen/<hex>/` | what runs froze, kept once under the digest of its content and read-only (`FrozenDoor`); its row is `<hex>` of the `frozen` table, which the records of the runs that name it point to. The daemon's sweep removes it once no run names it and a day has passed since it was last kept |
| `inbox/` | the workflow folders a card names. Cards are rows of the `cards` table: a Markdown file put here is not read and not removed, and `nemia doctor` counts such files and says that `nemia inbox add` files one as a card |
| `factories/` | a factory each, the row `<name>` of the `factories` table holding `{ "repos": [...], "workflows": [...], "hires": {...} }`, `wf factory add`, `attach`, `detach`, `hire` and `fire`'s to write and `nemia delete factories/<name>`'s to remove; the default factory is no file |
| `daemon.json` | the store taken by one `wf up`, its to write alone: pid, start, cwd, interval, last completed pass, `stoppedAt` once it stopped, and what its engine holds and serves (`holder`, never a secret) (`src/daemon/daemon.ts`) |
| `pass_cost` and `pass_ceilings` tables (`db/state.db`) | what the last pass cost, and the ceilings it ran with, by which `wf get runs` and `wf decide` judge the cap on runs in flight: one row each, the tick's to write. A release before kept them in `tick-stats.json` and `tick.json`, made rows once as the store is first opened and moved under `imported/state/` |
| `standing_places`, `standing_read`, `passes`, `schedule_tries` and `program_tasks` tables (`db/state.db`) | what the daemon keeps for itself, each written by it alone: for each repository and base branch, the place's `standing` answer on the last pass or the words it was not read with, and when; the last 150 passes; each schedule's last try; and the task of each program. A release before kept them in `standing.json`, `tick-recent.json`, `schedules/` and `programs.json`, made rows once as the store is first opened and moved under `imported/state/`; one that did not read stays where it is, and the feed names it once |
| `chat_lines` and `chat_reads` tables (`db/state.db`) | a chat with a long-lived agent, under its name (Nemia's is `nemia`): a row for each line, in the order they were written, and how far the person read. A release before kept Nemia's in `nemia/chat/`, made rows once as the store is first opened and moved under `imported/state/`; a file that did not read whole stays where it is |
| `feed` table (`db/state.db`) | what the tick judged of each run and each step, a line each time it changed, and a line each time a daemon takes the store, one for each pause of the store put and lifted, the daemon's to append (`src/feed/feed.ts`, `src/feed/feed.store.ts`): what `nemia watch` reads and follows, and nothing decides on |
| `worktrees/<id>/run/` (`worktrees/<id>/<step>/` for a fork) | the run's line of work, or a fork's |
| `checks/` | each check's stderr |
| `engine/` | the engine's bodies and the harnesses' records; its tasks and their feed are rows of `db/state.db` (`src/task-events/`), which `ae` does not read |
| `workflows/` | your workflows, beside the repository's, as the board lists them |

`assess()` is pure and has no idea the runtime exists — the same split as the runtime's `decide`, one layer up. Every
file in `src/` and `bin/` is of one of five kinds, and `test/boundary.test.ts` fails the suite on a file of none. A file
in a feature folder (`src/<feature>/`) says its kind by its name — `x.store.ts` a store, `x.verb.ts` a verb,
`x.model.ts` a model (a context's entities as Effect Schemas, `docs/model.md`), any other name pure — and `src/cli/` is the
CLI's; a file at the top of `src/` is named in `PURE`, `STORE`, `VERB` or
`CLIENT`. **Pure** files (`tick/assess.ts`, `workflow.ts`, `check/check.ts` and the rest) import no runtime, read no disk,
spawn nothing, and import no file of the other kinds. **Store** files are the I/O beneath the verbs: they import
no runtime, never a verb and not the client, and load as a tree — `record/places.store.ts`, `skills/read.store.ts`
(the skills read), `skills/listed.store.ts` (the skills a harness lists of a folder), `frontmatter/markdown.store.ts` (the markdown files
under a folder), `real-path/real-path.store.ts` (a path as git names it), `meter/tally.store.ts` (the pass's meter) and `config/config.store.ts` (the `WF_` environment) at the
bottom, `agents/read.store.ts` (the agents read, and a person's custom instructions) on the skills read,
`folder/folder.store.ts` on both reads, `record/record.store.ts` on the bottom, the folders and the revisions,
`workspace/worktree.store.ts` on `record.store.ts`, `places.store.ts` and `tally.store.ts`, `folder/write.store.ts` on
`record.store.ts`, the two reads and the factories — and outside the store only the client and the
verbs beneath the CLI import them. **Verbs** use the runtime through the client: `runner.ts`, the root, which
re-exports; the tick (`tick/tick.verb.ts`, `tick/advance.verb.ts`) and the verbs, one feature each (`start/start.verb.ts`,
`decide/decide.verb.ts` and the rest), which import one another one way, with no cycle; and `src/cli/` and
the bins, `bin/nemia.ts` and its alias `bin/wf.ts` — a file of `src/cli/` reaches the package only through `runner.ts`, `workflow.ts` and
its own folder, and each bin only through `cli/main.ts` and `cli/exit.ts`, which it imports first, so a refusal thrown as the package loads exits 2 too. **The client**, `runtime-client.ts`, alone imports agent-runtime, a type included: the runtime is reached
through one client (`CLIENT` in the same test), which every verb beneath the CLI reaches, itself or through a
verb it imports, and which imports no verb. `test/layout.test.ts` holds the folders by the rule every
package keeps (`docs/architecture.md`, *Folders, in every package*): a concept at most `src/<concept>/<part>/` deep with no
count of its files, no folder named `utils` or the like, no two files that need each other's values, no source file that
imports a test, and a part's pure code imported from outside its concept through the part's face — its `index.ts`, or its
one pure file. A test sits beside the file it tests (`src/<feature>/x.test.ts`), and `test/` keeps the tests of the top-level
files and those across folders. Outside the package, the apps reach it through `agent-orchestrator`,
`agent-orchestrator/run` and `agent-orchestrator/workflow` alone (`test/contract.test.ts`), whose names
`test/entries.test.ts` pins.
`docs/architecture.md`, at the repository's root, states the rules and the layers they hold.
