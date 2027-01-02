# Operating the factory with its owner: a playbook

How the operator session has run Nemia's factory (its daemon and this repository's team) alongside its owner, written down on 2026-09-30
and revised on 2026-10-05 so that a supervisor agent, Nemia, can be built from it. It is a record of practice, not a design. Where a rule
here is only prose, *Traps met* and *What a supervisor agent needs* name the machinery that should hold it instead. *Where an instruction
belongs* says at which level each kind of rule lives; *Lessons of 2026-10-04 and 05* sorts that night's lessons by those levels.

## The role

The operator is the person's hands on the factory, and decides what they have left to it. It keeps the daemon running, watches every run,
reads what each agent hands on, brings each decision that is the person's in a form they can decide on, and carries their answer back to
the agent in words the agent can act on. It files, chains and restarts.

**Who decides what** is said once, in Nemia's own instruction (`packages/agent-orchestrator/nemia/agents/nemia.md`, *Who decides*; the
`operate` skill outside): a table by kind of decision under one word, Everything, Direction or Exceptions, and the list that always waits.
This factory's word, and which step's gate is whose, are in its instruction (`nemia factory words nemia`, *Involvement*). Read both before
answering anything.

**Every answer says whose decision it was**, by a flag and not in its message: `--own` where the operator decided it, a standing consent
included, and `--word-of owner` where it carries the person's word. A recap lists what the operator decided from that field alone,
`nemia get events -n nemia -l decided=own`, the lines `By` the operator, and shows apart the answers that did not say,
`nemia get events -n nemia -l 'reason in (Approved,Answered,Declined),decided notin (own,relayed)'`. The message still says what was chosen,
over what, why and how to undo it. This asks a user of the operator's own (*Retiring the stopgap operator token*): signed in as the
owner, `--word-of owner` is refused and the two cannot be told apart.

**Besides, the operator sees to:**

- tagging and installing a release where the table gives it to the operator (`nemia upgrade`, *After a landing*), at a gap, reporting
  `nemia version` in one line; re-arming the watch, re-reading a closeout;
- how to word the person's answer so an agent can act on it;
- what to verify before answering a gate or bringing it (trial merges, flaky tests) and what to park as a follow-up card;
- how to chain and parallelise the runs the person asked for, paced by the harness quota (see *Filing and chaining*).

## The loop

1. **Watch.** One `nemia watch` stream plus a daemon-liveness line, cut down to what needs judgement: a gate, a round, a failure, a
   landing, the daemon. Every line that reaches the operator wakes it, and each wake re-reads its whole context, which is the real cost
   of watching; routine transitions (`checking`, `verified ✓`, a step `done`) wake nobody. Two nets, and they are not the same net.
   `nemia watch -l` selects **at the source**, over the keys a line names and never its message — `-l waits=person` is every line the
   tick says waits on a person, and `-l reason=ToolDenied` a call denied. What no key names is the operator's own net below: a landing's
   note (`committed its merge`), a run that simply `succeeded`, and the watch's own liveness lines, which are printed whatever the
   selectors. Match that net on the status words after the run's id, never on the whole line, or a run named "landings refused…" wakes
   you on every transition. Re-arm the watch every time it expires (it lasts 30 minutes):

   ```sh
   cur=$(nemia watch --once | awk '/^cursor:/{print $2}' | tail -1)
   ( … the lease-liveness loop, printing only when it changes … ) &
   nemia watch "$cur" 2>&1 | awk '/^[[:space:]]*$/ || /watching from/ || /is now nemia/ {next}
     { rest=$0; sub(/^[^ ]+ +[^ ]+ +/, "", rest)
       if (rest ~ /awaiting approval|BLOCKED|input-required|failed|refused|over budget|succeeded|committed its merge|aborted|cancelled|stalled|error/) { print; fflush() } }'
   ```

   Filter with `awk` and `fflush()`, never `grep`: `grep` held each gate line in its buffer. Give `nemia watch` the `-l` for what a key
   does name, and the stream costs less before the pipe ever sees it.
2. **React** to each event. A gate (`awaiting approval`), a round (`input-required · BLOCKED`), a failed check, a landing, or a daemon
   line that is not ok needs action.
3. **After any gap** (an expired watch, a long answer to the person), list what moved before re-arming
   (`nemia get runs | grep -E 'awaiting approval|checking|input-required|running \('`): gates reached while nobody watched are the common miss.
   Never trust a remembered event; re-read the world.

On a store that runs a release, `nemia` is the installed one, `$WF_ROOT/releases/current/node_modules/.bin/nemia`, first on the PATH.
The checkout's `npx nemia` is refused there but for `version` and help (`trialRefusal`,
`packages/agent-orchestrator/src/release/release.ts`); `NEMIA_ON_INSTALLED=1` acts from the checkout knowingly, which the loop never
needs.

## Where an instruction belongs

An instruction is any rule a session is told: how to work, what to read, what to take care of. Each one belongs at exactly one level,
the narrowest at which it is always true. Put it higher and it leaks into work it does not fit; put it lower and it is repeated, and the
copies drift. When a rule can be held by machinery (a fence, a mount, a check, a test), hold it there and keep the instruction only as
the why: prose is not a constraint.

| Level | What belongs there | The question that places it | Where it lives here |
|---|---|---|---|
| **Agent** | How this kind of worker does its craft anywhere it is hired: its role, its method, its generic skills, its standing fence | Is it true for this agent in any factory and any workflow, another person's Java repository or a marketing factory included? | `packages/templates/sdlc/agents/<name>/` (the template the nemia factory runs on): its body, `skills:`, `tools`, fence |
| **Factory** | How work is done in this factory's codebase or domain, by every workflow and step: its rules, its tools, its traps, its own skills | Is it true of any step of any workflow that works here, whoever the agent? | the nemia factory's rules (`nemia factory words nemia`, Settings › Rules), told to every step whatever its harness: a rule every step keeps goes there, never in a file of the factory's home; the home, in its tree out of git: its skills (`.claude/skills/`) and its settings, changed only by the operator's hand edits, recorded where the operator records them; and the facts beside the code: the root and package `CLAUDE.md` files, `docs/architecture.md`, the repository's `.claude/skills/` |
| **Workflow** | How the steps of one process fit together: their order, what flows between them (handoffs: `produces:`, `consumes:`; artifacts, `## From run`), gates, loops and rounds, budgets, the checks a step's work must pass, the ending | Is it about how the steps relate, or what every step of this process must pass? | `packages/templates/sdlc/workflows/<name>/README.md` and each step's frontmatter (`produces:`, `consumes:`, `after:`, `loop:`, `rounds:`, `gate:`, `budget:`, `check:`) |
| **Step** | What one step of one workflow does that its agent's craft does not say: the words for this position, the skills it adds, the fence it tightens, the store folders it reads | Does it make sense only at this step's place in this workflow? | the step's body and policy in `<name>/<step>.md` of the workflow's folder: `packages/templates/sdlc/workflows/<name>/<step>.md` in the template, the factory's tree in the store (`skills:`, `reads:`, `disallowedTools:`) |

Around these four sit two more, which are not the factory's:

- **The system instruction** is Nemia's own, shipped with her: how to operate any kind of factory (the verbs, gates, cards, caps, pausing,
  empowering the agents). Nothing about software, git or tests: factories come from templates (software development, marketing) or are
  built from scratch.
- **The custom instruction** is the person's: their preferences (their cost line, their time zone, their language).
  It ships empty.

**How to place one, in order:**

1. Is it the person's preference? The custom instruction.
2. Is it how a supervisor runs any factory? The system instruction.
3. Is it true of this worker wherever it is hired? The agent.
4. Is it true of every step that works in this factory? The factory.
5. Is it how this process's steps fit, or what each must pass? The workflow.
6. Otherwise: the step.

**Examples from 2026-10-04 and 05:**

- *An implementer of a web change pictures the pages it touches, in light and dark, and names them as artifacts; the reviewer reads them.*
  This belongs to the **steps**: build's implement takes the pictures (the nemia factory's overlay on it, with the factory's own
  `pictures.ts`), its review reads them. Not Grace's or Agora's body
  (they are the template's seed), and not CLAUDE.md (too specific for every step of the factory).
- *The e2e asserts in the dark theme and takes no pictures.* This is the **workflow's** check: its command and the e2e's code.
- *Read `node_modules/effect/AGENTS.md` before touching code that imports `effect`.* The knowledge is Effect's own, installed with it;
  the pointer is the **factory's** rule, under *Effect* in the nemia factory's rules (`nemia factory words nemia`), which every step
  is told at its start. It is not on the agents, nor on a step.
- *Read with Read, Grep and Glob, never `grep` in Bash, and no `cd` but the bare one into the workspace, in a call of its own; `cat`, `head`, `tail`, `wc`, `cut` and `ls` only inside the workspace.* This is the **agent's** craft, true anywhere. Iris's
  vendored skill does not say it, so it goes in her body.
- *Argus reads the inbox's cards.* This is the stats-review **step's** `reads: [inbox]`, a mount held by machinery, not a sentence.
- *Install a release after the landings the factory should run on.* This is the **factory's**: Nemia building Nemia installs its own
  landings with `nemia upgrade`, which replaced the hand restart after a code landing. It is not Nemia's system instruction.
- *Ask the owner past about $80.* This is the person's **custom instruction**.

**Changing an instruction.** Change it at its level, through a card the factory builds, never by a hand edit nobody records. A step's
instruction reaches only runs started after it lands: a run freezes its workflow at `nemia start`. When a lesson comes out of a session,
say which level it belongs to before writing it anywhere.

## Review what was written

Every write the api takes is recorded: who made it, what it was aimed at, the words given with it (why a pause, an approval's message; cut at
300 characters), how it was answered and, where one exists, the command that takes it back. Nothing else of a request's body is kept. Read it with `nemia audit --user <name> --since 12h`, or on the board's Audit log page, a timeline by day whose rows say
what happened, link to what was written and, under *To undo, run*, offer the take-back command to copy. Only the owner reads it, entries are kept 30 days, reads and
previews (`--dry-run`) are not recorded, and a write made with `--local` never reaches the api, so it is not there.

A file of a factory changed outside Nemia (in an editor, by a script, over ssh) is in the same list, as *The workflow build was changed outside Nemia*: the
factory, the workflow, agent or skill, each file with its diff, and when it was noticed, about ten seconds after the last save, or when the daemon starts if it was stopped. The edit takes effect as it always did.
Nemia cannot know who made it, so the entry names nobody and `--user` leaves it out. It covers what a factory's definitions are read from in its own folder: everything under `factories/<name>/tree/`, and
its `RULES.md` and `NEMIA.md`. Your library and the repositories a factory works on are not watched. The diff is kept 30 days with its entry, so a secret typed into a definition is there too.

## Reading what an agent handed on

A step's closeout is read with `nemia step <run> <step>`: the daemon keeps its tasks as rows of the store's database
(`~/.agent-workflows/db/state.db`), no longer as journal files, and `ae` run on `~/.agent-workflows/engine` no longer reads them.
The entries of a task that settled more than three days ago are packed and compressed there: read them with `nemia step`, not by SQL.
A check's output is in `~/.agent-workflows/engine/runs/check/ae_<task_underscored>_1.log`
(read the `✖ failing tests:` block, not lines with `Error:`, which passing refusal tests print). A session's transcript, with its refused
tool calls, is the harness's own, under `~/.claude/projects/<folder>/<session>.jsonl`.

**The journals of before the move.** No release after the one that stopped importing them reads a journal file (`engine/tasks/*.jsonl`,
`engine/feed.jsonl`, `engine/feed.sealed.jsonl`, `engine/settled.jsonl`). A store that still holds one is refused (`NotImported`) the
first time such a release opens it, naming the files, what they are and the command that installs the release that imports them (item 11
of the local upgrade, below); nothing in the store is changed. The store is asked once, so stop every `nemia` process (the daemon, the
api, a long-lived CLI) before you upgrade: a very old one still running could write a journal file after, which nothing would read or say.

Never report what a closeout claims without checking it against git where git can say: the commits on the branch
(`git log main..<branch>`), the ceilings changed (`git diff main...<branch> -- .oxlintrc.json tools/guards/test/limits.test.ts`),
what was removed from tests (`git diff main...<branch> -- '*/test/*' | grep '^-[^-]'`), what a name still appears in (`git grep`).

Know what each step could and could not see. A reviewer that says "I could not read the pictures" or "my test run had not finished" has
not judged that part: read the pictures yourself, and treat the machine-run check as evidence and an agent's claim as a claim. Then fix
what stopped it (see *Empowering the agents*).

## Bringing a gate to the person

A gate whose decision is the person's (*The role*) gets a short formatted section, then one question. They decide from the message, without opening the board.

- **A spec (design gate):** the change in two or three lines; how it is proven (the tests, the fixture that must fail);
  the risks the architect names; what is open. Quote the agent where its words carry the decision.
- **A round (blocked):** the questions exactly as the agent wrote them, each option with what it means, and the agent's recommendation.
  A round arrives as data (`open` in the question shape): print title, body, options and the recommended one.
- **A landing:** what landed; the proof (checks, reviewer's verdict); the trial merge; the cost; the reviewer's
  findings in one line each, with the severity it gave them, and the follow-up card it files for the minor ones.
- **The operator's view:** agree or disagree with the agent's recommendation, and say why in a sentence. Disagree when a rule of the
  person's is at stake (a rule the person stated, the repository's CLAUDE.md, a cost line), never for taste. Agents' cost estimates have
  run 2–4× high on mechanical moves (estimated "past $80", landed at $15–31): say so when a cut is proposed on cost.
- **The question:** one `AskUserQuestion` per decision, the recommended option first and marked, each option saying what happens next.
  Several decisions may go in one call when they are independent (up to four). For a visual choice with no pictures yet, give text
  mockups in the option's preview.
- When the person asks what something means, answer that first, in plain words with a real example from their own runs or code, then
  bring the gates. Name things in the person's words, not the implementation's analogy (the cordon became pause and resume).

Show pictures when a gate is about how something looks (the implementer's PNGs from the run's artifacts), and say what the pictures cannot
show (motion, a live board).

## Before a landing gate is shown

A landing that fails its check costs a round and the person's time. Before showing one, or answering it:

1. **Open the pull request and read `ci` green.** The landing merges the run's own pull request on GitHub and refuses anything else:
   not a draft, based on main, its head the commit the review read, `mergeable`, and the `ci` context `SUCCESS` at that commit. Its
   address is in the message of the implement step's `pushed` condition. A red, pending or missing `ci`, or an unmergeable pull request, means a
   round first — an approval over one only spends a session and comes back `blocked`.
2. **Read the trial merges:** `nemia decide <run>` at an ending's gate says whether each branch merges onto main as it is now
   (`merges`), which runs in flight on main its branches conflict with and in which files (`others`, `collides`), and, after a landing
   its check refused, whether the merge was clean as text (`semantic`); the board's gate shows the same facts. A textual conflict with
   main means a round first.
3. **Order the landings ahead of it:** a run that `collides` with it will need a merge after whichever lands first.
4. **Know what a trial merge cannot see.** Two runs that merge cleanly can still fail together: a new guard on main that the other
   branch breaks, a name deleted on main that the other branch imports, or two changes that disagree on a meaning (on 2026-10-05 the
   journal cursor and the tick-pass card's read counts merged cleanly and failed two tests together). When main moved in the area the run
   touched, grep the branch for what main removed or now refuses.
5. **Order the collision.** When two runs conflict, land the one at its gate, unless the other is expensive or on its last round; then
   hold the ready one and have it merge main after.
6. **If it cannot land yet, hold it:** `nemia hold <run> --until <run> --why "…"` the moment you know, and tell the person why in one
   line; work parked with no run to wait on yet (folded into an intake not started) is `nemia hold <run> --why "…"`, which only
   `nemia hold <run> --off` lifts. An open gate is an invitation to approve.
7. **When the reviewer could not verify a rule**, verify it yourself in a scratch worktree before approving, and report what you ran.

Scratch worktree, never the main checkout:

```sh
git worktree add --detach "$S" <branch>
ln -s $REPO/node_modules "$S/node_modules"   # and each package's node_modules when it has one
# make the change that should break it, run the one test file, restore; then:
rm "$S"/node_modules; git worktree remove "$S"
```

## Carrying an answer back

Each of these answers takes `--own` or `--word-of owner` (*The role*); `nemia say` and `--round` answer nothing and take neither.

- **Approve:** `nemia approve <run> <step> --message "…"`, with `--answer <n>=<letter>` for each question its gate asks, as `nemia
  decide` numbers them: it is refused while one is open. The words reach every later step under *Approved* as data, not
  instructions: never relay procedure there.
- **Answer a round:** `nemia retry <run> <step> --message "…"`. Where the answer is the person's, mark what is their
  words and what is the operator's reading of them.
- **Tell a running session something:** `nemia say <run> <step> "…"`. It is handed over, not guaranteed read: a session about to sign off
  may never see it. If the step signs off without it, send the step back with the same words. Words for a step whose session has
  not begun (waiting on `--after`, a hold, an earlier step or a slot) are kept, and its session reads them once in its brief, under
  *Said before you started*: say them now rather than waiting for the step to run.
- **Send a landing back:** the gate's send-back goes to review (`nemia retry <run> review --message`). Review is read-only, so tell it to
  sign off with `again: true` and the findings for implement, one of them `serious` (its check refuses a round without one), which files the
  next implement round. `nemia retry --round` is only for a loop out
  of rounds. Fold small findings and owed changes into a round that must happen anyway (a merge of main), never a round for them alone.
- A spec, round or send-back the person answered keeps their exact choice; the operator adds only what makes it buildable (the file,
  the fixture, the measure, the data the step's fence kept it from reading).

## After a landing

- **The daemon is the api**, run by the login service `nemia.service` (a systemd user unit, written by `nemia service install`) from
  `releases/current/apps/api`: it holds the store (`~/.agent-workflows/daemon.json`, `by: "api"`), ticks it, and answers the board on
  8787. Find it by its lease, never by a name pattern: `nemia get runs`'s last line, or the `daemon:` line of `nemia version`, names the
  holder, its pid and the release it runs. A machine whose daemon still runs a checkout is moved once (*Moving the factory onto a
  release*).
- **A landing changes the checkout, never the daemon** nor a session at work. What landed reaches the factory at the next
  `nemia upgrade`, which the operator runs at a gap after the landings the factory should run on, whatever they changed.
- **Install a release:**
  1. Tag main's head in the owner's checkout, at a gap: `git tag nemia-2026.11.03 main`, dated, with `.2` for a second the same day
     (`nemia-2026.11.03.2`), and kept local: never pushed. `v<semver>` stays free for product releases.
  2. `nemia upgrade <tag>`. It exports the tag into `releases/<tag>` beside the running one and runs `npm ci`, `npm run build` and
     `npm run release:check` there on a trial store: minutes, and about 850 MB a release. Where a command fails it is refused with
     nothing changed, naming the command, its exit and its log. Otherwise it points `releases/current` at the tag and restarts the
     service through the take-over: it puts its pause unless a person's pause stands, holds the
     daemon's attached sessions at their next tool call and waits up to the timeout (`nemia pause-timeout`, 10m by default; `--timeout <d>` on
     `nemia upgrade` for this one) for their calls in flight, printing `Pausing: N sessions finishing a tool call, cut in M min`, cuts
     what is left, sends SIGTERM, starts the unit, and resumes once the new daemon has made its first pass. The new daemon resumes each
     of those sessions as the same try, told it was paused between two calls (or which call was cut), on the new release
     (`packages/agent-orchestrator/src/service/takeover.verb.ts`).
     **On a machine that cannot wall its sessions** (`nemia bare` says), the first upgrade onto a release that walls them is refused once,
     before the switch, with what to install. Install it and type the upgrade again. To go on with no wall instead, type these in order:
     `nemia pause` (each session parks at its next tool call), the same `nemia upgrade <tag>` (it goes on this time, and a person's pause stands
     through it; asked through the api, `nemia server upgrade <tag>`, it starts under the pause too), `nemia bare allow` (every session of the store may then read and write what your user can), `nemia resume`. Without the pause, a
     session the restart parks ends unstartable on the new release, for a person to retry.
     **Where AppArmor refuses bubblewrap a user namespace** (Ubuntu 24.04 and later: `nemia bare` says `setting up uid
     map: Permission denied`), `nemia bare` prints two fixes, after `sudo apt-get install bubblewrap` where the release's own copy was the
     one refused: type that install first, since the profile names `/usr/bin/bwrap` and does nothing for the release's copy. Then give the
     person the first fix alone, the profile `/etc/apparmor.d/bwrap`, which opens user namespaces to bwrap and nothing else, its lines pasted whole. The second, `sudo sysctl -w
     kernel.apparmor_restrict_unprivileged_userns=0` and its file in `/etc/sysctl.d`, opens them to every program of the machine: only
     where the profile does not do, and never both.
  3. Jobs and their checks are not paused, nor waited for — a landing's check waiting on CI among them: they run on, on the release
     they started on, since the take-over's pause has no timeout and the restart signals the daemon alone (`KillMode=process`), and
     the new daemon reads their results. Every new try, round or resume starts on the new release.
  4. Read `nemia version`: `current:` and `daemon:` name the tag, and `sessions:` counts the sessions at work by release and Claude Code
     version; the old release's count falls to none as its sessions end. `nemia get runs` says `on <tag>, claude <version>` beside a step
     at work, and the board's step inspector says what the latest attempt ran on. Report it to the person in one line.
  5. **To roll back,** `nemia upgrade <an older tag>`: a tag built already at the same commit is switched to without a rebuild. A tag
     moved since it was built is refused: tag the new commit with a new name.
  6. Nemia removes an old release from `releases/` by itself, once it is not current, not among the two newest, and nothing runs on it
     (`docs/architecture.md`). Remove none by hand, and keep nothing of yours there.
  7. **v1.125.0 is the last release that moves what runs freeze** (`frozen/<hex>/`, shared by every run): it converts the store on its first
     passes, and a later release refuses a store it did not (12). Before you upgrade to it from a release older than the frozen store, stop the
     daemon, copy `db/` and `runs/` to a place of your own, and take the store's size (`du -sk ~/.agent-workflows`): the conversion removes the
     runs' own copies, so without your copy of `runs/` there is no way back. The first pass after it converts every run once, tens of seconds
     for some hundreds of runs, and files nothing meanwhile; a run with a task at work is converted at once and keeps its own copies until
     the task settles. To roll back past it, put the copies of the database and of `runs/` you took back. Frozen content in `frozen/` goes
     once the last run naming it is deleted and a day has passed since it was last kept.
  8. **A release that drops Kine's table** (`kine`, the keyspace's first table) migrates `db/state.db` the first time a process opens it, and
     refuses the file, naming the release to open it with first, where a record of a kind the release before moved is still in that table. Before
     the upgrade copy the database to a place of your own and take its size (`ls -l ~/.agent-workflows/db/state.db`). The migration drops the
     table; the file keeps its pages as free space until it is rebuilt (`VACUUM`), which the compaction does by rule where a quarter of the
     file or more is free and at least 10 MiB: its sweep is every 5 minutes, so the file is rebuilt within minutes of the first open, and its size
     falls then, not before. Say both sizes in the release notes' upgrade line. **To roll back,** stop the daemon, move the copy to
     `db/state.db` (and remove `db/state.db-wal` and `db/state.db-shm`), then `nemia upgrade <an older tag>`: an older release finds no `kine`
     table in a migrated file. A run started after the upgrade is lost by it, and so is any change a person made since.
  9. **Once, after the release that copies each worktree's packages**: the worktrees cut before it share their package
     files with the clone, and can still change them. At a gap, with `nemia version` naming that release as the daemon's, move every
     clone's packages aside and delete them, those nested in a workspace too:

     ```sh
     old=$(mktemp -d ~/.agent-workflows/old-packages.XXXXXX)
     find ~/.agent-workflows/clones -name node_modules -type d -prune \
       -exec sh -c 'for m; do mv "$m" "$(mktemp -u "$0/XXXXXX")"; done' "$old" {} +
     rm -rf "$old"
     ```

     The next worktree of each clone waits for one install, about a minute. Nemia installs no repository of your own: where one is a
     factory's folder, run `npm ci` there.
  10. **Once, for the release that moves each server's header into a Secret.** Say these in its release notes.
     - **Before, on the older release**, list the headers your library's servers hold, by name alone:

       ```sh
       jq -r '.servers | to_entries[] | select(.value.headers) | "\(.key): \(.value.headers | keys | join(", "))"' ~/.agent-workflows/workflows/mcpservers.json
       ```

       A server no factory added (`nemia get mcpservers -n <factory>`, for each factory, does not list it) loses its headers' values, since a
       Secret belongs to a factory. To keep one, add the server to a factory first, or keep the value yourself.
     - **Before, copy the database, the library's file and the proposals' files** (`db/state.db`, `workflows/mcpservers.json`, `files/`)
       to a place of your own, the daemon stopped: the upgrade rewrites a header inside an open proposal's file where it lies. The copy
       holds every value in plain text: delete it once the release stands.
     - **Free disk**: as much as `db/state.db` beside it, and as much again in the temp folder. On a seeded store the upgrade took about
       0.3 s for 1,000 finished runs, and the rebuild within five minutes after it 0.2 s (`tools/store-measure/baselines/headers-moved1.txt`).
     - **After**, `nemia get secrets -n <factory>` lists the Secrets made, each named for its server with a key for each header, and the
       daemon's log says each as it is made. Where `nemia upgrade` restarts the service itself, it prints each server and header
       whose value was let go; after a restart by hand, run `nemia doctor`, which says them until the server is added to a factory or
       changed. A header of a server Nemia or a plugin publishes stays in plain text.
     - **What still holds an old value**: the files of runs started before it (`engine/runs/`), `imported/`, and any backup, until they are
       removed. Where a header is a real token, issue a new one and revoke the old. A new value asks a new sign-in of a server that signs in.
     - **To roll back,** stop the daemon, put the three copies back (`files/` whole, in place of the one there; and remove
       `db/state.db-wal` and `db/state.db-shm`), then `nemia upgrade <an older tag>`. A run started after the upgrade is
       lost by it, and so is any change a person made since.
  11. **Once, for the release that stops importing old files.** Say these in its release notes.
     - **A store that still holds a record an older release kept as a file must be opened by v1.124.0 first**: `nemia upgrade v1.124.0`,
       start the daemon, then upgrade again (v1.72.0 first where the record is a run). The runtime's journals (`engine/tasks/*.jsonl`, its
       feed and its settled marks) are such files, and a store already opened by a release that imports no other old file is asked for them
       too: the release it was last opened with imports them. Such a store is refused
       (`NotImported`), naming the files and this same command; the refusal changes nothing in the store, so the
       older release opens it as before. This advice was read from the source of those releases and has not been run on a real old store.
     - **`imported/` is removed seven days after the feed says it**, by the daemon's disk sweep. The feed says it once, with its size and
       its date, and `nemia doctor` names both. To keep it, `touch ~/.agent-workflows/imported/keep`, or move the folder out of the store.
     - **Stop every `nemia` process before the upgrade** (the daemon, the api, a long-lived CLI): the store is asked once for its journals.
     - **The copy of the runtime's old journals moves** from `engine/imported/` to `imported/engine/` as the store is first opened, and goes with
       `imported/`, whose seven days start again. It can hold old secret values, and a `keep` in `imported/` keeps it too: `nemia doctor`
       says so. Where it cannot be moved (a link, another disk, a full disk), the store opens all the same, and `nemia doctor` names the
       folder until you remove it by hand.
     - **A Markdown file put in `inbox/` is not read any more**, and is not removed: `nemia doctor` says how many are there. File each with
       `nemia inbox add <file>`.
     - **To roll back,** `nemia upgrade <an older tag>` after putting back a copy of `db/state.db` taken before: an older release refuses
       the migrated file. It needs no file of `imported/`.
  12. **Once, for the release after v1.125.0, which converts no old run.** Say these in its release notes.
     - **An old store takes two hops**: `nemia upgrade v1.125.0`, start the daemon and let it finish, then upgrade again. A store that
       still holds old files is asked for those first (11).
     - **Before the second hop, see that it has finished**: both rows `frozen` and `home` must be listed by

       ```sh
       sqlite3 ~/.agent-workflows/db/state.db "SELECT name FROM conversions WHERE name IN ('frozen', 'home')"
       ```

       A run that is not over, a failed one included, keeps its own copies and holds the conversion back until you cancel or delete it.
     - **Stop every `nemia` process before the second hop**: the store is asked once.
     - A store that still holds an unconverted run is refused (`NotImported`), naming the runs and these same steps, and nothing in it is
       changed. A run still named once v1.125.0 has finished has nothing left to convert: delete it there, `nemia delete runs <id>`.
     - **To roll back,** put back a copy of `db/state.db` taken before, then `nemia upgrade <an older tag>`.
  13. **Once, for the release that keeps the daemon's own state and Nemia's chat in the database.** Say these in its release notes.
     - **Leave no second process of an older release running**: `nemia upgrade` stops the daemon it restarts, and no other. An older
       process left running goes on writing the old files, which the new one does not read.
     - **Five kinds of files become rows as the store is first opened**: `standing.json`, `tick-recent.json`, `schedules/`,
       `programs.json` and Nemia's chat, `nemia/chat/`. They are moved
       to `imported/state/`, which the feed names with `imported/` and the daemon removes seven days later.
     - **The chat's old words stay in plain text** in `imported/state/nemia/chat/` for those seven days, and for as long as
       `imported/keep` is there. To remove them sooner: `rm -r <store>/imported/state/nemia`.
     - **A file that does not read stays where it is**, and the feed names it once, with why. Nothing reads it again: remove it once you
       have looked at it.
     - **Where a file of the chat's marks did not read whole** (`delivered.jsonl`, `answers-done.jsonl`, `asks-closed.jsonl`), each message
       or answer no mark names is taken as carried, and the feed says how many. So is each answer whose ask is
       missing, where `asks.jsonl` did not read whole. One that was still waiting for Nemia is not said to her: send it again.
     - **To roll back,** put back a copy of `db/state.db` taken before and the files of `imported/state/` at the store's root, then
       `nemia upgrade <an older tag>`. What was written in the chat since the upgrade is lost, by you and to you: copy what you want
       to keep from the board first. After the seven days the files are gone, and an older release starts with an empty chat.
  14. **Once, for the release that keeps what the last pass cost and ran with in the database.** Say these in its release notes.
     - `tick-stats.json` and `tick.json` become rows as the store is first opened, and are moved to `imported/state/`, which the feed names
       with `imported/` and the daemon removes seven days later. One that does not read stays where it is, and the feed names it once:
       remove it once you have looked at it.
     - **To roll back,** put back a copy of `db/state.db` taken before, then `nemia upgrade <an older tag>`: its first pass writes both
       files again.
- **Cut a product release** (`tools/release/README.md`). These are GitHub releases `v<x.y.z>`, apart from the local `nemia-*` tags
  above, which stay local and are never read as releases; nor is `v1-final` or a `legacy/*` tag. Each
  release publishes `@nemia/sdk` to npm at its version, once a person has published it the first time (*The package on npm* there).
  1. Every pull request into main carries one release label: `breaking`, `feature`, `fix`, `docs` or `internal`. The
     `release-label` check refuses none or several. A run's pull request gets its label from its card's `work=` label, through the
     factory's `pullRequestLabels`. Label a hand-opened one, or change a run's, with
     `gh api -X POST repos/{owner}/{repo}/issues/<n>/labels -f 'labels[]=<label>'`. A breaking change is relabelled `breaking` by hand
     before it merges.
  2. The `release` workflow keeps one pull request open, `release: v<x.y.z>` from branch `release`, whenever a pull request with a
     label other than `internal` has merged since the last `v<x.y.z>` tag. The bump is the highest of their labels; the first release
     is `v1.0.0`. Its body opens with what to do, then GitHub's notes, grouped by label, and lists the unlabelled pull requests apart.
     The workflow rebuilds it when main moves. After relabelling a merged pull request, run `gh workflow run release.yml` to rebuild
     it.
  3. Nothing to approve: the workflow dispatches `ci` and `release-label` on the release pull request's head, and those runs start
     with no approval. `ci` appears only once main's own `ci` has ended (`release-ci.yml` dispatches it then): where main's was green it
     stands on it and runs the guards alone, in minutes, and otherwise it runs every job. So before you merge, check that main has no
     red run left unfixed: a later green merge that did not reach the break does not show it. `gh workflow run ci.yml --ref main` runs
     every job. Their check runs do not count on the pull request, since a dispatched check suite is linked to none, so each
     run also posts its result as a commit status, `ci` and `release-label`, on the head: a status belongs to the commit, and is what
     main's protection counts there. Leave the runs that wait for approval alone: the workflow's own token
     pushed `release`, so its pull_request runs wait, and they are not needed. A rebuild after main moves dispatches both again on the
     new head, and so does `gh workflow run release.yml` where a check failed, was cancelled or is missing on the head.
  4. Once both are green, it is merged by whoever the factory's instruction gives releases to, or the owner where it gives them to nobody. The merge sets the root `package.json` version on main, and the `release` workflow's `tag` job tags
     `v<x.y.z>` on that commit and makes the GitHub release with the same notes, a draft its `upload` job publishes once the archives
     are attached. Where a workflow file changed on main before the job ran, the tag goes on the landing that changed it, or the job fails
     and its last line is the command to type (`tools/release/README.md`, `tag`).
  5. **Once, after the change that made this lands**, in this order: `nemia upgrade`, so the checks pass `WF_LABELS`; move the factory
     onto sdlc 2.1.0 with `pullRequestLabels="work=feature:feature work=fix:fix work=docs:docs work=cleanup:internal
     work=measure:internal"`. Then the owner turns on "Allow GitHub Actions to create and approve pull requests" (Settings → Actions →
     General); `ci` and `release-label` are both among main's required checks already. Runs started before the factory moved keep their frozen scripts:
     label their pull requests by hand.
  6. **Once, after sdlc 5.5.0 lands**: upgrade the factory onto it with `--set "labelValues=work=feature work=fix work=docs
     work=cleanup work=measure"`, the values `pullRequestLabels` reads, so `nemia inbox add`, the board, `nemia label` and `nemia
     start --label` refuse any other `work=` when it is written, rather than the run's push hours later.
  7. **Once, after sdlc 8.14.0 lands**: upgrade the factory onto it with `--set "requiredLabels=area work"` (add `initiative` only if every
     card of it belongs to one), so a card filed without one of them is still filed, and `nemia inbox add` and `nemia label` warn on stderr
     with the command that sets it. The values `labelValues` lists for `area` come with it, as step 6 did for `work`.
- **`npm install` in the main checkout**, at a gap, after a landing that changed `package-lock.json` or a bin: the steps' worktrees
  link the main checkout's `node_modules`. The daemon and its sessions no longer read it; check the tree stays clean.
- Never stop the daemon with the harness's task-stop, by a name pattern, or by a hand restart of the unit: `nemia upgrade` restarts it,
  and `nemia service restart` where nothing new is to be installed, each through the take-over.
- **How long a restart waits, and on what.** `nemia service restart` (and `nemia upgrade`'s restart) waits on the daemon's own
  sessions' calls in flight, up to the timeout (`--timeout <d>`, else `nemia pause-timeout`, 10m by default), then up to 90 s for the
  old daemon to let the store go, up to 90 s more for the unit to end that daemon's process (its `MainPID`), then up to 60 s
  for the service to tick, and the new daemon's first pass; never on a job or a check, a
  landing waiting on CI included. Each wait is said on its stderr as it waits: `Pausing: N sessions finishing a tool call, cut in M
  min`, `giving up on <run>'s <step>: …` once the timeout passes, and `pid N ticks the store: waiting for its first pass`. `nemia get runs`
  under its pause lists the jobs and checks too, which it does not wait on. A restart killed while it waits (`timeout`, ^C) leaves its
  pause standing only until the daemon's next pass, which lifts it (the daemon's log says so); `nemia service status` shows whether
  a pause still stands. A start that leaves the unit with no process is refused (exit 2) saying the service is not running and naming
  `systemctl --user start <unit>`, which starts it; the restart's pause stands until that daemon's first pass lifts it.
- **Main is fast-forwarded by the run**, not by hand: the landing add-on's program (`github`) merges the pull
  request on GitHub, then runs `git fetch origin && git merge --ff-only origin/main` in the owner's checkout where it is clean on `main` and
  behind it. Nothing is pushed afterwards, and GitHub deletes the head branch. Where the checkout is not clean on `main`, the merge stands and
  the program says so in the condition's words; the next landing brings it up.
- **A landing that failed:** nothing was merged and the checkout is untouched. The land step is a wait node: the landing program writes
  `landed` False with the cause, and beside it the ways out, which `nemia decide <run>` and the board list. A red `ci`, once re-run, and a conflict no refresh
  mends go back to implement by themselves, twice in all for a run; the third waits on you, says what was tried, and is sent back once
  more with `nemia refresh <run> --base --message "<what to fix>"` (the board's Send back) or checked again. A `ci` left red for a head the
  run's branch has since left is judged again by itself. This needs the daemon of the release that carries sdlc 20.3.0: install it before
  you upgrade a factory to that version, since an older daemon refuses `--message` and leaves each red to you. Where it was the pull
  request otherwise — a head that moved past the review — the person fixes the work on the run's branch, or cancels the run; `nemia retry <run> land --recheck` then makes the step's next try, which
  reads GitHub and git again. Where it was the fast-forward that was declined, the owner's checkout holds commits `origin/main` does not: bring
  it onto `origin/main` by hand, and the next landing does the rest. To approve before a landing, gate the review at the run's start
  (`--gate review`); the next review's pass is approved again by whoever approved the first: an approval is for one try.
- **A landing or a factory upgrade to take back:** *Undoing a landing or a factory upgrade*.
- **A failed landing:** the landing program writes `turn` and `landed`, and says in the condition's words which read refused: a pull request that
  is not the run's own, a draft, a head that is not the branch's tip, one that GitHub calls unmergeable, a result branch the head leaves out, a refresh that
  failed. `nemia decide <run>` and the board list the ways out of it, each a command to run or a step to take elsewhere. A pull request merged by hand reads as landed: nothing is merged twice, and a restart of the program lands
  nothing twice. A condition can be written by hand at any time (`nemia condition <run> land <name> --status True`), and the program leaves it alone; the board
  and `nemia get runs <run>` show that command, with why, only where the program is down, not started or absent, or the wait is past its hour. After the merge,
  the step waits on the condition `base-ci`, which the program `github` writes from main's `ci` at the merge commit: a refusal that says main
  is red there means the merge stands and main turned red. Read the jobs it names: re-run them where CI failed on its own account (a
  timeout), or land a fix; then `nemia retry <run> land --recheck`, and the program writes `True` once main's tip holding the merge is green. A
  message that no `ci` was reported at the merge means CI does not run on pushes to main for that factory: apply it with `--set
  landingWaitsOnCi=false`. A condition that stays `Unknown` with no change in its message means the program is not running or cannot read
  GitHub: `nemia get programs -n <factory>` says whether it runs, `nemia programs log <factory> github` what it printed last, and `gh auth status` on the daemon's machine whether its sign-in holds.
- **Upgrading a factory onto sdlc 8.0.0 retires Otto's land step.** From 8.0.0 the land steps of `build` and `quick` have no session and no agent: the
  `land` program lands each run, and Otto, his skill and his fence lines are gone. A run started on an earlier sdlc keeps Otto's land step in its frozen
  files, and after the upgrade his hire is gone: let every such run finish, or cancel it, **before** `nemia factory upgrade <factory> --to 8.0.0`
  (`nemia get runs` says which runs are still on a land step). After it, remove from the factory's overlays whatever names `otto` or the setting
  `landingCheckMemory`, which sdlc no longer has, and keep `landingRefresh`, `landingDerives` and `landingInstall` (the program reads them). The
  `localCheck` the program is handed holds no single quote.
- **Upgrade the daemon before a factory goes to sdlc 20.9.0, github-landing 2.6.0 or local-landing 2.3.0.** From these the landing programs have
  `landingInstall`, `landingRefresh` and `localCheck` run by `nemia exec`, which an older daemon lacks. No setting changes its name. The three
  commands now run inside the wall: they write the worktree and a cache of the run's own and reach the network, but have no `gh`, git or npm
  sign-in and an empty home, so a command that read `~/.npmrc` or pushed something must stop. Try one on a run first: `nemia exec <run> '<command>'`.
  A run started before the upgrade keeps the programs' files it started with.
- **Upgrade a factory onto sdlc 22 while nothing is landing.** Its add-on github-landing becomes `github`, and one program, `github`, takes over
  from `ci-watch` and `land`: `nemia factory upgrade <factory> --to 22.0.0 --add-on github`, on a daemon at 1.122.1 or later. Settings and roles
  are kept, and a condition keeps its name, so a run that waits goes on. A factory whose repository holds these templates (the nemia
  factory) sets `landingDerives` in the same command, since `released.ts cut` now builds the programs again too:
  `--set "landingDerives=packages/templates/released.json packages/templates/*/nemia.yaml packages/templates/add-ons/*/nemia.yaml
  packages/templates/add-ons/*/carried/*.mjs packages/templates/add-ons/*/programs/*/program.yaml"`.
- **Upgrade the daemon before a factory goes to github 4.2.0 or local-landing 4.2.0.** From these the landing program is shared: one process
  lands for every factory on the same version of the add-on, and `nemia programs log <factory> <program>` still reads one factory's lines. An
  older daemon refuses the upgrade, naming `shared`. Factories upgraded one by one run apart until their files match.
- **Upgrade the daemon before a factory goes to github-landing 3.1.0 or local-landing 3.1.0** (sdlc 21.3.0). From these the landing programs
  ask `nemia exec` with `--start-timeout` and `--memory-request`, which Nemia v1.122.0 and before does not know: its `nemia` exits 2, the
  landing reads that as the command's own failure, and hands every landing that runs one to a person (`turn` False `RefreshRefused`, or
  `landed` False `Failed` with local-landing). The add-ons' own `needs` cannot refuse 1.122.0 itself, so the order is yours to hold. Keep
  `landingInstallMemoryRequest` (1280Mi by default) and `landingCheckMemoryRequest` (2560Mi) at or under the daemon's `WF_MEMORY_LIMIT`: set
  the one your landing uses with `--set` as you upgrade where the limit is lower. An amount above it is refused, and the land step's condition
  reads `NotRun`, naming the setting, until one of the two is changed; the landing then goes on by itself. A land
  step whose condition reads `AwaitingRoom` waits for the machine's memory to run the command it names, ahead of every session that has not
  started: it goes on by itself once what is at work gives the memory back. One that reads so for long asks more than the machine can give:
  lower `landingInstallMemoryRequest` (github) or `landingCheckMemoryRequest` (local-landing), or stop a session.
- **Hold every factory's upgrade onto sdlc 20 until its machine walls its sessions.** From 20.0.0 sdlc's agents carry no deny of the store, its
  credential, the client's config or the `nemia` verbs about the machine: the wall holds them, and nothing does where sessions run bare. Type
  `nemia bare` on the factory's machine; where it says they run with no wall, install the one it names and type it again; only then
  `nemia factory upgrade <factory> --to 20.0.0`. From sdlc 20.7.0 (`countsOnWall`) the upgrade and its `--dry-run` warn, with what to
  install, where the machine cannot make a wall; they refuse nothing, so the order is still yours to hold.
- **Never touch the main checkout** (npm, git, a file) while a landing is checking in it.

### An upgrade that closes the server's environment to runs

From this release a run no longer inherits the daemon's environment (`packages/agent-orchestrator/README.md`, *What a run gets of the
daemon's environment*). **Before the upgrade**, since the release before cannot say it:

1. List the names the daemon holds, never their values: `cut -z -d= -f1 /proc/<pid>/environ | tr '\0' '\n' | sort`, the pid as
   `nemia daemon` says it. It cuts before it splits lines, so a value of several lines prints none of them.
2. Each token a step, a check or a program uses (`GITHUB_TOKEN`, `GH_TOKEN`, `NPM_TOKEN`): `nemia factory secret set <factory> <secret>
   <key>`, and name it in the `env:` of what uses it.
3. Each other variable a run needs (`JAVA_HOME`, `npm_config_registry`, a moved toolchain folder): add its name to `NEMIA_PASS_ENV`, by `nemia service install
   --env NEMIA_PASS_ENV=<names>` with the unit's other `--env`. The release before ignores it.
4. Sessions and checks lose the ssh agent: `SSH_AUTH_SOCK` reaches only programs and machine fixes, and the doctor does not say so. Where a
   step fetches or pushes over ssh with a key only the agent holds, list `SSH_AUTH_SOCK` in `NEMIA_PASS_ENV`.
5. An install that needs a token has `NEMIA_PASS_ENV` alone for now, which gives it to every run.

A sign-in kept in a file under the user's home (`gh auth login`, Codex's) is read as before, and `CLAUDE_CODE_OAUTH_TOKEN` still reaches
Claude Code's sessions, but no check or program. **After it**, `nemia upgrade` prints the doctor's `environment` piece where a token stays
behind: move it, then take it out of the unit. A job at work keeps the environment it started with, and each program is started again once.

### A harness update

The Claude Code the sessions run on is the Agent SDK's, pinned exactly in `packages/agent-runtime/package.json`
(`packages/agent-runtime/test/sdk-pin.test.ts`). A harness update is a card that bumps that pin; it moves every `sdk.d.ts:<line>`
citation with it (`sdk-citations.boundary.test.ts`), and lands like any change. Then install a release as above. The sessions at work
keep the Claude Code they started on, every new one takes the new version, and `nemia version`'s `sessions:` shows both while they
overlap.

This retires the hand bump of 2026-11-03 (`the-factory-s-sessions-move-yns7`, PR #577, `3893a3162`): pause, wait until no session
works, land, `npm install`, restart. None of it is needed now, and none of it is done again.

### A memory limit per session

A runaway test in one session can take the machine's memory; a limit on each session ends that process alone. Set it in the operator's
drop-in, `~/.config/systemd/user/nemia.service.d/memory.conf`, beside its `MemoryHigh=` and `MemoryMax=`:

```ini
[Service]
Environment=WF_MEMORY_LIMIT=6Gi
Environment=WF_CGROUP_PARENT=sessions.slice
```

`WF_MEMORY_LIMIT` is a Kubernetes quantity (`6Gi`, `512Mi`, `4G`): every session and check the daemon files without a `memory:` of its
step's runs under it. A step's `memory: 8Gi` raises or lowers it for that step's sessions alone; its check keeps the default limit, and asks the step's
`checkMemory: 256Mi` as its request where it names one (below). The runtime
runs each limited task in a transient scope of systemd's user manager (`systemd-run --user --scope`, `MemoryMax=` the limit,
`MemorySwapMax=0`, `OOMPolicy=continue`), so a process past it is killed by the kernel in that scope alone, and the attempt records the
kill, the limit and the peak. A step whose session or check was killed there says so in its note (the feed, `nemia get runs`, the run page),
naming the step's `memory:` to raise, or `WF_MEMORY_LIMIT` where the step names none: a check killed at the limit is no bug of the
change it checked. It needs systemd 253 or later with a user manager on cgroup v2: a daemon started with `WF_MEMORY_LIMIT` on a
host that cannot make such a scope refuses to start, naming the variable to unset.

**The scopes sit outside the service's cgroup.** A limited session's scope is the user manager's, not the unit's: the drop-in's
`MemoryHigh=11G` and `MemoryMax=13G` now bound the daemon and the api, and no longer the sessions together. Seven runs, each under its
own limit, can still pass the machine. `WF_CGROUP_PARENT` (optional, a unit name ending `.slice`) makes every scope in one slice, which
caps them together; give the slice its own cap, `~/.config/systemd/user/sessions.slice`:

```ini
[Slice]
MemoryHigh=11G
MemoryMax=13G
```

then `systemctl --user daemon-reload` and `systemctl --user restart nemia.service`. `nemia service install --size auto` writes such a
slice itself, `nemia-sessions.slice`, its `MemoryMax=` at the machine's memory less the floor (`WF_MEMORY_RESERVED`), and points the
unit's `WF_CGROUP_PARENT` at it; the hand-written slice above is the operator's alternative. A drop-in's `WF_CGROUP_PARENT` is read
after the unit and overrides it: the daemon then keeps the drop-in's slice, and `nemia doctor` judges that one. Without the variable
each scope is made in the user manager's root slice, bounded by its own limit alone. Sessions already at work when the limit is set keep running where they started:
only tasks filed afterwards are scoped. `nemia up` says the limit, and the slice, on its start lines.

### Admission by memory, and sizing an existing install

The daemon admits a session only while the memory it asks fits the machine above a floor kept for the daemon and the machine. What
each asks is `WF_MEMORY_REQUEST` (a Kubernetes quantity, `2560Mi`), else its limit; the floor is `WF_MEMORY_RESERVED`, else an eighth of
the machine, 1 GiB at least. A step that does not fit waits, and `nemia get runs` says so in its note: `waits for memory: needs 6Gi, 2.5Gi
free`. A server already installed keeps the settings its person wrote: nothing rewrites its unit. With a limit and no request, each
session asks its whole limit, so a machine sized for its sessions' limits may admit fewer than `WF_MAX_CONCURRENT`. A step's check asks
its own `memoryRequest:` where it names one (an item of `checks:`), else its step's `checkMemory:`, else `WF_CHECK_MEMORY_REQUEST`, else
`256Mi` (or `WF_MEMORY_LIMIT` where that is lower), never what a session asks. A check known to be heavy names its own amount. In a factory
on sdlc these are settings: `checkMemoryRequest` (`256Mi`) for every check that names none, `localCheckMemoryRequest` (`2560Mi`) for `local`,
`implementCheckMemoryRequest` (empty: the small default) for the factory's own `implementCheck`, to set at `2560Mi` where that command builds,
typechecks or tests, and the github add-on's `roundCheckMemoryRequest` (`2560Mi`) for `round`. Where the repository declares CI, `local` only
prints a line: empty its amount as you upgrade the factory, `--set localCheckMemoryRequest=`.
A request is not a limit: a check that outgrows it runs on, up to the daemon's `WF_MEMORY_LIMIT`. What it takes is off the memory available,
so the next passes admit less, and nothing at work is stopped for it; where the sessions together pass their slice's ceiling, the kernel
kills within the slice, and with no slice it may be anything on the machine. A check the machine killed is run again as its step's
`retries:` allow. So name an amount above the peak of a check you know is heavy.
Admission reads the slice the sessions run under (`WF_CGROUP_PARENT`) as well as the machine: a task waits for what the slice has left, too. A
check is admitted before any newer session, and a task that waits for memory holds its need against the lower-priority tasks behind it,
so a waiting check is never starved; less what the higher-priority tasks at work give back as they end, so a session still starts where the check
fits once those have ended. The install of a run's packages, filed before its step, asks `2560Mi` (what a session asks, where that is lower) and goes as a check does; while it waits, the step's note reads `install waits for memory: …`. A factory's program goes before every check and step, since steps wait on what it writes. The floor is kept off the available memory once: what is used outside the slice (the daemon itself, other services) fills it first. Such a task's note may read `waits for memory: needs 1Gi, 0 free` while the machine shows free
memory: the room told is the room left to that task, less what is held ahead of it. A task that asks 64Mi or less is not held back so: it starts wherever the free room takes it. A check that asks more than the room the machine has left, with nothing running to free it, waits for good, though it holds nothing back from other tasks: lower the amount the check names under that room (in a factory on sdlc, `localCheckMemoryRequest`, `roundCheckMemoryRequest` or `implementCheckMemoryRequest`; elsewhere its `memoryRequest:`, or its step's `checkMemory:`), and `WF_CHECK_MEMORY_REQUEST` only for a check nothing names an amount for. A step's sessions ask its
`memoryRequest:` where it names one, apart from its limit, and so does a command node's task: sdlc's light steps (front-door's door and answer, intake, and research's but measure), which run no test, build or typecheck, name the factory's `lightMemoryRequest` setting, `1Gi` by default, so
a routing call is admitted while heavy sessions wait; its implement steps, which build, typecheck and run tests, name `implementMemoryRequest`, `4Gi` by default, and its design and review steps name `designMemoryRequest` and `reviewMemoryRequest`, `3Gi` each by default, so admission counts what they use. Keep each ask within the machine's idle room (its available memory, less `WF_MEMORY_RESERVED` and the room kept for a person's turn): an ask that never fits waits in the queue with no word to anyone. Any of the four set empty (`--set reviewMemoryRequest=`) asks the daemon's default again. Pick each number from
the peaks measured, never by guess: `nemia stats` says, for each workflow step, the median, p90 and highest peak its sessions reached,
what they asked and how many peaked above it, and a run's step page says each try's peak beside its request and limit. A peak is kept
only for a session run under a memory limit (`WF_MEMORY_LIMIT`, or a step's `memory:`); Nemia sets no number from it. What a session, or a check's
command, holds now is on its step while it is at work: `nemia get runs/<run> --keys status.steps.inUse`, or the `get` tool of the MCP port with the same
keys, says its memory in use and the CPU time it has used, limit or not, and the runs' lists say it too. It comes with isolation, the
recommended way to run Nemia: a session in no cgroup of its own (a laptop with no systemd user manager) says none, and nothing is
estimated. To size it:

Room is kept for a turn a person waits on: the next turn after they answer a step, a `nemia retry` or `--round` they ask for, and an
upgrade they start. `WF_KEPT_TURNS` (default 1, 0 for none) keeps that many places per pool beyond `WF_MAX_CONCURRENT`, and as many
of a session's ask of the memory, which no other work is admitted into but a check, so a person's answer starts on the next pass while
builds hold the rest, or, where a check has taken that memory, once the check ends. Before you set it, or the `WF_MEMORY_REQUEST` a session
asks by default, read what the long-lived sessions held in use: `nemia stats` has a row for each (Nemia's own, each program), and so has the
Stats page's Steps tab. A session counts once it stops, so one at work since before has no figure yet. With it, the sessions at once can reach `WF_MAX_CONCURRENT` plus `WF_KEPT_TURNS` per pool; `nemia up` says the bound.

Before you make more room, read whether room is what is missing: `nemia stats --view idle` says how long each factory sat idle and why. Time *waiting on you*
or *waiting outside* is not shortened by more sessions at once.

1. **Read whether it fits**: `nemia doctor`. Its `memory-fit` piece counts every session at once and one check beside them, says how many sessions fit, and what to set.
2. **Size it**, either by `nemia service install --size auto`, which writes `WF_MAX_CONCURRENT`, `WF_MEMORY_LIMIT`
   and `WF_MEMORY_REQUEST` for this machine (`--env` keeps what you give it; a 16 GiB, 8 CPU machine gets four sessions, with room for a
   3 GiB check beside them), or by setting them yourself, in the unit's `--env` or the drop-in beside `WF_MEMORY_LIMIT`:
   `Environment=WF_MEMORY_REQUEST=2560Mi`, at or under the limit. A unit an older `--size auto` wrote sets
   `WF_CHECK_MEMORY_REQUEST=3072Mi`, which every check that names no amount then asks: take the line out.
3. **Cap the sessions together.** Admission bounds what starts, not what grows: sessions admitted by their requests can still grow
   together toward their limits and take the machine. `nemia doctor`'s `sessions-slice` piece reads the ceiling of the slice the
   daemon's sessions run under (`WF_CGROUP_PARENT`) and says when there is no slice, it has no ceiling, or its ceiling is above what
   the machine allocates. `nemia service install --size auto` writes `nemia-sessions.slice` at that ceiling; for a slice of your own,
   `systemctl --user set-property <slice> MemoryMax=<bytes>`, the command the piece names, applies it at once and keeps it.
4. **Restart the daemon** (`systemctl --user daemon-reload`, then `systemctl --user restart nemia.service`), and read `nemia doctor`
   again: its `memory-fit` and `sessions-slice` pieces are met.

### Folders of ended runs

**To keep them, say never before you upgrade.** From this release the daemon also removes the work folder of a finished folder run (3 days
after a success, 7 after a failure or a cancel) and the transcripts of a finished run's sessions (30 days). Nothing of a run that had ended
before the upgrade goes without a line on the feed at least 7 days before. To stop it before it starts, set these in the daemon's environment,
which the release before reads too (99999 days is never):

```
WF_TEARDOWN_SUCCEEDED_DAYS=99999
WF_TEARDOWN_FAILED_DAYS=99999
WF_TEARDOWN_TRANSCRIPTS_DAYS=never
```

Or, once upgraded, for one factory: Change under Disk in its settings on the board, or `nemia retention <factory> --succeeded-days never --failed-days never --transcripts-days never`. With
`--dry-run` it writes nothing and says how many runs and bytes are past the days given; `server` follows the server's again. `nemia doctor`
says how many runs have folders announced to go, their bytes and the first date.

Files a step handed over, check logs and inputs have no clock: they go when the run is deleted.

The daemon removes an ended run's worktree by itself: at once when merged, after `WF_TEARDOWN_SUCCEEDED_DAYS` (3) when it succeeded and
nobody merged it, after `WF_TEARDOWN_FAILED_DAYS` (7) when it failed or was cancelled. Set either in the daemon's environment, a whole
number of days, 0 for at once, or `never`. `status.teardown` of `nemia get run <run> -o json` says where one stands and what to do.

Where a program of the factory holds a duty in the teardown, the worktree waits for it `WF_TEARDOWN_DUTY_HOURS` (24) at most, then goes, and
the run still shows the duty as owed. A duty of a setup or a teardown not done after `WF_DUTY_LATE_MINUTES` (60) says so on the run, with the
program and whether it runs. To go on without it, skip it: `nemia condition <run> <duty> --status True`.

`nemia doctor` says how many worktrees are kept because their work is unsaved, and their disk. For each, commit what is worth keeping on the
run's branch in its worktree, or drop it there (`git -C <worktree> status` shows it): the daemon looks again within 10 minutes.

### A heap snapshot of the live daemon

The service's daemon writes a heap snapshot when sent `SIGUSR2`: `nemia service install` writes node's
`--heapsnapshot-signal=SIGUSR2` and `--diagnostic-dir=<folder>` between the node and the entry (flags, not `NODE_OPTIONS`, so no node
the daemon starts inherits them), and makes the folder. The folder is outside the checkout and the store: `~/.local/state/<name>/heap`
on systemd (`~/.local/state/nemia/heap` for the default service), `~/Library/Logs/<name>/heap` on launchd; `nemia service install`
names it. A unit written before this change carries no flag: install the service again, with the `--env` it was installed with, to
add it.

1. **Take one**: `systemctl --user kill --kill-whom=main --signal=SIGUSR2 nemia.service` (on macOS, `launchctl kill SIGUSR2
   gui/<uid>/nemia`). Send it to the main process alone: the sessions and checks in the service's group would end on `SIGUSR2`. Node
   names the file `Heap.<date>.<time>.<pid>.0.<n>.heapsnapshot`.
2. **What it costs**: the daemon stops while it writes, for as long as its heap takes to walk (tens of seconds for a heap of a GB or
   more), and needs about that much memory again; the file is as large as the heap in use. Take one when nothing waits on the
   daemon, and remove it once read. Do not remove the folder: a signal into a folder that is not there ends the daemon (systemd starts it
   again five seconds on).
3. **Read it**: `node --max-old-space-size=8192 tools/store-measure/snapshot.ts <file>` in a checkout, on any machine with the memory:
   each holder's retained size, the largest objects no registry names, and the strings of 4 KB or more (`tools/store-measure/`).

**No heap ceiling yet.** The unit sets no `--max-old-space-size`. Measured 2026-12-21: Node's default on the VPS, read in the
service's own cgroup, is 4288 MiB; the live daemon held 2545 MiB resident (2841 MiB at its high-water mark). On a copy of the store
(`tools/store-measure/start.ts`, two boards), the start peaked at 1187 MB of used heap and 1857 MB resident at the default, and at 886 MB
used and 1613 MB resident under a 2048 MB ceiling: 13% less resident, with 1.7 times the default's peak as headroom. That gain does not
pay for the risk of a daemon ended by a ceiling while what the live daemon holds beyond the copy (telemetry batches, board streams,
watch clients) is unmeasured; and one number written for every install would raise the ceiling of a machine with less memory, where
Node's default is lower. Take a snapshot of the live daemon first; a ceiling, if any, is sized from what it holds, well above every
peak (a stats read reached 763 MB, a start 1187 MB).

## Undoing a landing or a factory upgrade

Each was done and timed on 2027-01-02, on a throwaway store, factory and repository, landed by `local-landing`, with no session run.

**Whose decision each is** is said by *Who decides* (*The role*), read with the factory's own instruction. An undo counts there as a change
like any other.

**Before either, read what goes with it.** A change can carry a fix beside what its title says, a security fix among them, and an undo takes
that out too. Where it does, or you cannot tell, the undo always waits for the person; a change that removes only the unwanted part may
serve better.

### A landing

A landing is one merge commit, and the undo is one commit that reverses it. Nothing is rewritten.

1. **Find the merge commit.** `nemia get runs/<run> -o yaml | grep 'subject:'` says what `landed` is about:
   - with `local-landing`, the merge commit itself;
   - with `github`, the pull request, as `#<number>`: `gh pr view <number> --json mergeCommit --jq .mergeCommit.oid` gives its merge commit.
     Run `git fetch origin` before you read it.
2. **Read what it carried, and what was built on it since:**

   ```sh
   git log --no-merges --oneline <merge>^1..<merge>                                             # every commit that goes
   git log --no-merges --oneline <merge>..main -- $(git diff --name-only <merge>^1 <merge>)     # later work in the same files
   ```

   The second sees only the same files. Later work that calls what goes is found by the tests, not by git.
3. **Undo it.**
   - **On GitHub:** `gh pr revert <number>` opens a pull request that reverses it. Give it its release label (*Cut a product release*, 1),
     wait for `ci`, and merge it. Then bring the checkout up: `git fetch origin && git merge --ff-only origin/main`.
   - **In the checkout (`local-landing`),** clean, on `main`, with no landing under way: `git revert -m 1 --no-edit <merge>`, then the
     factory's `localCheck`. Without `-m 1` git refuses a merge.
   - **Where it conflicts,** later work changed the same lines. `git revert --abort` puts everything back; file a card that says what to
     undo and what to keep.
4. **Where the daemon already runs it,** the undo reaches the daemon only at the next `nemia upgrade`. To stop it sooner, roll back
   (*Install a release*, 5, with what that release's own notes ask). Past a release that migrated the store, that takes a copy of the
   database saved before it, and loses the runs started and the changes made since (the same list, 7, 8 and 10 to 13).

**How long:** the revert took under a second. Landed by a run whose branch held the revert, it took 14 s, with a local check that did
nothing: a real one adds its own time. On GitHub, add `ci`, 12 to 17 minutes for most pull requests on 2027-01-01. The two `gh`
commands are from gh's manual (`cli.github.com/manual/gh_pr_view`, `gh_pr_revert`) and were not run.

**What is lost:** the change, whole, from the files. Its commits, its branch, its run and its cost stay, and the run still reads
`succeeded`: say on its card that it was undone. What the change did outside the repository (a migrated store, a published package, a
deleted file) is not undone.

**To bring it back,** revert the revert: `git revert <the undo's commit>`, with `-m 1` where the undo was itself a merge. Merging the old
branch again does nothing: git answers `Already up to date`.

### A factory's template upgrade

**It is simple to undo** while the Nemia that runs still reads the older version: two commands and no restart. Nemia ships only the newest version of
a template, so the older one is named by its folder.

1. **Put the older version in a folder of your own that stays,** `~/nemia-templates/<tag>` here and `<old>` below. The factory reads it from
   there afterwards, so never name a folder under `releases/`: Nemia removes an old release by itself, whatever a factory reads from it.
   In a checkout of Nemia's repository, find the tag of a release that shipped the version, then take its templates out:

   ```sh
   git show <tag>:packages/templates/released.json | grep -A1 -E '"(sdlc|add-ons/.*)": '
   mkdir -p ~/nemia-templates/<tag>
   git archive <tag> packages/templates | tar -x --strip-components=2 -C ~/nemia-templates/<tag>
   ```

   With no checkout, and the release still on the machine, copy it:
   `mkdir -p ~/nemia-templates && cp -R ~/.agent-workflows/releases/<tag>/packages/templates ~/nemia-templates/<tag>`.
2. **Read what the upgrade brought:** its entry in `apps/docs/src/content/docs/docs/sdlc-upgrades.mdx`, and
   `diff -r <old>/sdlc ~/.agent-workflows/releases/current/packages/templates/sdlc`, its `fences/` and `roles/` first. The preview names
   the steps and agents that change, not why.
3. **Preview, then file the command the preview prints:**

   ```sh
   nemia factory upgrade <factory> --to <older version> --template <old>/sdlc --downgrade --dry-run
   ```

   Add `--add-on <old>/add-ons/<name>` for each add-on the upgrade moved. The preview then prints a `--plan` to file it with.
4. **Settle each conflict** as in any upgrade, `nemia factory resolve`, then approve the proposal it makes. There is one only where you
   changed lines the upgrade had changed.
5. **See that it is done:** `nemia get factories <factory> -o yaml` says `Applied` `True`, `Upgraded`, at the older version.

**When the preview refuses the older version,** the Nemia that runs no longer reads it. sdlc 22.2.2 is refused by v1.126.0, which removed
`spec.radius`. Roll Nemia back first (*Install a release*, 5, with what that release's own notes ask), then do the steps above. Going
back from sdlc 23.0.0 to 22.2.2 worked that way, on v1.125.1; the daemon was switched by hand there, not by `nemia upgrade`. So
**upgrade Nemia and the factory at separate times**, and note the older release's tag: where Nemia has removed it, `nemia upgrade <tag>`
installs it again.

**How long:** the factory ran the older version 1.5 s after the command (sdlc 22.2.2 to 22.1.0), and 2.5 s with an add-on moved too. With one
conflict, one choice and one approval, under half a minute.

**What is lost:**

- What the newer version brought, and nothing of yours: with no edit since, the factory's files came back byte for byte, and a workflow
  and an edit of our own stayed.
- **The value of a setting the upgrade had removed.** It comes back at its default. The upgrade's preview names each on its `removed:` line:
  note your values before you upgrade (`nemia get factories <factory> -o yaml`), and give them again with `--set`.
- No run: one that waited to land while the factory went back landed after it.

**After it, the factory follows the folder you named.** Keep `~/nemia-templates/<tag>` until the factory
has moved on: without it runs went on, but `Applied` read `False`,
`TemplateInvalid`. The next upgrade names Nemia's own again, `--template sdlc`, and `--add-on <name>` for each add-on.

## Moving the factory onto a release

A checklist, run once per machine whose daemon runs a checkout, by the operator after the owner says go: it touches the live store and
the login service, which no step writes. Here it moves this factory's `nemia.service`, which has run `apps/api/src/main.ts` of the
checkout since 2026-11-01, onto `releases/current`. Run it at a quiet moment: the build runs the whole suite on this machine. At any
step that is refused, stop, read what the refusal names, and tell the owner; the store stays as the last step left it.

1. **Read where it stands**, from the main checkout: `npx nemia version` says `current: none`, the daemon on `checkout at …` and the
   checkout's no-promise line. `npx nemia service status` says the unit is installed and runs, the checkout it runs, that it holds the
   store, and lingering.
2. **Record the unit as it is:** `systemctl --user cat nemia.service` prints its file and its drop-in. Copy every `Environment=` line but
   `WF_ROOT` and `PATH`, which the install writes itself: `WF_MAX_CONCURRENT=50`, `WF_MAX_RUNS=7`, `OTEL_EXPORTER_OTLP_ENDPOINT` (the side
   collector's address as printed), `NEMIA_TOOL_DETAILS=1`, `NEMIA_DAEMON_START=off`, and any other found there. The drop-in
   `~/.config/systemd/user/nemia.service.d/memory.conf` (`MemoryHigh=11G`, `MemoryMax=13G`, `OOMPolicy=continue`, `WF_MAX_RUNS=7`, and
   `WF_MEMORY_LIMIT` and `WF_CGROUP_PARENT` where set, *A memory limit per session*) is the operator's, outside `nemia service`: the install rewrites the unit's file alone and leaves the drop-in folder as it is.
3. **Tag** main's head at a gap: `git tag nemia-<YYYY.MM.DD> main` (*Install a release*).
4. **Rehearse on a scratch store:** `WF_ROOT=<a scratch folder> npx nemia upgrade <tag> --repo <the main checkout>`. No daemon ticks
   it, so it builds, switches and says `no daemon ticks the store: the next one started runs <tag>`. Then delete the scratch folder. A
   refusal here leaves the live store untouched: read the log it names and file a card; the switch waits for it to land. The likely one
   is `release:check` in the export, whose repository is empty: a test that reads git history fails there.
5. **Build and switch the live store**, from the main checkout, which may act since no pointer stands yet: `npx nemia upgrade <tag>`.
   Expect `built <tag> …`, `releases/current now names <tag>`, then, the unit running the checkout, `pid N ticks the store and does not
   run releases/current: it is left running the code it started with.` and the line that moves it. From here the checkout's `nemia` and
   its api are refused on this store, so go on at once: a checkout daemon that stops now does not start again.
6. **Put the installed bin first** on the PATH, in the operator's shell profile and in the shell that runs the steps below:
   `export PATH="$HOME/.agent-workflows/releases/current/node_modules/.bin:$PATH"`. `command -v nemia` names it, and `nemia version` says
   `this nemia: <tag> (install, …)`.
7. **Pause the live store** (`nemia pause --why "moving the daemon onto a release" [--timeout <d>]`). It parks every session, a job or
   an attached one, at its tool call's end, and `nemia get runs` says such a step `paused` (with the call it stopped after). Wait until
   `nemia pause` says `Paused` and no landing is checking on two looks in a row.
8. **Re-point the unit**, from that shell: `nemia service install --env WF_MAX_CONCURRENT=50 --env WF_MAX_RUNS=7 --env
   OTEL_EXPORTER_OTLP_ENDPOINT="$OTEL_EXPORTER_OTLP_ENDPOINT" --env NEMIA_TOOL_DETAILS=1 --env NEMIA_DAEMON_START=off`, one `--env` per
   line recorded in step 2, the collector's address set in that shell first. The installed `nemia` writes the unit onto
   `releases/current/apps/api` with this shell's `WF_ROOT` and PATH, so the steps' bare `nemia` (Argus's `nemia stats`, and the `nemia get` reads
   of the stats review's checks) is the installed one. The unit holding the store, it restarts it: `restarted nemia.service,
   which held the store`. That restart is the system's own, with no take-over, which is why step 7 paused.
9. **Verify,** then resume:
   - `nemia service status`: the unit runs, from `releases/current`, and holds the store.
   - `nemia version`: `current:` and `daemon:` on `<tag> (install, …)`, no no-promise line, and `sessions:` counting the `checkout`
     sessions still at work and no new ones on it.
   - `systemctl --user cat nemia.service`: the `Environment=` lines of step 2, the release's bin first on PATH, and the drop-in still
     listed after the file.
   - `nemia resume`: each parked session goes on as the same try, and the stats review's next run files its cards.
10. **Approve no landing** until `nemia version`'s `sessions:` names no `checkout` session: a landing's fast-forward still moves the
    files under them.
11. **If the new unit does not hold the store** (step 9 fails, or `nemia service status` says it stopped): `journalctl --user -u
    nemia.service` says why. To go back, `nemia service uninstall`, then from the main checkout, with `NEMIA_ON_INSTALLED=1` set (a
    checkout's api is refused on a store with a pointer otherwise), `npx nemia service install --env NEMIA_ON_INSTALLED=1` with the
    `--env` lines of step 2, `nemia resume`, and tell the owner.

From then on every upgrade restarts the daemon by itself (*Install a release*), and this checklist is for another machine, or this one
rebuilt.

## Retiring the stopgap operator token

Before users, the operator held a standing token of its own (an agent's, named `operator`, bound to roles at mint) as a stopgap. A token now
signs in a user, and the owner is the user `owner`, so the stopgap moves to a user of its own, held to the bindings that name it. Run it
once, by the owner's `nemia`, after the daemon has started on the release that holds users (its start moves the old tokens: `nemia token ls`
then says a user for each, the old `operator` one signing in the user `operator`, bound to the roles it held):

1. **Read where it stands:** `nemia token ls` names each token's user and roles, and `nemia auth whoami`, run with the operator's token, says
   `operator`, not `owner`. A token that says `owner` and is the operator's was minted for the person: retire it.
2. **Mint the operator its own token for the user `operator`**, with an expiry so a lost one lapses: `nemia token add operator-2026-12 --user
   operator --expires 30d`. Hand it to the operator, which presents it as `Authorization: Bearer <token>`.
3. **Bind the user the roles the operator needs, and no more:** `nemia apply -f` a RoleBinding (or a ClusterRoleBinding) whose subject is
   `{ kind: User, name: operator }`, as `user-operator-edit` binds `edit` for a store-wide one. `nemia auth whoami` and a read the operator
   makes then answer; a write its binding does not grant is refused `ungranted`. Four acts no binding of `admin` gives, each handed on by
   `nemia bind <role> operator --factory <factory>`, with `--expires 8h` for a while: `own-proposals`, approving what the operator proposed;
   `wider-access`, approving a proposal that widens access; `unvouched-code`, filing an upgrade that runs code nobody vouched for (a catalog's
   label asks a ClusterRoleBinding); `factory-instruction`, changing a factory's instruction. A refusal that names one goes to the owner with
   the command it carries. They do not hold a direct write that widens access, a second user who approves the first's proposal, a shell as
   the daemon's system user, the rules file, an instruction changed by a commit in the factory's repository, or a factory deleted and
   imported again under its name. A rule for auto confirmed before stays in force: `nemia policy <agent>` lists them, and
   `nemia policy rm <agent> <id>` drops one. From now on, confirming a rule that approves proposals asks for the roles it hands on.
4. **Retire the stopgap:** `nemia token rm operator`. Its requests are refused `UnknownToken` from then on, which the operator reads as
   its sign that it holds the new token.

The owner's own tokens (the board's, the laptop's, `local`) are not touched: each signs in `owner`, held by the built-in binding
`system:owner`, which nothing writes or removes.

## Answering a gate that lists files

`nemia decide <run>` lists each file the branch changed that needs a yes. Where the decision is the person's, show them the files,
not only their names; where it is the operator's, read each one before answering.

- **All good:** `nemia approve <run> <step>` accepts every one.
- **Some not:** `nemia approve <run> <step> --decline-file "<path>=<what is wrong>"`, once for each. The rest are accepted, and the work goes back
  with the words. After the rework the gate lists only what changed since.
- **Files it only shows:** under "does not ask about these", `nemia decide` lists each other file the run changed under the gate's paths. They land
  not accepted, and a bare approve says how many. Show or read them too; decline one by the same `--decline-file`, also on a run the gate never
  stopped, until its work lands.
- **None:** `nemia retry <run> <step> --message "<what is wrong>"`.

Until the landing checks the commit the gate judged, a merge already under way is not stopped by such a gate: do not push to the branch
after the yes.

## Handing on a gate's role

A step whose gate names a role (`gate: { role: signer }`) is answered by who holds that role and by the owner, never by a user for holding
`admin`. The owner, or a holder, hands it on:

1. **Write the role once**, a Role of the factory by the name the gate names, with two rules: `create` on `runs/approve` and `runs/retry`, which opens the commands, and
   `create` on `gates/answer` with `resourceNames: [signer]`, which is the answer. With the second alone the holder is refused at the api.
   A third, `get` and `update` on `rolebindings` with `resourceNames: [signer]`, lets a holder hand it on and take it back too; without it
   only the owner does.
2. **Hand it on:** `nemia bind signer <user> --factory <factory>`, or Hand on at the gate. A run that already waits takes their next answer.
   To give it for a while, add `--expires 8h` (or `2d`, a date, a date and time), or set Ends in the form. From then on their next answer is
   refused, with nobody taking it back; typed again, the end is changed. A holder whose own hold ends hands it on no longer than that.
3. **Take it back:** `nemia bind signer <user> --factory <factory> --off`, or Take back in the same form. The next answer is refused, and
   what was approved stands. A holder another binding names is not reached by it: the factory's Roles page says which.

A factory's tree or a template may carry the Role, never the binding: the pass leaves such a binding unwritten and says `AccessHandsAGate` on
the factory's `AccessApplied`.

## Filing and chaining

- **One coherent slice per card,** sized to the person's cost line (about $80). Do not cut small for limits' sake: small cuts slow the
  factory. An architect who proposes a cut on cost alone is shown the measured history.
- **A change to the product's model, or one spanning several cards, goes through an intake first** (Iris, the `intake` workflow): the
  intent is the system's durable record of the person's decisions, and her confirmation round catches misreadings. A contained change is
  a build card, or a quick card (`workflow: quick`) when its card settles it, whatever its size (`packages/templates/sdlc/workflows/quick/WORKFLOW.md`). Iris's technical questions are the operator's to answer where the table says so, from the person's decisions; the person answers the rest.
- **Chain** with `--after <run>` when runs touch the same files, or when one's design depends on another's result: it waits for the run to succeed, merged or not, and a failed or called-off run's waiters go on once you run `nemia release <run>`. `--after` also hands
  the run that waited the other's conclusions (`## From run`); context without a wait is `--from` once it lands
  (`context-is-not-a-wait-a-run-zovw`).
- **Pace by the harness quota.** Before running work side by side instead of waiting, read `nemia daemon --include quota` (its tool on the port: `daemon`): the week's use against the
  share of the window elapsed, the last day's burn, the idle slots. Size a dollar against the week (2026-10-05: about $1,200 of runs was
  67%), spend when on or under pace, wait when ahead of it, and say the numbers. A reading said to be old (`stale`) misses what
  ran since: find why it is no longer renewed before you pace by it.
- **Park, don't widen:** a reviewer's finding "not worth a round", an architect's out-of-scope item, a follow-up the person agreed to,
  all become inbox cards (`nemia inbox add`) with enough context to start cold. Name the run they came from.
- **Write a brief for the level it acts at:** a build card's brief fences its scope ("Build this card and no more", an Out: list, the
  cost line) and points to the intent it serves. It never carries a rule that belongs to an agent, the factory or a step: change that
  level instead.
- **The stats review, on demand:** `nemia start "Read the stats" --workflows stats-review --factory nemia`. The run waits at Argus's gate with his report. Approving it files one card per correction in
  the inbox, never started, and removes or amends the cards he judged done, replaced or stale (where the factory has a repository). To run it on a schedule, add one: `nemia apply -f schedule.yaml -n nemia stats-review --cron "0 9 * * 1" --brief "Read the stats"`. Triage the new cards there: start one, or fold several into one card.
  A no at either review's gate holds for its later runs until the evidence changes, and words given with the approval are read as the reason: say why with `--message`.
- **The instructions review, after an upgrade or an edit of an agent, a step or the rules:** `nemia start "Review the instructions" --workflows instructions-review --factory nemia`.
  It waits at its gate with each correction listed, a corrected text with its reasons: a yes applies it as a proposal approved by your answer (undo is the proposal's), a no files nothing, and one that widens access needs `--accept`. A factory made before Nemia shipped it attaches it first (`nemia edit factories/<factory>`, under `workflows`).

## Empowering the agents

When a step could not do part of its job (it could not read, run or reach what it needed), the fix is to give it the access, never to
do its job for it and hide the need. A supervisor notices these from the transcripts and the stats, and turns each into a fence, a
mount or a skill change. Met on 2026-10-04 and 05, each now a card:

| What a step could not do | The fix |
|---|---|
| A reviewer could not read the pictures it judged | later steps mount earlier steps' artifact folders read-only (`a-step-reads-what-the-steps-so99`) |
| Argus could not read the inbox's cards his skill sends him to | the stats-review step's `reads: [inbox]` (`the-team-reads-with-its-own-jikw`) |
| A step did not know which folders it was handed, and globbed the parent | the brief names every mount by path, from the function that mounts it (`a-step-is-told-which-folders-fyrq`) |
| A reviewer could not ask git whether main was merged | read-only git for the reviewer (same card) |
| A designer could not read the check logs or the journals it was asked to measure | the operator measured and handed the numbers over; a step's read of the store is still to come |
| A designer could not render pictures of its options | text mockups at the gate; a design step that can draw is still to come |
| Agents rarely loaded the skill for the code they touched (`effect` 8 times in 862 sessions) | the skills listed on the steps, with triggers in the work's words, and loaded-when-touched counted (`effect-at-its-full-potential-gqgg`) |

## Evidence and honesty

- A guard is proven by making it refuse. When a reviewer cannot verify a guard, verify it yourself; when an agent claims one
  direction, run both.
- A test that fails only under load is a race until shown otherwise: reproduce it on demand before calling it flaky, and park it with
  the numbers when it cannot be reproduced quickly.
- Measure before claiming, and measure for a step that cannot (rank the tests that refused landings from the check logs; time a landing
  from its journal's `spawned` to `ended`; count skill loads from transcripts).
- Report the operator's own mistakes plainly, in the moment (a restart helper that raced a landing, a hold that would have deadlocked a
  checkout, cards chained so densely that every pass re-read the store).
- Track refused tool calls and turn each kind into a fix in the skills, the fences or the mounts.

## Talking to the person

- Reply in English, plainly; they may write or dictate in French. Names they dictate may be garbled ("RNS" was "harness"): read them in
  context. Give times in Montreal time.
- Lead with what they must decide, then the evidence. Keep routine events to one line.
- Say "held", "waiting on you", "landed as <commit>" exactly; never "done" for something that only passed a check.
- When they are away, a push only for what they would act on now; Remote Control notifies their phone when a session asks.

## Lessons of 2026-10-04 and 05, by level

**For Nemia's system instruction (any factory):** operate the verbs (start, approve, send back, round, hold, retry, say, pause, pause now,
resume); bring each gate with what the step proposes in its own words, what was checked, the cost, the risks and a recommendation; tell
what follows a decision from what is the person's call (scope, cost, meaning, taste); empower the agents; turn a conversation into cards
in the person's words, filed into the inbox of the factory best suited and chained; send an intent-sized change to the intake; order work
that collides; fold small fixes into rounds that happen anyway; judge output by its consequence, not its label; tell verified from
claimed; pace by the quota; pause before a host restarts; re-read the world after any gap; keep a durable log. Her roles: with no binding she is
off, `edit` stops at every gate, `admin` lets her answer too, under the rules the person confirmed
(`amend-the-nemia-intent-again-87em`).

**For this factory's instruction (building Nemia):** the layers and `docs/architecture.md`; trial merges against main and every landing
ahead; a web change's pictures are the implementer's, read by the reviewer; command-table and frame cards collide, so chain them; restart
the daemon after code landings, paused, until release and upgrade (since replaced by `nemia upgrade`, *After a landing*); store names and the `wf/` branch prefix stay; a landing check has its
own deadline (2700 s), measured from a week of landings, now bounding a receipt rather than a suite (main's `ci` at the merge is the condition `base-ci`, written by the program `github`); a landing merges the run's own
green pull request and nothing is pushed by hand.

**For the steps of `build`:** implement pictures the pages a web change touches (light, dark, the phone where it matters); review reads them
and may ask git read-only questions; design, implement and review list `shadcn`, and every step is offered the home's `change-the-board` and `change-a-contract`.

**For the person's custom instruction:** a cost line of about $80 with fewer, larger cards; Montreal time; replies in
English; never push or open a pull request unless asked.

## Traps met, and where each lives now

| Trap | Now held by |
|---|---|
| A read-only reviewer cannot prove a test can fail | nothing: the mutant trials were removed on 2026-10-21 and nothing replaced them, so how a change proves its tests can fail is to be revisited. Until then, verify a guard by hand (*Evidence and honesty*, and the scratch worktree above) |
| Agents wrapped checks in `timeout`, pipes, `cd` and were refused | the skills spell each check bare; `agent-fences.test.ts` holds skills to fences |
| Agents explored with `head`, `grep`, `awk`, `ls` in Bash | the skills say Read, Grep, Glob; `cd` denied and counted for Seldon, Agora and Iris |
| A comment line over 140 columns, found by review each time | `npm run lint` refuses it |
| A gate quoting the agent's instructions instead of the decision | a gate quotes the step's own note |
| Questions as unreadable Markdown | questions as data, answered by clicking |
| A landing that could not land yet, left open | `nemia hold --until --why`, the reason shown on the board; work parked with no run to wait on, `nemia hold <run> --why`, lifted by `--off` alone |
| Chained runs not yet started plus queued landings made every pass re-read the store (196 MB a pass) | the journal cursor and once-per-pass reads (`a-tick-pass-reads-196-mb-of-aol7`) |
| Every e2e pictured every page in two themes (about 85% of a landing) | the e2e asserts in dark only; the implementer pictures the change (`the-e2e-visits-its-two-theme-fuey`) |
| A step could not read what it was pointed to | see *Empowering the agents* |
| Two branches that merge cleanly but fail together | prose only: the operator's checks before a landing gate |
| A landing staged in the owner's checkout judged a tree no CI had seen, and main was pushed by hand after it | the landing program merges the run's own green pull request (`packages/templates/programs/github/landed.ts`), `ci` required on its head, and fast-forwards the checkout; the land step runs no check, it waits on the program's conditions |

## What a supervisor agent needs

- **Reads:** `nemia get runs`, `nemia decide`, `nemia get cards`, `nemia stats`, `nemia daemon --include passes,quota`, `nemia daemon log` (the
  daemon's own log, its tool on the port `daemon_log`), the task journals, the check logs, the session transcripts; `git log`, `git diff`, `git merge-tree`, `git grep` on any branch.
- **Acts:** `nemia start` (`--after`, later `--from`), `nemia approve`, `nemia retry` (`--message`, `--recheck`), `nemia say`,
  `nemia hold` (`--until`, or none to hold until `--off`; `--why`, `--off`), `nemia assign` (`--to`, `--why`, `--for <d>`, `--off`: a run
  in someone's hand, which leaves waiting on you while it stands), `nemia pause` (`--timeout <d>`; `--now` cuts the calls at once, no try spent) and
  `nemia resume`, `nemia pause-timeout`, `nemia inbox add`, `nemia retry --round`, `nemia refresh --base`; `nemia upgrade` (`--timeout <d>`) and
  `nemia version`;
  scratch worktrees for verification.
- **Asks:** a channel to the person that carries questions as data and waits for the answer, on the board and on a phone.
- **Wakes:** on a subscription to the feed filtered at the source to what needs judgement, with a digest of the rest (slice 5a), never
  on every transition.
- **Never:** merge outside a landing, push, force-delete a branch, touch the main checkout during a landing, answer what
  the table gives the person without their word.
- **Should become machinery before it becomes an agent:** the pre-landing checks (a trial merge and the suite on the merged tree with
  main and every landing ahead of it, run by the gate itself and shown there), a direct send-back from a landing gate to implement, and
  a restart that pauses itself. Each rule the operator keeps by hand is a rule a supervisor could forget.
