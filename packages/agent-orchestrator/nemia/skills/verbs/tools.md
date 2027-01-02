# The port's tools

Each tool of the MCP port, by its name, as the port describes it: the verb it is, with its usage and help, what its endpoint does,
the call, what each argument takes, and how the port answers it. At a shell, run the verb; an argument whose shell spelling is
given is typed so, and one without is the endpoint's, which the verb's own usage says how to give.

Generated from the command table and the Api, never edited by hand: from the repository's root, `node -e "import('./packages/agent-orchestrator/src/nemia/verbs.verb.ts').then((m) => process.stdout.write(m.verbsSkill()))" > packages/agent-orchestrator/nemia/skills/verbs/SKILL.md && node -e "import('./packages/agent-orchestrator/src/nemia/verbs.verb.ts').then((m) => process.stdout.write(m.toolsReference()))" > packages/agent-orchestrator/nemia/skills/verbs/tools.md`.

## start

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
```

Starts a run of a workflow in the namespace's factory, from the RunStart body; in default, the factory whose repository holds the folder ?repo= names places it. Answers RunStarted with a 201, the new run's address in Location.

Calls `POST /api/namespaces/:namespace/runs`.

Its arguments:

- namespace (--factory at a shell): The namespace, a run's factory (default for one that names none).
- repo (--repo at a shell): The folder whose repository holds the factory that places the run, for a start in default.
- models (--model at a shell): Each step's model for this run alone, step to model, as `--model <step>=<model>` gives it.
- gates (--gate at a shell): The steps gated in this run (--gate): each one's closeout waits for an approval before anything after it is filed.
- noWorktree: Refused: a run in a repository always works in worktrees of its own.
- inputs (--input at a shell): The files handed to its steps (`--input <file>`), each by its name.
- workflow (--workflows at a shell): The workflow to run, by name.
- from: Where the workflow is read from when both the repository and the user library have it: repo or user.
- after (--after at a shell): The runs its first steps wait on to succeed (--after), by id.
- context (--from at a shell): The runs whose conclusions it is handed as context (--context), by id; it does not wait on them.
- cards (--card at a shell): The inbox cards it is handed, by name.
- brief (<brief> at a shell): What the run is asked to do.
- label (--label at a shell): The labels it is started with, each key=value.
- card: Refused: an inbox card is started at its own path, `POST /api/namespaces/<namespace>/cards/<name>/start`.

## inbox_start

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
```

Starts a run of the card in the namespace's factory, on the workflow the body or the card names; in default, on the factory ?factory= names. Answers CardStarted with a 201, the run's address in Location.

Calls `POST /api/namespaces/:namespace/cards/:name/start`.

Its arguments:

- namespace (--factory at a shell): The namespace the object is in: the name of its factory, default for one that names none.
- name (<brief> at a shell): The object's name, unique in its namespace for its kind.
- workflow (--workflows at a shell): The workflow its run is started on, by name; the card's own `workflow:` when it names none.
- from: Retired, read and ignored: the factory finds the workflow.
- after (--after at a shell): The runs its first steps wait on to succeed, by id.
- context (--from at a shell): The runs whose conclusions it is handed as context, by id; it does not wait on them.
- brief (<brief> at a shell): The brief given in place of the card's body.
- label (--label at a shell): The labels the run is started with, each as `key=value` or `key-` to take one off.
- cards (--card at a shell): The inbox cards it is handed, by name.
- models (--model at a shell): Each step's model for this run alone, step to model, as `--model <step>=<model>` gives it.
- gates (--gate at a shell): The steps gated in this run (--gate): each one's closeout waits for an approval before anything after it is filed.
- noWorktree: Refused: a run in a repository always works in worktrees of its own.
- inputs (--input at a shell): The files handed to its steps (`--input <file>`), each by its name.

## inbox_add

```text
  nemia inbox add "<idea>"|<file> [--workflow <name>] [--factory <name>] [--after <card>]... [--label <key=value>]... [--file <path>]...
    park an idea as a card in the inbox, named from its first line;
    each --file is uploaded and carried by the card, as is each file
    beside an idea file that its text names as an image or a link;
    each --after names a card it waits on, and it starts once they have succeeded
```

Files a new card in the inbox, in the namespace's factory (none, in default), from the CardFile body. Answers the Card filed with a 201, naming any label it left out.

Calls `POST /api/namespaces/:namespace/cards`.

Its arguments:

- namespace (--factory at a shell): The namespace the list is of: the name of a factory, default for one that names none.
- body (<idea> at a shell): The card's idea, in markdown: its first line is its title.
- workflow (--workflow at a shell): The workflow that runs the card, by name.
- from: Retired, read and ignored: the factory finds the workflow.
- repo: Retired and refused: the factory places the card's run.
- factory (--factory at a shell): The factory the card is filed in.
- label (--label at a shell): The labels the card is filed with, each as `key=value`.
- after (--after at a shell): The cards it waits on, by name: it is queued and started only once each has succeeded.
- files (--file at a shell): The files the card carries, each a File uploaded to the card's namespace first, by its id.

## inbox_queue

```text
  nemia inbox queue <name> [--workflow <w>] [--off]
    mark a card to start on its own: the tick starts the oldest queued
    card once a run slot is free; --off takes the mark back
```

Queues a card to start when there is room, on the workflow ?workflow= names or else its own. Answers the Card, with how many are queued and the repository it starts on.

Calls `POST /api/namespaces/:namespace/cards/:name/queue`.

Its arguments:

- namespace: The namespace the object is in: the name of its factory, default for one that names none.
- name (<name> at a shell): The object's name, unique in its namespace for its kind.
- workflow (--workflow at a shell): The workflow the card starts on, by name, written over the card's own; absent, the card's own.

## inbox_unqueue

```text
  nemia inbox queue <name> [--workflow <w>] [--off]
    mark a card to start on its own: the tick starts the oldest queued
    card once a run slot is free; --off takes the mark back
```

Takes a card off the queue. Answers the Card as it is now.

Calls `POST /api/namespaces/:namespace/cards/:name/unqueue`.

Its arguments:

- namespace: The namespace the object is in: the name of its factory, default for one that names none.
- name (<name> at a shell): The object's name, unique in its namespace for its kind.

## inbox_resend

```text
  nemia inbox resend <name> [--workflow <w>]
    send a started card on: file it again as <run>-resent, handed its run,
    queued on --workflow or, with none, for its factory's card triggers;
    the run it came from is cancelled when it waits on you
```

Sends a started card on: files it again as a card of its own, <run>-resent, handed the runs it was started as, queued on the workflow the body names or, naming none, left for its factory's card triggers; then cancels the run it came from when that run waits on a person. Answers CardResent with a 201; a card never started, sent on already, or whose run is still at work is refused.

Calls `POST /api/namespaces/:namespace/cards/:name/resend`.

Its arguments:

- namespace: The namespace the object is in: the name of its factory, default for one that names none.
- name (<name> at a shell): The object's name, unique in its namespace for its kind.
- workflow (--workflow at a shell): The workflow the card sent on is queued on, by name; absent, it names none, for its factory's card triggers.

## resend

```text
  nemia resend <runId> [--workflow <w>]
    send a run that no card started on: file its brief as <run>-resent, handed
    the run, queued on --workflow or, with none, for its factory's card triggers;
    the run is cancelled when it waits on you. A run a card started: nemia inbox resend
```

Sends a run with no card behind it on: files its brief and labels as a card of its own, <run>-resent, handed the run, queued on the workflow the body names or, naming none, left for its factory's card triggers; then cancels the run when it waits on a person. Answers RunResent with a 201; a run started from a card, sent on already, or still at work is refused.

Calls `POST /api/namespaces/:namespace/runs/:name/resend`.

Its arguments:

- namespace: The namespace, a run's factory (default for one that names none).
- name (<runId> at a shell): The run's name.
- workflow (--workflow at a shell): The workflow the card sent on is queued on, by name; absent, it names none, for its factory's card triggers.

## inbox_attach

```text
  nemia inbox attach <name> <path>...
    upload files and attach them to a card no run was started from,
    each under its own name: every run started from it takes them
```

Attaches files to a card no run was started from, each a File uploaded to the card's namespace first, by its id, under the name the body gives or the File's own. Answers the Card as it is now; a started card is a Conflict.

Calls `POST /api/namespaces/:namespace/cards/:name/files`.

Its arguments:

- namespace: The namespace the object is in: the name of its factory, default for one that names none.
- name (<name> at a shell): The object's name, unique in its namespace for its kind.
- files (<files> at a shell): The files to attach, each a File uploaded to the card's namespace first, by its id, and the name it takes in the card.

## inbox_detach

```text
  nemia inbox detach <name> <file>...
    take files off a card no run was started from, by their names
    in the card, as nemia inbox files lists them
```

Takes a file off a card no run was started from, by its name in the card. Answers the Card as it is now; a started card is a Conflict.

Calls `DELETE /api/namespaces/:namespace/cards/:name/files/:file`.

Its arguments:

- namespace: The namespace the object is in: the name of its factory, default for one that names none.
- name (<name> at a shell): The object's name, unique in its namespace for its kind.
- file (<files> at a shell): The file's name in the card.

## factory_add

```text
  nemia factory add <name> [--template <name|folder|archive|name@catalog>] [--volume <path|url>:ro|:rw ...] [--set <key>=<value> ...] [--no-trust] [--dry-run | --plan <digest>]
    file a factory: a lowercase slug, with none or several volumes, each a folder or
    a git URL, cloned; each writable one trusted for its steps unless --no-trust;
    with --template, made from a template that passes its check, its settings
    given with --set; the daemon renders its tree; a template a catalog
    lists, or one with a role that sets Secrets, is made only by the --plan
    its --dry-run printed
```

Files a new factory with the volumes the body names, none at all included, each a folder of this machine by its whole path or a git URL it clones, its writable ones trusted unless the body says not to. With a template in the body, makes the factory from it, its settings from the body's sets, the template kept under the store once the factory is filed. Answers FactoryCreated, with the template, where it is read and the tree the factory runs from where it was made from one. A template a catalog lists, <name>@<catalog>, is pinned to the commit the catalog read. It, and any template that brings a role that sets the factory's Secrets, is made only by the plan its preview printed: with ?dryRun=All nothing is filed and nothing sent is kept, and it answers FactoryAddPlan, the template, what it installs, its digest and the line that makes the factory, a read. A plan that says personOnly is refused to an agent's session (Forbidden, reason PersonOnly), and to a user who does not hold unvouched-code store-wide, by a ClusterRoleBinding, since the factory is not made yet (reason Ungranted).

Calls `POST /api/factories`.

Its arguments:

- dryRun (--dry-run at a shell): All previews the call: nothing is written, and the answer is the plan.
- name (<name> at a shell): The name of the factory to file.
- volumes (--volume at a shell): Its volumes, each a folder of the machine the api runs on by its whole path, or a git URL that machine clones, marked :ro or :rw.
- template (--template at a shell): The template to make the factory from; none files it by hand.
- sets (--set at a shell): The template's settings as `--set` words, `<key>=<value>`; asked only with a template.
- noTrust (--no-trust at a shell): Whether to leave its places untrusted.
- plan (--plan at a shell): The digest its preview printed: a template a catalog lists, or one that brings a role that sets the factory's Secrets, is made only by the plan previewed.

## factory_adopt

```text
  nemia factory adopt <name> --template <name|folder|archive> [--set <key>=<value> ...] (--dry-run | --plan <digest>)
    take a hand-made factory over by a template, in place: its name, cards,
    runs and stats stay; --dry-run previews it, prints the plan and its
    digest, and writes nothing
```

Takes over a hand-made factory by the template the body sends, following the plan its preview printed. Answers FactoryAdopted: its file, the template it is now made from and the tree it runs from. With ?dryRun=All it takes nothing over and keeps nothing sent: it previews the takeover and answers FactoryAdoptPlan, the plan, what the template installs and its digest, a read. A takeover keeps the factory's own instruction. One whose plan says personOnly is refused to an agent's session (Forbidden, reason PersonOnly), and to a user who does not hold unvouched-code there (reason Ungranted).

Calls `POST /api/factories/:factory/adopt`.

Its arguments:

- factory (<factory> at a shell): The factory's name.
- dryRun (--dry-run at a shell): All previews the call: nothing is written, and the answer is the plan.
- template (--template at a shell): The template that takes the factory over.
- sets (--set at a shell): The template's settings as `--set` words, `<key>=<value>`.
- plan (--plan at a shell): The digest of the plan its preview printed.

## factory_upgrade

```text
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

Files a factory's upgrade onto a newer version of its template, from the template the body sends where it sends one, and attaches, moves or detaches its add-ons. Answers FactoryUpgraded: the versions, its file, the settings it drops and how many conflicts wait for a choice. With ?dryRun=All it files nothing and keeps nothing sent: it previews the merge and answers FactoryUpgradePlan, each conflict with its sides and the plan's digest, a read. An upgrade whose plan says personOnly is refused to an agent's session (Forbidden, reason PersonOnly), and to a user who does not hold unvouched-code there (reason Ungranted); one that changes the factory's instruction, to a caller who does not hold factory-instruction.

Calls `POST /api/factories/:factory/upgrade`.

Its arguments:

- factory (<factory> at a shell): The factory's name.
- dryRun (--dry-run at a shell): All previews the call: nothing is written, and the answer is the plan.
- to (--to at a shell): The version wanted.
- template (--template at a shell): The template to read it from, where another than the factory names.
- addOns (--add-on, --block at a shell): The add-ons to attach, or to move to the version read, each as a template is given.
- detach (--detach at a shell): The add-ons to detach, by name.
- sets (--set at a shell): The template's settings as `--set` words, `<key>=<value>`.
- renames (--rename at a shell): The names the workflow blocks attached take in the factory; the block keeps its identity.
- accept (--accept at a shell): The suggested starts to accept, by the names the plan's `suggests` gives.
- decline (--decline at a shell): The suggested starts to decline, or to take back after they were accepted.
- plan (--plan at a shell): The digest of the plan its preview printed.
- downgrade (--downgrade at a shell): Whether to go to a version below the one applied.

## factory_resolve

```text
  nemia factory resolve <name> <conflict> --ours|--theirs|--both|--file <path>
    choose for one conflict of a templated factory's upgrade or switch: your
    tree, the template (none: drop the file), both where the preview offers
    it (the rewording inside the side that kept it), or the text of a file; once
    each conflict of a workflow, an agent, a skill, a hire or the rules and
    instruction has one, that object is proposed as they compose it, to
    approve (nemia proposals approve <p> -n <name>); a carried file stays
    a choice; the daemon merges once each has one and each proposal applied
```

Records the choice for one conflict of a factory's upgrade, proposed by the caller as an owner's resolution. Answers FactoryResolved, with the proposals the merge waits on.

Calls `POST /api/factories/:factory/resolve`.

Its arguments:

- factory (<factory> at a shell): The factory's name.
- conflict (<conflict> at a shell): The conflict, as the preview names it.
- ours (--ours at a shell): Whether to keep the factory's side.
- theirs (--theirs at a shell): Whether to take the template's side.
- both (--both at a shell): Whether to take both sides, where the preview says the conflict's `both`: the rewording in place of the base's lines inside the side that kept them.
- text (--file at a shell): The words the conflict becomes: the text of a file, never its path.

## factory_words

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
```

Reads a factory's words: its rules (the file they are kept in, their words, and why that file does not read) and its instruction (where it is kept, its words, why the file there does not read, and whether the store keeps text for it). Answers FactoryWords.

Calls `GET /api/factories/:name/words`.

Its arguments:

- name (<factory> at a shell): The factory's name.

## factory_words_put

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
```

Writes one part of a factory's words, the one the body names: its rules, the text the store keeps for its instruction, or where its instruction is kept (place); null clears it. A body naming none or more than one part is refused (Invalid), and writes nothing; a write of the instruction or its place, to a caller who does not hold factory-instruction (Forbidden, reason Ungranted). Answers FactoryWords as they read now, with removed on the part a clear took off.

Calls `PUT /api/factories/:name/words`.

Its arguments:

- name (<factory> at a shell): The factory's name.
- rules (--rules, --clear-rules at a shell): The rules every agent hired into the factory is told; null removes them.
- instruction (--instruction, --clear-instruction at a shell): The text the store keeps for the factory's instruction; null removes it.
- place (--path, --store, --clear-place at a shell): Where the factory's instruction is kept: { path } a file in its first folder, { store: true } the store, or null for NEMIA.md again.

## factory_trust

```text
  nemia factory trust <name>
    trust a factory's places for the harnesses its steps run on, so each
    place's own settings apply to them
```

Trusts a factory's places again where the store runs, asking each harness that keeps a trust. Answers FactoryTrusted, what was asked for each place.

Calls `POST /api/factories/:name/trust`.

Its arguments:

- name (<factory> at a shell): The factory's name.

## retry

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
```

Asks for another try or round of the step, written as a file the next pass acts on. Of a step waiting at a gate that lists files, past a loop, it declines each with the message and sends the loop's work back. An answer may say in decided whose decision it was, the caller's statement and no proof. Answers RunAsked with a 202: the ask's file and what it asked for.

Calls `POST /api/namespaces/:namespace/runs/:name/steps/:step/retry`.

Its arguments:

- namespace: The namespace, a run's factory (default for one that names none).
- name (<runId> at a shell): The run's name.
- step (<step> at a shell): The step's name.
- mode (--continue, --fresh, --recheck, --model at a shell): How the step is tried again: continue its session, start it fresh, or recheck its work; nudge is continue's former spelling. Left out, continue.
- off (--off at a shell): Takes back the try asked of the step and not yet filed (--off), or with round the round asked of its loop, setting the ask aside: no model, words, budget, answers or check beside it.
- model (--model at a shell): The model a fresh try runs on; left out, the step's own.
- round (--round at a shell): Whether this asks another round of the loop the step closes (--round), not another try.
- message (--message at a shell): The words the try is told: an answer to its needs, or what to do differently.
- budget (--budget at a shell): A raise of the step's cap in dollars (--budget), above what its tries have cost.
- answers (--answer at a shell): One answer to each question the step asks now, as the run's decision lists them under questions (GET /api/runs/:runId/decision): question is the question's title, word for word; chose the labels of the options chosen, never their letters, several only where the question takes several (multiple); own your own words, beside a choice or instead of one; none true where none of its options fits, with chose empty and own, if given, saying why.
- check (--check at a shell): With mode recheck, the one refused check of the step to run again (--check), by its name under checks:, every other check's task kept; left out, every check that did not pass runs again.
- decided (--own, --word-of at a shell): Whose decision an answer was, as the one who answers says: their own, or the word of a user, passed on. It is their statement, not proof: Nemia checks neither that they decided nor that the user said so. Absent where they did not say, and never guessed.

## approve

```text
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

Approves the step at its gate, recording who gave the approval, and refused to a caller who does not hold the role the gate names, where it names one; with off, takes the approval back. At a gate that lists files, files answers each by name: any decline approves nothing and sends the work back. It may say in decided whose decision it was, a statement by who calls and no proof. Answers RunApproved with a 202: the approval written, its file and what follows it, or where the work was sent back to.

Calls `POST /api/namespaces/:namespace/runs/:name/steps/:step/approve`.

Its arguments:

- namespace: The namespace, a run's factory (default for one that names none).
- name (<runId> at a shell): The run's name.
- step (<step> at a shell): The step's name.
- off (--off at a shell): Takes back the approval of a step that stands approved while nothing it approved has been filed (--off), with none of the keys below.
- message (--message at a shell): The words given with the approval, which the steps after it are told.
- answers (--answer at a shell): One answer to each question the step asks now, without which its approval is refused, whatever its message says: no option is taken for you, not even the recommended one. The run's decision lists them under questions (GET /api/runs/:runId/decision): question is the question's title, word for word; chose the labels of the options chosen, never their letters, several only where the question takes several (multiple); own your own words, beside a choice or instead of one; none true where none of its options fits, with chose empty and own, if given, saying why.
- budgets (--budget at a shell): The caps the approval sets on the steps after it, each a step and its dollars.
- declined (--decline at a shell): The changes the person declines at the gate; every change not named stands as a yes, but one that widens access.
- accepted (--accept at a shell): The changes that widen access the person accepts at the gate; one that widens access stands unanswered until accepted or declined.
- files (--accept-file, --decline-file at a shell): The answers of a gate that lists files, one a file. None is a yes to all it asks about; only declines is a yes to the rest; with one accept, every file asked about is answered. A file it only shows as not accepted (unasked) may be declined and never accepted, until the step after the gate is done. Any decline sends the work back, and nothing is approved.
- decided (--own, --word-of at a shell): Whose decision an answer was, as the one who answers says: their own, or the word of a user, passed on. It is their statement, not proof: Nemia checks neither that they decided nor that the user said so. Absent where they did not say, and never guessed.

## route

```text
  nemia route <runId> <condition> <route>
    route a condition by hand: the next tick takes your route over the
    condition's own answer, for the try it is on, and files the nodes
    that route starts in its routes. Refused once a node after it is filed or sent:
    nemia cancel <runId>, and start again.
```

Gives a condition step's route by hand, for its try that stands. Answers RunRouted: the condition, its try, the route and its file; the next pass files the steps whose when: names the route.

Calls `POST /api/namespaces/:namespace/runs/:name/steps/:step/route`.

Its arguments:

- namespace: The namespace, a run's factory (default for one that names none).
- name (<runId> at a shell): The run's name.
- step (<step> at a shell): The step's name.
- route (<route> at a shell): The route the condition takes, one of its routes:.

## condition

```text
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

Writes a condition a check of the step waits on, for the try the step is on: True lets the step go on, False refuses it as a failed check is, Unknown leaves it waiting. Named as a thing to do the step asks around its gate, True says it is done and any other status that it is not, and only a person writes it. Refused to the step's own session (403), for a condition the step does not wait on (422) and for another try (409). Answers RunConditionWritten: the condition as it stands.

Calls `PUT /api/namespaces/:namespace/runs/:name/steps/:step/conditions/:condition`.

Its arguments:

- namespace: The namespace, a run's factory (default for one that names none).
- name (<runId> at a shell): The run's name.
- step (<step> at a shell): The step's name.
- condition (<condition> at a shell): The condition's name, one a check of the step waits on in its condition:, or the name of a thing to do the step asks.
- status (--status at a shell): True: it holds, the step goes on. False: it does not, the step is refused as a failed check is. Unknown: not decided yet.
- try (--try at a shell): The try of the step the status speaks of, from 1; it must be the one the step is on.
- message (--message at a shell): The writer's words with the status: what it saw, and never what to do, which remedies says.
- reason (--reason at a shell): A short CamelCase code the condition's writer gives beside its message, such as Queued; its words are the writer's own.
- subject (--subject at a shell): What the condition is about, one line of 1 to 64 characters with no space at either end, such as #12. Left out, it has none, and a write without one clears the one before.
- link (--link at a shell): The web address that opens the subject, http or https, given only with a subject. Left out, it has none, and a write without one clears the one before.
- unblock (--unblock at a shell): Who unblocks a False: recheck (run the check again, as after a machine's memory kill), retry (try the step again, told the message) or person (waits on a person at once, no retry spent). Allowed with False only; left out, the step's checkFailurePolicy: decides.
- remedies (--remedies at a shell): The ways out of a False, the recommended one first, each a name with the commands to run in order or a hint in words. Allowed with False only; left out, Nemia works them out.

## refresh

```text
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

Brings the run onto its workflow's newest revision, or merges its base into its branch, as the RunRefresh body asks. Answers RunRefreshed with a 202: the drift it found, or the merge it asked of the looping step.

Calls `POST /api/namespaces/:namespace/runs/:name/refresh`.

Its arguments:

- namespace: The namespace, a run's factory (default for one that names none).
- name (<runId> at a shell): The run's name.
- step (<step> at a shell): With base, the looping step whose loop's work merges its base.
- base (--base at a shell): Whether the loop's work is sent to merge its base (--base), rather than the run pinned to the new revisions.
- off (--off at a shell): With base, takes back the merge of the base asked of the loop and not yet filed (--off), setting the ask aside.
- message (--message at a shell): With base, what the loop's work is sent back for (--message), handed to the step that does the work: it goes back even where the base merges cleanly. Refused with off.

## say

```text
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

Says words to the step's session, from the caller and who the body says they are from; words for a step whose session has not begun are kept for it, and answered as kept. Answers RunSaid with a 202: when they were taken, by which attempt, and what follows them.

Calls `POST /api/namespaces/:namespace/runs/:name/steps/:step/say`.

Its arguments:

- namespace: The namespace, a run's factory (default for one that names none).
- name (<runId> at a shell): The run's name.
- step (<step> at a shell): The step's name.
- text (<text> at a shell): The words said to the step's session; kept for it where it has not begun.
- from: Retired: who wrote the words is the caller the token says. One naming an agent is refused; one naming the person is read no further.

## check-output

```text
  nemia check-output <runId> <step> [--try <n>] [--check <name>] [--stderr] [--from <n> | --before <n>] [--limit <n>] [--last <n>] [--match <text>]
    what a step's try's check printed, its latest try or --try <n>, the check
    named by --check <name> where the step has several:
    stdout whole, or --stderr; --from <n> or --before <n> with --limit <n>,
    or --last <n>: one page; --match <text>: the lines containing it, any
    case, numbered
```

Reads a page of what one try of a run's step's check printed on stdout or stderr, read whole from the runtime while the check runs and after it ended: the lines from a line number, before one or the last ones, or only those containing a text, each under its number in the stream. Answers CheckOutput, with the lines to read on from and to read before.

Calls `GET /api/runs/:runId/steps/:step/tries/:try/check/output`.

Its arguments:

- runId (<runId> at a shell): The run's id, found among the runs the store lists in any namespace.
- step (<step> at a shell): The step's name.
- try (--try at a shell): The try's number, from 1.
- check (--check at a shell): The check to read, by its name in the step's checks; the step's only check where not given, refused where it has several.
- stream (--stderr at a shell): The stream to read, stdout or stderr; stdout where not given.
- from (--from at a shell): The line number to read on from, from 1, as a page's next says it; never with before or last.
- before (--before at a shell): The line number the lines answered end before, from 1, as a page's before says it: the limit lines held just before it; never with from or last.
- limit (--limit at a shell): How many lines to answer from there, or before it: 200 where absent, and never more than 2000; never with last.
- last (--last at a shell): How many of the last lines to answer; never with from, before or limit.
- match (--match at a shell): A text the lines answered contain, as it is, compared case-insensitively; every line where not given.

## logs

```text
  nemia logs <runId> <step> [--tail <n>]
    a step's session output, its last <n> lines with --tail
```

Reads the end of a run's step's session output, its last lines as tail asks. Answers StepLog, with whether there were more.

Calls `GET /api/runs/:runId/steps/:step/log`.

Its arguments:

- runId (<runId> at a shell): The run's id, found among the runs the store lists in any namespace.
- step (<step> at a shell): The step's name.
- tail (--tail at a shell): How many of its last lines to answer.

## stats

```text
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
```

Reads the flow numbers of every run in the store over the range and filters asked, as one view: all (the default, each group's numbers with tallies, the runs that did not read and the system's health), headline, factories (every factory side by side, with the machine they share), or a tab of the Stats page (overview, steps, agents, skills, checks), each comparing the range with the same number of days just before it; the overview also carries its Insights, which fixed rules find over the range and the window before; and idle, how long each factory and all of them together had no session and no check at work, by day and by reason, with what each is doing now. Answers Stats.

Calls `GET /api/stats`.

Its arguments:

- view (--view at a shell): What to answer: all (the default, the whole read with its tallies), headline, factories (every factory side by side and the machine), or one tab of the Stats page: overview, steps, agents, skills or checks; or idle, how long each factory sat idle and why, which only a factory filters. Only all takes by and tally.
- from (--from at a shell): The first UTC day of the range, as YYYY-MM-DD.
- to (--to at a shell): The last UTC day of the range, as YYYY-MM-DD.
- by (--by at a shell): What the rows go by: agent, step, factory, workflow or repo.
- tally (--tally at a shell): A tally key to answer whole, such as workedOut.topic: every value of it, where each other key keeps its 10 most counted.
- agent (--agent at a shell): Keep the facts of this agent.
- step (--step at a shell): Keep the facts of this step.
- workflow (--workflow at a shell): Keep the facts of this workflow.
- ofFactory (--factory at a shell): Keep the facts of this factory.
- ofRepo (--repo at a shell): Keep the facts of this repository.
- labelSelector (-l at a shell): A label query, given once or again: keep the runs whose labels one of them takes.

## step_file

```text
  nemia step file <runId> <step> <name>
    one file of a step's files directory
    the port's alone: no `nemia` verb runs it at a shell
```

Reads a file a run's step left, at its top or in a folder beneath it, by its path there (encoded whole as one segment, its `/` as `%2F`): from its files directory, as the bytes on disk with the headers that serve an agent's file safely. Answers the file, or a small picture of it where as asks one (thumbnail or preview), kept by the browser and asked again each time, or Gone where a prune removed it from the files directory.

Calls `GET /api/runs/:runId/steps/:step/files/:file`.

Its arguments:

- runId (<runId> at a shell): The run's id, found among the runs the store lists in any namespace.
- step (<step> at a shell): The step's name.
- file: The file's path under the step's folder, encoded whole as one segment of the request's path, its `/` as `%2F` (`e2e%2Fbar.png`). One that climbs out (`..`), is absolute, or passes a link is refused.
- as: What to answer of a picture: thumbnail, a WebP of at most 320 by 200 pixels cut from its top; preview, the whole picture as a WebP of at most 48 KiB, in an SVG of the original width and height; the file itself where not given, and where no such picture is made of it (a text, an SVG, a picture that does not read; for a preview, one that moves or is within 48 KiB already).
- beside: The address of the picture a preview is shown beside, the before of an after or the after of a before, as the api gave it: the two are made at one scale and quality, so they differ only where the originals do. Read with as=preview alone; one that is not there is left out.

## step_transcript

```text
  nemia step transcript <runId> <step>
    a read of a step's conversation
    the port's alone: no `nemia` verb runs it at a shell
```

Reads a page of a run's step's conversation from a cursor, the first or the last events after it, of the kinds asked. Answers StepTranscript: the events, the cursor to read on from, and whether the task still runs or may say more.

Calls `GET /api/runs/:runId/steps/:step/transcript`.

Its arguments:

- runId (<runId> at a shell): The run's id, found among the runs the store lists in any namespace.
- step (<step> at a shell): The step's name.
- after (--after at a shell): The cursor to read on from.
- limit (--limit at a shell): How many of the first events after the cursor to answer; never with last.
- last (--last at a shell): How many of the last events to answer; never with limit.
- kinds (--kinds at a shell): The kinds of event to answer, comma-separated; every one where not given.

- On the port: Answers 20 at most unless limit or last is given; to read on, give its answer's cursor as after.

## series

```text
  nemia series [--range 24h|7d|30d|all] [--json]
    the system's series over a range: a pass's time and its phases, its
    journal reads, the runs in the store, the sessions queued and admitted
    and the longest wait, the load, and the quota used. --range: 24h (a
    point a minute, the default), 7d or 30d (an hour), all (a day);
    --json: the whole answer
```

Reads the floor's series over a range (24h, 7d, 30d or all), each series and label set's points in time. Answers SeriesRead.

Calls `GET /api/series`.

Its arguments:

- range (--range at a shell): The range the series are read over: 24h, 7d, 30d or all.

## agents_card

```text
  nemia agents card <name> [--repo .] [--from repo|user|builtin]
    an agent in the shape of an A2A Agent Card, JSON on stdout and
    nothing else — every field the protocol marks REQUIRED but
    supportedInterfaces, which is left out because nothing here serves an
    agent over A2A. The card describes; it is not an address
```

Reads an agent as an A2A Agent Card, with the truth about it: it is not served over A2A, and why says what the card leaves out. Answers AgentCard.

Calls `GET /api/namespaces/:namespace/agents/:name/card`.

Its arguments:

- namespace: The namespace the object is in: the name of its factory, default for one that names none.
- name (<name> at a shell): The object's name, unique in its namespace for its kind.
- origin (--from at a shell): The one origin asked for, whose definitions are served shadowed or not, each saying what shadows it; absent, every origin.
- repo (--repo at a shell): The path on the api's machine of a repository a factory works on, or a folder under one, read as that repository; absent, the person's library and the builtins alone.

## agents_sources

```text
  nemia agents sources [--path <folder>]
    the agent files the store knows of, to copy into the store's library:
    each repository's, the library's, and those of a --path <folder>
```

The agent files the store knows of, to copy into the person's library: each repository's, the library's, and those of a folder named.

Calls `GET /api/agent-sources`.

Its arguments:

- path (--path at a shell): A folder of agent files on the api's machine, listed besides those the store knows of; absent, the store's alone.

## agents_custom

```text
  nemia agents custom <name> [--file <path>|-] [--clear] [--repo .]
    your custom instructions for an agent: words you add to it without
    rewriting it, kept in <store>/custom-instructions/<name>.md and told
    after its instructions. Bare, prints them; --file writes them (- for
    stdin); --clear removes them. Words only: a frontmatter block is
    refused. A run keeps the words it was started with; nemia, the
    store's own agent, is told them in her open session
```

Reads a person's custom instructions for an agent's name, Nemia's included, told to whichever agent of that name a run finds: its file, its words, and why the file does not read where it does not. Answers AgentInstructions.

Calls `GET /api/agents/:name/instructions`.

Its arguments:

- name (<name> at a shell): The library item's name, unique in the store's library for its kind.
- repo (--repo at a shell): The path on the api's machine of a repository a factory works on, whose agents the name is looked for in; absent, the person's library and the builtins alone.

## agents_custom_put

```text
  nemia agents custom <name> [--file <path>|-] [--clear] [--repo .]
    your custom instructions for an agent: words you add to it without
    rewriting it, kept in <store>/custom-instructions/<name>.md and told
    after its instructions. Bare, prints them; --file writes them (- for
    stdin); --clear removes them. Words only: a frontmatter block is
    refused. A run keeps the words it was started with; nemia, the
    store's own agent, is told them in her open session
```

Writes the person's custom instructions for an agent's name, which every factory's steps on it are told; words null clears them, and the answer says in removed whether there were words to remove.

Calls `PUT /api/agents/:name/instructions`.

Its arguments:

- name (<name> at a shell): The library item's name, unique in the store's library for its kind.
- repo (--repo at a shell): The path on the api's machine of a repository a factory works on, whose agents the name is looked for in; absent, the person's library and the builtins alone.
- words (--file, --clear at a shell): What the agent is told after its own instructions; the last write wins. null removes them.

## skills_add

```text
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

Installs a skill from its source into the person's library: its whole folder at one commit, pinned, with its license beside it. Refused with a 409 where the library holds that name already, or where a commit is given that the ref no longer names. With dryRun it writes nothing and answers the SkillInstallPlan: the commit, license and digest an install would pin.

Calls `POST /api/skills/install`.

Its arguments:

- source (<source> at a shell): Where the skill is: owner/repo on GitHub, a GitHub folder URL, a page of skills.sh, a git URL, or the absolute path of a git repository on the machine Nemia runs on.
- skill (--skill at a shell): The skill to install where the source holds several.
- ref (--ref at a shell): The branch or tag to install from; the source's default branch where left out.
- dryRun (--dry-run at a shell): Whether to say what the install would pin, and write nothing: the answer is a SkillInstallPlan.
- commit (--commit at a shell): The commit the person was shown: the install is refused with a 409 where the ref names another commit now.

## skills_update

```text
  nemia skills update [<name>] [--discard-edits]
    an installed skill updated to the commit its ref names now, listing the
    files it changed. A skill you edited is kept, and the update refused,
    unless you add --discard-edits. With no name, lists each installed skill
    and what an update would change, and writes nothing
```

Updates an installed skill to the commit its ref names now, and answers the files it changed; with dryRun it writes nothing. Refused with a 409 naming the edited files where the person's library holds an edit, unless discardEdits is set.

Calls `POST /api/skills/:name/update`.

Its arguments:

- name (<name> at a shell): The library item's name, unique in the store's library for its kind.
- discardEdits (--discard-edits at a shell): Whether an edit made in the library may be written over; an edited skill is refused otherwise.
- dryRun: Whether to say what an update would do, and write nothing.

## catalogs_add

```text
  nemia catalogs add <source> [--ref <ref>] [--name <name>] [--trust <trust>]
    a catalog added: a repository read for its items, a Claude Code plugin
    marketplace or a repository of skills. The source is owner/repo on GitHub,
    a git URL, or the absolute path of a git repository on this machine.
    It starts unreviewed unless you say --trust official, trusted or unreviewed
```

Adds a catalog by the person alone: fetches the repository's commit, reads it as a plugin marketplace or a skill repository and keeps its items. Refused where it is neither, or where the name or the repository is held, and, where it is added as official or trusted, to a caller who does not hold unvouched-code store-wide (Forbidden, reason Ungranted). Answers 201 with the Catalog.

Calls `POST /api/catalogs`.

Its arguments:

- source (<source> at a shell): owner/repo on GitHub, a git URL, or the absolute path of a git repository on the machine Nemia runs on.
- ref (--ref at a shell): The branch or tag to follow, the default branch where none is given.
- name (--name at a shell): The name to keep it under, else the marketplace's own name, else the repository's last segment.
- trust (--trust at a shell): The trust label to give it, unreviewed where none is given.

## catalogs_update

```text
  nemia catalogs update <name>
    a catalog's repository read again at the tip of its ref: its items are
    listed again and its trust label kept
```

Reads the catalog's repository again at the tip of its ref, by the person alone, keeping its trust label. Answers the Catalog.

Calls `POST /api/catalogs/:name/update`.

Its arguments:

- name (<name> at a shell): The catalog's name, unique store-wide.

## plugins_add

```text
  nemia plugins add <plugin>@<catalog>
    a plugin of a marketplace catalog installed into your library: its skills and
    the MCP servers the library takes, each pinned at one commit with its origin.
    A server that is an npm package is recorded at one exact version, the current
    one where the plugin names none, and its environment as written, for whoever
    reads your library. Its hooks, commands, agents, language servers and the rest
    are not installed, and each is named with its reason. Add the catalog first
    with nemia catalogs add <source>
```

Installs a plugin of a marketplace catalog into the library, by the person alone: its skills and the MCP servers the library takes, remote ones and those that are an npm package, each pinned with its origin. A package the plugin names no exact version of is recorded at the version npm gives now, and the install is refused where npm does not answer. The environment of a server is recorded as written. Its hooks, commands, agents, language servers and every other part are left out, each named with its reason. Refused where a name is held, and nothing is written. Answers 201 with what was installed and what was left out.

Calls `POST /api/catalogs/:name/install`.

Its arguments:

- name (<plugin> at a shell): The catalog's name, unique store-wide.
- plugin (<plugin> at a shell): The plugin's name, as the catalog's marketplace lists it.

## plugins_update

```text
  nemia plugins update [<plugin>@<catalog>] [--dry-run] [--discard-edits]
    an installed plugin updated to what its catalog holds now (move the catalog
    with nemia catalogs update), part by part. A part you edited is kept, and the
    update refused, unless you add --discard-edits. --dry-run says what each part
    would do and writes nothing, as does an update with no id, for every plugin
```

Updates an installed plugin to the commit its catalog holds now, by the person alone, and answers each part's change; with dryRun it writes nothing. Refused with a 409 where a part was edited in the library, unless discardEdits is set, or a name the plugin now brings is held.

Calls `POST /api/catalogs/:name/plugins/:plugin/update`.

Its arguments:

- name (<plugin> at a shell): The catalog's name, unique store-wide.
- plugin (<plugin> at a shell): The plugin's name in the catalog.
- dryRun (--dry-run at a shell): Whether to say what an update would do, and write nothing.
- discardEdits (--discard-edits at a shell): Whether an edit made in the library may be written over; an edited part is refused otherwise.

## agents_run

```text
  nemia agents run user <name> --brief <words>
    an agent of the user library tried on a short brief, in a folder of its own,
    capped at $1
```

Tries an agent of the person's library on a short brief, in a folder of its own, under a small cap.

Calls `POST /api/agents/:name/try`.

Its arguments:

- name (<name> at a shell): The library item's name, unique in the store's library for its kind.
- brief (--brief at a shell): What the agent is asked to do.

## cancel

```text
  nemia cancel <runId>
    cancel a run: stop what it has in flight, and file nothing more
```

Calls the run off: asks every task it has in flight to stop, and files nothing more of it. Answers RunCancelled, the plan it followed, a run already over included.

Calls `POST /api/namespaces/:namespace/runs/:name/cancel`.

Its arguments:

- namespace: The namespace, a run's factory (default for one that names none).
- name (<runId> at a shell): The run's name.

## hold

```text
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

Puts a hold on the run, until the runs the body names succeed or, naming none, until a person lifts it, recording who put it. Answers RunHeld.

Calls `POST /api/namespaces/:namespace/runs/:name/hold`.

Its arguments:

- namespace: The namespace, a run's factory (default for one that names none).
- name (<runId> at a shell): The run's name.
- until (--until at a shell): The runs the hold waits on to succeed (--until); left out, a hold only a person lifts.
- why (--why at a shell): The person's words for why, one line.
- by (--by at a shell): Who puts the hold, one line.

## unhold

```text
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

Lifts the run's hold now, recording who lifted it. Answers RunHeld, lifted.

Calls `DELETE /api/namespaces/:namespace/runs/:name/hold`.

Its arguments:

- namespace: The namespace, a run's factory (default for one that names none).
- name (<runId> at a shell): The run's name.

## release

```text
  nemia release <runId>
    let go every run that waits on this one — --after, hold --until and a
    card's after: alike — as if it had succeeded. For a run that will not
    succeed on its own: one that failed or was cancelled and whose work you
    merged by hand. Written once, never taken back. Refused of a run
    that has already succeeded or been released.
```

Lets go every run that waits on this one (--after, a hold --until, a card after:) as if it had succeeded, for a run that will not on its own, recording who did. Written once, never taken back. Answers RunReleased.

Calls `POST /api/namespaces/:namespace/runs/:name/release`.

Its arguments:

- namespace: The namespace, a run's factory (default for one that names none).
- name (<runId> at a shell): The run's name.

## assign

```text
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

Puts the run in the hand the body names, or the caller’s: what it asks of a person is theirs to answer until given back, the run is over, or an ask waits past their time. Answers RunAssigned.

Calls `POST /api/namespaces/:namespace/runs/:name/assignee`.

Its arguments:

- namespace: The namespace, a run's factory (default for one that names none).
- name (<runId> at a shell): The run's name.
- to (--to at a shell): Who has the run in hand, one line; left out, the OS user of the client that asks.
- why (--why at a shell): The words for why they have it, one line.
- for (--for at a shell): How long an ask may wait on them before the run is the person’s move again, as 90s, 10m or 2h (1s to 23h); left out, 1h.

## unassign

```text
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

Gives the run back now, recording who gave it back. Answers RunAssigned, ended.

Calls `DELETE /api/namespaces/:namespace/runs/:name/assignee`.

Its arguments:

- namespace: The namespace, a run's factory (default for one that names none).
- name (<runId> at a shell): The run's name.

## wait

```text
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

Waits on the feed for lines the label queries take, from a cursor, up to a bound. Answers FeedWait: why it ended, the lines as Events, and the cursor the next wait starts from; with ?dryRun=All it checks the wait and answers at once. It is the fallback for a client that can only call tools, and it polls: the MCP port's instructions name the two ways that need no polling, a channel and a subscriptions/listen stream of the feed's resources.

Calls `GET /api/feed/wait`.

Its arguments:

- labelSelector (-l at a shell): A label query, given once or again, each as `nemia watch -l` takes it.
- from (--from at a shell): The cursor to read from; the feed's end when none.
- for (--for at a shell): The bound, as `nemia wait --for` takes it (30s, 4m).
- dryRun (--dry-run at a shell): All checks the wait without waiting: every refusal of a wait is answered, else at once bound, no lines, and the cursor the wait would start from.

## prune

```text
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

Lets go of what a run no longer needs: its lines, its worktrees and its files, keeping what cannot go yet with why; with preview, lists what it would free and removes nothing. Answers RunPruned.

Calls `POST /api/namespaces/:namespace/runs/:name/prune`.

Its arguments:

- namespace: The namespace, a run's factory (default for one that names none).
- name (<runId> at a shell): The run's name.
- unmerged (--unmerged at a shell): Prunes a run nobody merged (--unmerged).
- artifacts (--artifacts at a shell): Prunes its steps' files too (--artifacts).
- preview: Judges and lists it with what it would free, removing nothing, as nemia prune does before it asks.

## pause

```text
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

Pauses the store: no pass starts new work, and each session parks at the end of its tool call, a call still in flight past the timeout cut; with now, the work in flight is cut at once. Answers the pause put, with what it cut and left, or that an earlier pause was kept.

Calls `POST /api/pause`.

Its arguments:

- why (--why at a shell): Why to pause.
- by (--by at a shell): Who pauses.
- timeout (--timeout at a shell): How long a call in flight is given, as 15m; the store timeout where left out.
- now (--now at a shell): Whether to pause at once, cutting what is at work.

## pause-timeout

```text
  nemia pause-timeout [<d>]
    the store's pause timeout: how long nemia pause, nemia service restart and
    nemia upgrade give each tool call in flight to end before it is cut; bare,
    the timeout in force (10m by default); given one, sets it: digits and s, m
    or h, from 1s to 23h, as 90s, 10m or 2h. nemia pause --timeout <d> gives one
    pause a timeout of its own
```

Sets the store's pause timeout from the body. Answers PauseTimeoutAnswer, the timeout in force and that this call wrote it.

Calls `PUT /api/pause/timeout`.

Its arguments:

- timeout (<timeout> at a shell): The new timeout (`nemia pause-timeout <d>`): digits and s, m or h, from 1s to 23h, as 10m.

## resume

```text
  nemia resume
    resume the store: each session parked goes on as the same try, and the
    next pass files what waits
```

Lifts the store's pause: each parked session goes on as the same try, and the next pass files what waits. Answers Resumed, the pause lifted.

Calls `DELETE /api/pause`.

## paused

```text
  nemia paused
    the store's pause, what finishes under it, and each check it holds
    the port's alone: no `nemia` verb runs it at a shell
```

Reads the store's pause, or null where none stands, with each task still finishing under it and each session and check it holds; by `include`, also the pause timeout in force and what a pause at once would cut and cost. paused alone where none is named. Answers PausedRead.

Calls `GET /api/pause`.

Its arguments:

- include: The parts the read answers, comma-separated; the read's own where none is named.

## status

```text
  nemia status
    Nemia, the store's own agent: where she is, how to reach her, and each
    binding that names her (the factory and the role). A factory she is bound
    to nothing in is left alone; edit lets her act and asks you what waits on
    you; admin lets her answer too, under the rules you confirmed
    (nemia policy <agent>). Her session stops once no binding names her
```

Reads where Nemia is: her task and its session, how a person reaches her, what her ended sessions cost, and each binding that names her. Answers NemiaStatus.

Calls `GET /api/nemia`.

## retention

```text
  nemia retention <factory> [--succeeded-days <n>] [--failed-days <n>] [--transcripts-days <n>] [--dry-run]
    how long the finished runs of a factory keep their work folders,
    worktrees and transcripts, and set it: days from 0, never to keep them,
    or server to follow the server. With no clock it changes none and says
    what holds, who set it and what is past it already. --dry-run says that
    of the days given. Only you set them
```

Sets how many days the finished runs of a factory keep their work folders or worktrees, by how they ended, and their transcripts: a whole number from 0, never, or server to follow the server; a clock left out stays as it is. Answers FactoryRetention: the days that hold with who set each, and how many runs, and their bytes, are past them already. With ?dryRun=All nothing is written. Only the admin role grants it (Forbidden), since what is past its days is removed for good. A factory the store does not list is NotFound.

Calls `PUT /api/factories/:name/retention`.

Its arguments:

- name (<factory> at a shell): The factory's name.
- dryRun (--dry-run at a shell): All previews the call: nothing is written, and the answer is the plan.
- succeeded (--succeeded-days at a shell): Days a run that succeeded keeps its folder, never, or server for the server’s.
- failed (--failed-days at a shell): Days a run that failed or was cancelled keeps its folder, never, or server for the server’s.
- transcripts (--transcripts-days at a shell): Days a run’s transcripts are kept, never, or server for the server’s.

## memory

```text
  nemia memory [<fact>]
    what Nemia keeps of the store: bare, her facts' names; given one, its
    words. Read only: her session alone writes them
```

Reads the facts Nemia keeps: the folder they are in and their names, and with `fact` that one fact with its words. Answers NemiaMemory.

Calls `GET /api/nemia/memory`.

Its arguments:

- fact (<fact> at a shell): The name of one fact, to read it with its words.

## policy

```text
  nemia policy <agent>
    the agent's rules at auto: the answers it may give unasked, in force once
    you confirm them, and what it proposed from your custom instruction,
    with the words the machinery cannot hold, kept as guidance
```

Reads an agent's rules for auto: the person's list, the rules in force, what the agent proposed, its custom instruction, and the builtin rule. Answers PolicyList.

Calls `GET /api/policy/:name`.

Its arguments:

- name (<name> at a shell): The agent's name.

## policy_propose

```text
  nemia policy propose <agent> --file <path>|-
    the agent's proposal: rules from your custom instruction, as JSON,
    with the words the machinery cannot hold kept as guidance; none is in
    force until you confirm it (nemia policy confirm)
```

Records what an agent proposes from its custom instruction, the rules and the guidance the body's words hold, over what it proposed before. Answers PolicyList as it is after.

Calls `PUT /api/policy/:name/proposal`.

Its arguments:

- name (<name> at a shell): The agent's name.
- words (--file at a shell): The proposal as JSON text, `{ "rules": [...], "guidance": [...] }`: the rules it proposes and the words kept as guidance.

## policy_confirm

```text
  nemia policy confirm <agent> <id> --words '<words>'
    put in force a rule the agent proposed, or the default again, as its
    words read: from then on, at auto, the answer it names is given unasked
    where it holds. Refused once the rule reads otherwise. Your first confirm
    keeps the default beside it. Asked of you every time
```

Puts in force a rule the agent proposed, as the person read it, by the words the body sends, which must be the rule's. A rule that approves proposals asks its confirmer for the roles it hands on, in the rule's factory: own-proposals where it takes anyone's proposals or names them, wider-access where it takes a widening, factory-instruction where it updates the Factory (Forbidden, reason Ungranted). Answers PolicyList as it is after.

Calls `PUT /api/policy/:name/rules/:id`.

Its arguments:

- name (<name> at a shell): The agent's name.
- id (<id> at a shell): The rule's id.
- words (--words at a shell): The rule as the person read it, so what is confirmed is what they read.

## policy_rm

```text
  nemia policy rm <agent> <id>
    take a rule out of force, the default among them: what it allowed is
    asked of you again. Asked of you every time
```

Takes a rule of an agent's out of force, the builtin one among them. Answers PolicyList as it is after.

Calls `DELETE /api/policy/:name/rules/:id`.

Its arguments:

- name (<name> at a shell): The agent's name.
- id (<id> at a shell): The rule's id.

## policy_reach

```text
  nemia policy reach <agent> (--factory <name> | --run <runId>)
    which steps at their gate the agent's rules in force could ever approve
    unasked, in a factory or a run: why each other rule cannot (a step approved
    before it runs has done nothing to recommend or check; one with no check
    never passed one), what keeps a rule from a run now, and the rules that would
```

Reads how far an agent's rules in force reach in a factory: how many of the steps at their gate they reach, a row for each, the rules suggested for the rest, and the whole proposal to propose them by. Answers PolicyReach.

Calls `GET /api/policy/:name/reach`.

Its arguments:

- name (<name> at a shell): The agent's name.
- factory (--factory at a shell): The factory whose steps at their gate are read; exactly one of `factory` and `run`.
- run (--run at a shell): The run whose steps at their gate are read; exactly one of `factory` and `run`.

## doctor

```text
  nemia doctor [--json]
    every piece this server needs before a run: each harness installed and
    signed in, the service and its linger, the bind, the machine, the git
    identity, each factory's workflows' and repository's needs, a factory, a
    newer release — each in place or missing, with the command or fix that
    puts it there. --json: the whole read
```

Reads every piece the server needs to run its factories, each in place, missing or not activated, what it costs while missing, and the fix that puts it there. Answers Readiness.

Calls `GET /api/readiness`.

## doctor_fix

```text
  nemia doctor fix <need> [--factory <factory> [--workflow <workflow>]] [--index <n>] [--answer <name>=<value>]... [--detach]
    start a need's fix on this server, as nemia doctor lists it: a place's
    or a harness's need by its name, a workflow's with its --factory and
    --workflow, a repository's with its --factory alone; --index picks
    among its fixes, --answer gives each answer it asks. Follows what it
    prints to its end, a code it shows set apart; --detach starts it and
    returns
```

Starts one of a missing piece's fixes on the server, with the answers its asks were given. Answers the Fix started: its id, what it fixes and its phase.

Calls `POST /api/readiness/fixes`.

Its arguments:

- need (<need> at a shell): The need whose fix to start.
- factory (--factory at a shell): The factory of a workflow's need, or the factory alone of a repository's need; absent for a place's or a harness's.
- workflow (--workflow at a shell): The workflow of a workflow's need.
- index (--index at a shell): Which of its fixes to start; the first where left out.
- answers (--answer at a shell): The answers its asks were given, by their names.

## token_add

```text
  nemia token add <name> --user <user> [--expires <when>]
    mint a token under a name, printed this once: the store keeps only its
    digest. A request presenting it, as Authorization: Bearer <token>, is
    the user --user names: owner for your own device, or another user held
    to the roles bound to it (nemia apply -f). --expires 8h, 30d, <n>h,
    <n>d, YYYY-MM-DD, YYYY-MM-DDTHH:MM or never (the default) says when it
    stops working.
    nemia token rm frees it
```

Mints a standing token that signs in a named user, expiring when asked. Answers TokenMinted with a 201, the token itself once, which the store keeps only the digest of.

Calls `POST /api/tokens`.

Its arguments:

- name (<name> at a shell): The new token's name: the device or the use it is for.
- user (--user at a shell): The user a request presenting it signs in, by name (owner for your own device).
- expiresAt (--expires at a shell): When the token expires, an ISO 8601 time after now; left out, it never expires.

## token_ls

```text
  nemia token ls
    the tokens, by name: the user each signs in, its roles, who minted it,
    when it was minted and when it expires. Never a token itself
```

Lists the standing tokens the store keeps by name, each with the user it signs in, who minted it, the roles bound to that user, when it expires and whether it has; never the token. Answers TokenList.

Calls `GET /api/tokens`.

## token_rm

```text
  nemia token rm <name>
    retire the token named <name>: a request presenting it is refused
    from then on
```

Retires a standing token by its name, so it is refused from then on. Answers the Token retired.

Calls `DELETE /api/tokens/:name`.

Its arguments:

- name (<name> at a shell): The name of the token to retire.

## audit

```text
  nemia audit [--user <name>] [--since <duration>] [--since-time <time>] [--limit <n>]
    the writes the api recorded, newest first: who made each, when, the
    endpoint, what it was aimed at, how it was answered and its take-back
    where one exists. --user keeps one user's writes, --since 12h (s, m,
    h or d) or --since-time <ISO time> keeps the writes after a time.
    Reads are not recorded, and nor are the writes of nemia --local.
    A factory's files changed outside Nemia are listed too, with what
    changed; --user leaves them out, since nothing says who made them
```

Lists the writes the api recorded and the changes of a factory's files made outside Nemia, newest first, a page at a time, by who made them and since when; a read that names a user leaves out the changes made outside. Answers an AuditEventList. Reads are never recorded; the record is kept 30 days.

Calls `GET /api/auditevents`.

Its arguments:

- limit (--limit at a shell): The most entries a page holds, a whole number from 1.
- continue: The token the page before answered, to read the page after it; absent, the first page.
- user (--user at a shell): Keeps one user's writes, by the username, and leaves out the edits made outside Nemia, which name nobody; absent, every entry.
- since (--since, --since-time at a shell): Keeps the entries dated at or after this ISO 8601 time; absent, every entry kept.

- On the port: Answers 20 at most unless limit is given; to read on, give its answer's metadata.continue as continue.

## pairings_ls

```text
  nemia pairings ls
    the pairings the store keeps, newest first: the client that asked, and
    whether it waits for your approval, is approved, was claimed or lapsed.
    Never a code: approve the one the client shows with nemia pairings approve
```

Lists the pairings the store keeps, newest first, never their code nor their secret. Answers PairingList.

Calls `GET /api/pairings`.

## pairings_approve

```text
  nemia pairings approve <code>
    approve the pairing whose code a client shows (XXXX-XXXX, in either
    case, the dash left out or not): the client's next ask claims a token
    of yours minted then, named after it; nemia token rm <name> revokes it
```

Approves a pairing by the short code the client shows, so the client may claim it. Answers the Pairing.

Calls `POST /api/pairings/approve`.

Its arguments:

- code (<code> at a shell): The pairing's short code, as the client shows it, in either case, with or without its dash.

## open

```text
  nemia open [--base <url>] [--no-browser]
    open the board in this machine's browser, signed in: a first-visit link
    is minted (a token of yours, named board-<day>) and opened, under
    localhost on this machine, or the server a remote context names. Where
    no browser can be opened the link is printed, to open once within ten
    minutes; --base <url> mints it under the name you reach the board by;
    --no-browser opens nothing and prints the link, once, to open elsewhere
```

Mints a single-use first-visit link the browser that opens it claims, with no approval. Answers LinkMinted, once: the link to open and when it lapses.

Calls `POST /api/links`.

Its arguments:

- base (--base at a shell): The base the link is printed under; the board's own address where left out.

## upload_link

```text
  nemia upload link
    a one-use link that sends one file, of 64 MiB at most, to a namespace,
    for a card (inbox_add, inbox_attach) or a start (start, inbox_start) to
    name by the id the upload answers
    the port's alone: no `nemia` verb runs it at a shell
```

Makes a link that uploads one file of up to 64 MiB to the namespace, with no token, as whoever asks for it here: used once, within ten minutes, for this namespace alone. Answers UploadLink, once: its url, when it lapses, and the command line that sends a file to it, which prints the File. Name that File by its id, as file, on a card or among the inputs of a start in the same namespace.

Calls `POST /api/namespaces/:namespace/files/link`.

Its arguments:

- namespace: The namespace, a factory (default for none), whose starts may name the file.
- base: The http or https address you reach this api at, https://nemia.example.org, which the link is made under. Left out, the address this request came by; give it where a proxy in front hides its public name and the link answered is one you cannot reach.

## upgrade

```text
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

Starts the server's upgrade to the release the body's tag names, run as a job of the engine that outlives the daemon it restarts. Answers the Upgrade started.

Calls `POST /api/upgrades`.

Its arguments:

- tag (<tag> at a shell): The release to upgrade the server to, by its tag (v0.4.0), as `nemia upgrade <tag>` takes it.

## daemon

```text
  nemia daemon [--include <parts>] [--last <n>] [--json]
    the store's daemon, started where none ticks it (as any command that
    ticks starts it, unless NEMIA_DAEMON_START=off): its state, its pid and
    the url the api serves at, from its lease. --include <parts>: also the
    quota (quota), the run slots (ceilings) and the recent passes (passes),
    comma-separated; --last <n>: the last n passes. --json: the whole answer
```

Reads the store's daemon, as its file says itself (where it stands, who started it, where it serves and when it last moved) and, by `include`, the subscription's quota, the run slots and the recent passes. daemon alone where none is named; the quota is asked only where named. Answers DaemonRead.

Calls `GET /api/daemon`.

Its arguments:

- include (--include at a shell): The parts the read answers, comma-separated; the read's own where none is named.
- last (--last at a shell): How many of the recent passes to read, for the passes part.

## workflows_step

```text
  nemia workflows step <from> <name> <step>
    one step of a workflow folder, loaded
    the port's alone: no `nemia` verb runs it at a shell
```

Reads one step of a workflow for its page, in the namespace's factory: what it would be told by layer, the agent hired into it and the factories that hire into it, its skills, servers and rules as the agent's share and the step's, the words in each layer, where each common key comes from, and its newest runs. Answers WorkflowStepPage.

Calls `GET /api/namespaces/:namespace/workflows/:name/steps/:step`.

Its arguments:

- namespace: The namespace the object is in: the name of its factory, default for one that names none.
- name (<name> at a shell): The object's name, unique in its namespace for its kind.
- step (<step> at a shell): The name of the step in the workflow.
- origin: The one origin asked for, whose definitions are served shadowed or not, each saying what shadows it; absent, every origin.

## decide

```text
  nemia decide <runId> [--sensitive <globs>]
    what the run produced, and the choice it leaves you (nemia decide --help)
```

Reads what there is to decide of the run: what it changed, its checks, its reviews, its cost and the questions waiting on you, or why there is nothing yet (waiting, holding, running). Answers RunDecision, the files ?sensitive= names shown in full and the diffs ?diffs= names whole.

Calls `GET /api/runs/:runId/decision`.

Its arguments:

- runId (<runId> at a shell): The run's id.
- sensitive (--sensitive at a shell): Comma-separated globs whose changed files the decision shows in full (nemia decide --sensitive); none is where it is not given.
- diffs: Comma-separated paths whose diffs it answers whole, * for every one; every other file's lines are left out, its path and counts kept. Not given, no diff is answered whole.

- On the port: Sends diffs= where the call gives no diffs: give it to ask otherwise.

## get

```text
  nemia get <resource>[/<name>] [<name>] [-n <namespace> | -A] [-l <selector>]... [-o json|yaml|name|wide] [--show-labels] [-L <key>]... [--keys <names>] [--include <part>]
    the objects of a resource the api serves, or one by its name; runs prints
    the runs' steps, what waits on you and the daemon, cards the cards in play (nemia get --help)
```

Reads the objects of a kind, or one by its name: the kind's own list or read, found through discovery and called as its endpoint, so a list is a page and a line an item.

Calls the endpoint of the resource's kind, found through discovery when it is called (`explain` lists the resources).

Its arguments:

- resource (<resource> at a shell): The kind to act on, by its plural as `explain` lists them: runs, cards, factories, skills, subscriptions, and the rest.
- name (<name> at a shell): The object's name; left out, the kind's objects are listed.
- namespace (-n, --namespace at a shell): The namespace the object is in: the name of its factory. Left out, a call asks outside a namespace first where the kind has a read there (a run's or a card's name or list, the library, a subscription), then in default.
- allNamespaces (-A, --all-namespaces at a shell): Ask outside a namespace: every namespace for a list, the store-wide name for one object, the store's library for a skill, an agent, an MCP server or a workflow.
- limit (--limit at a shell): The most items a list page holds, a whole number from 1.
- continue (--continue at a shell): The token of the next page, as the last page named it.
- labelSelector (-l, --selector at a shell): The labels the items must hold, comma-joined: team=core,tier!=gold.
- fieldSelector (--field-selector, --phase at a shell): The fields the items must hold, in the kind's own terms: status.state!=finished for runs, status.inPlay=true or status.phase=<phase> for cards.
- keys (--keys at a shell): Of one run by its name: the keys of it to answer alone, comma-separated, each a dotted path from its root, a list read through to each item: status.phase, status.steps.check.
- include (--include at a shell): Of one factory by its name: a part to answer beside it, settings, storage: each setting it declares, with its value and what reads it, in status.settings; or what its runs hold on the disk, in status.storage.
- search (--search at a shell): Cards only: the words a card's title or name must hold.
- orderBy (--sort at a shell): Cards only: the order of the list: metadata.creationTimestamp desc, metadata.creationTimestamp, metadata.name.

- On the port: Answers a line per item, as `get -o wide` prints them.
- On the port: Answers 20 at most unless limit is given; to read on, give the token its last line names as continue.

## apply

```text
  nemia apply -f <file|-> [-n <namespace>] [--no-trust] [--dry-run]
    write the objects a file holds whole, each as the api serves its kind;
    --dry-run checks the file and writes nothing (nemia apply --help)
```

Writes one object whole, given under object as get answers it: made where it is missing and its kind allows it, written where it changes what is served, left alone where it does not. To change one, get it, edit it and send it back whole, a card for instance as { "object": { "apiVersion": "nemia/v1", "kind": "Card", "metadata": { "name": "my-card", "namespace": "default" }, "spec": { "body": "The idea.", "from": ["a-run"] } }, "dryRun": true }. The spec replaces the one served, so send every field you mean to keep. status may stay in and is ignored. metadata.resourceVersion, where it is there, refuses the write if another changed the object since. An object of a list, or a write's answer, lacks its files' content and is refused: get it by its name. A kind's fields are read with explain (resource: "card.spec"). The last line of the answer says what was done, <plural>/<name> created, configured or unchanged, ending (dry run) where nothing was written.

Calls the endpoint that makes or writes the object's kind, found by its kind when it is called (`explain` lists the kinds).

Its arguments:

- object (-f, --filename at a shell): The object whole, as get answers one: apiVersion, kind, metadata (its name, and its namespace where its kind has one) and spec.
- namespace (-n, --namespace at a shell): The namespace of an object whose metadata names none: the name of its factory. default where neither does.
- dryRun (--dry-run at a shell): Check the write without making it: every check runs, nothing is written, and the answer is the object as it would be, or the refusal the write would get.
- noTrust (--no-trust at a shell): Leave a writable Volume it makes untrusted, as the harness asks; it can be trusted later.

## delete

```text
  nemia delete <resource>[/<name>] [<name>] [-n <namespace>]
    remove one object of a resource the api serves, by its name; a run is
    forgotten whole, with every step's tries (nemia delete --help)
```

Removes one object of a kind, by its name: the kind's own delete, found through discovery. A run is forgotten whole, whatever started it. A factory is deleted with its runs, over time: the call answers removing; the same call again answers how far it is, with the files kept and the transcripts left so far, and NotFound once it is over. Its kept files are then listed by get products in the default namespace. To remove a single try, a run started from an agent's page, name that run: it is a run of its own, and no other goes with it. One try of a step is not removed alone.

Calls the endpoint of the resource's kind, found through discovery when it is called (`explain` lists the resources).

Its arguments:

- resource (<resource> at a shell): The kind to act on, by its plural as `explain` lists them: runs, cards, factories, skills, subscriptions, and the rest.
- name (<names> at a shell): The object's name.
- namespace (-n, --namespace at a shell): The namespace the object is in: the name of its factory. Left out, a call asks outside a namespace first where the kind has a read there (a run's or a card's name or list, the library, a subscription), then in default.
- allNamespaces: Ask outside a namespace: every namespace for a list, the store-wide name for one object, the store's library for a skill, an agent, an MCP server or a workflow.
- products (--products at a shell): Runs and factories only: what becomes of the files the steps produced, keep or delete. Left out, a run's go with it and a factory's are kept.
- cancelRuns (--cancel-runs at a shell): Factories only: cancel its runs that are not finished first; without it, one refuses the delete.
- deleteBranches (--delete-branches at a shell): Runs only: delete the run's branches merged into its base too.
- forceUnmerged (--force-unmerged at a shell): Runs only, beside deleteBranches: delete the unmerged ones too, with their work.

## label

```text
  nemia label <resource>[/<name>] [<name>] <key=value|key->... [--overwrite] [-n <namespace>]
    edit a run's or a card's labels: key=value sets a key, key- removes it (nemia label --help)
```

Edits the labels of a run or a card, in kubectl's words: the kind's own labels route, found through discovery.

Calls the endpoint of the resource's kind, found through discovery when it is called (`explain` lists the resources).

Its arguments:

- resource (<resource> at a shell): The kind to act on, by its plural as `explain` lists them: runs, cards, factories, skills, subscriptions, and the rest.
- name (<resource> at a shell): The object's name.
- namespace (-n, --namespace at a shell): The namespace the object is in: the name of its factory. Left out, a call asks outside a namespace first where the kind has a read there (a run's or a card's name or list, the library, a subscription), then in default.
- allNamespaces: Ask outside a namespace: every namespace for a list, the store-wide name for one object, the store's library for a skill, an agent, an MCP server or a workflow.
- labels (<labels> at a shell): The edits, in kubectl's words: key=value to set a label, key- to remove one.
- overwrite (--overwrite at a shell): Whether a set may change a value the label already has; left out, it may not.

## copy

```text
  nemia copy <resource>[/<name>] [<name>]
    copy a builtin item into the person's library, by its name (nemia copy --help)
```

Copies a library item of a kind, by its name: the kind's own copy route, found through discovery.

Calls the endpoint of the resource's kind, found through discovery when it is called (`explain` lists the resources).

Its arguments:

- resource (<resource> at a shell): The kind to act on, by its plural as `explain` lists them: runs, cards, factories, skills, subscriptions, and the rest.
- name (<name> at a shell): The object's name.
- namespace (-n, --namespace at a shell): The namespace the object is in: the name of its factory. Left out, a call asks outside a namespace first where the kind has a read there (a run's or a card's name or list, the library, a subscription), then in default.
- allNamespaces: Ask outside a namespace: every namespace for a list, the store-wide name for one object, the store's library for a skill, an agent, an MCP server or a workflow.
- file (--file at a shell): Agents only, and needed there: the agent file to copy, a path on the daemon's machine as `agents_sources` lists it.
- keep (--keep at a shell): Agents only: each skill, schema or view of the copy whose library's version stays, by name.

## propose

```text
  nemia propose -f <file> -n <factory> --title <line> [--body <text>] [--dry-run] [--undo <name>]
    propose the objects a file holds to a factory, for a person to approve (nemia propose --help)
```

Proposes a change of a factory's definitions or wiring, from any caller of the factory, who is read off the request's session token and never off the body. An object carries its spec whole or, for a Workflow, an Agent or a Skill, edits in its place: exact replacements the server makes on the definition's text at the resourceVersion named, an old text absent or found twice refused with nothing filed. The proposal answered holds each object whole. With ?dryRun=All every check runs and nothing is filed: the answer is the Proposal as it would be filed, or the same refusal. Answers the Proposal with a 201.

Calls `POST /api/namespaces/:namespace/proposals`.

Its arguments:

- namespace (-n, --namespace at a shell): The factory's namespace.
- dryRun (--dry-run at a shell): All previews the call: nothing is written, and the answer is the plan.
- objects (-f, --filename, --objects at a shell): The objects the proposal applies, each as apply takes it, or with edits in place of its spec.
- applyAt (--at at a shell): When the proposal applies; absent: at approval.
- title (--title at a shell): The title: one line that says what the proposal changes.
- body (--body at a shell): What it is and why it is proposed, as Markdown, in the proposer's words; absent where the title says it.

## propose_undo

```text
  nemia propose -f <file> -n <factory> --title <line> [--body <text>] [--dry-run] [--undo <name>]
    propose the objects a file holds to a factory, for a person to approve (nemia propose --help)
```

Proposes undoing a factory's applied proposal: a new proposal, from the caller read off the request's session token, that puts back each object as it stood before (status.before) at its version now and removes each object the proposal made. Refused 409 for a proposal that has not applied. Answers the new Proposal with a 201.

Calls `POST /api/namespaces/:namespace/proposals/:name/undo`.

Its arguments:

- namespace (-n, --namespace at a shell): The factory's namespace.
- name (--undo at a shell): The object's name in the namespace.
- title (--title at a shell): The title: one line that says what the proposal changes.
- body (--body at a shell): Why it is undone, as Markdown, in the proposer's words; absent where the title says it.

## proposals_approve

```text
  nemia proposals approve <name> [-n <factory>] [--own | --word-of <user>]
    approve a waiting proposal, where your roles grant it: it applies
    once approved, or once its run has succeeded. Prints its name, its phase
    and whether it widens access; nemia get proposals -n <factory> lists them.
    --own: say that you decided it; --word-of <user>: that you pass on
    that user's word. One or neither: with neither it reads as not said.
    It is your statement, kept beside your name, and no proof
```

Approves a factory's proposal, by the person or by an agent at auto whose roles grant the approval and every change, under a confirmed rule, and applies it at once where it is due. A user who does not hold own-proposals, wider-access or factory-instruction is refused its own proposal, one that widens access or one that changes the factory's instruction, a setting it is written from included (Forbidden, reason Ungranted). The body may be left out, or say in decided whose decision it was, which is the caller's statement and no proof, kept in status.approvedBy.decided and said on the feed. Answers the Proposal as it stands after.

Calls `POST /api/namespaces/:namespace/proposals/:name/approve`.

Its arguments:

- namespace (-n, --namespace at a shell): The factory's namespace.
- name (<name> at a shell): The object's name in the namespace.
- decided (--own, --word-of at a shell): Whose decision an answer was, as the one who answers says: their own, or the word of a user, passed on. It is their statement, not proof: Nemia checks neither that they decided nor that the user said so. Absent where they did not say, and never guessed.

## proposals_decline

```text
  nemia proposals decline <name> [-n <factory>] [--message <words>] [--own | --word-of <user>]
    decline a waiting proposal, where your roles grant it: nothing of it is
    applied, and who declined it is recorded, with why where --message says
    it, which its proposer reads on it and on the feed. Prints its name and
    its phase.
    --own: say that you decided it; --word-of <user>: that you pass on
    that user's word. One or neither: with neither it reads as not said.
    It is your statement, kept beside your name, and no proof
```

Declines a factory's proposal, by the person alone. The body may be left out, or say why in message and whose decision it was in decided, the caller's statement and no proof, each kept in status.declinedBy and said on the feed. Answers the Proposal as it stands after.

Calls `POST /api/namespaces/:namespace/proposals/:name/decline`.

Its arguments:

- namespace (-n, --namespace at a shell): The factory's namespace.
- name (<name> at a shell): The object's name in the namespace.
- message (--message at a shell): Why it is declined, for whoever proposed it: 1000 characters at most, and never blank; absent to say nothing.
- decided (--own, --word-of at a shell): Whose decision an answer was, as the one who answers says: their own, or the word of a user, passed on. It is their statement, not proof: Nemia checks neither that they decided nor that the user said so. Absent where they did not say, and never guessed.

## explain

```text
  nemia explain <resource>[.<field>]...
    what a resource the api serves is, and each of its fields (nemia explain --help)
```

Reads every resource the api serves, read off its own definition: each one's name, singular, kind, scope and verbs, as Kubernetes' /api says them; with ?resource=, that one alone and its fields, each with its type and what it means. Answers APIResourceList.

Calls `GET /api`.

Its arguments:

- resource (<resource> at a shell): One resource to answer alone with its fields, by its plural or singular, and a field of it to answer that field and those under it: skilluses, skilluses.spec. Left out, every resource is listed, without its fields.

## record

```text
  nemia record <runId> [--include <parts>] [--json]
    a run's record and what is kept beside it, as YAML; --include <parts>,
    comma-separated: record (the default), lines (the decide and refresh lines,
    each step's, the card it came from), concluded (what a run started with
    --from <runId> would be handed of it), timeline (where its time went: each
    round, the run in total, each step's tries) and changed (the files and lines
    each branch of its result changed, merged or not); --json: as JSON
```

Reads a run's record as the store keeps it, its brief cut short and its frozen steps named by their digest (record); the lines kept beside the run object, its decide and refresh lines, each step's, the card it came from and its workflow's page address (lines); and what a run started now with this run as context would be handed, whether it has succeeded and its ## From run section (concluded); and where its time went, each round of its loops, the run in total, its wait for a run slot and each step's tries on the clock, worked out when asked (timeline; one whose tasks do not all read is Unjudged); and what it changed, before it is merged and after: for each branch of its result the files changed, the lines added and removed, its groups, its commit and the commit it is measured from, and each picture it changed with the addresses it is read at before and after, read from its repository when asked (changed; one whose steps do not read is Unjudged). The parts named by include, record where none is. Answers RunRecordRead.

Calls `GET /api/runs/:name/record`.

Its arguments:

- name (<runId> at a shell): The run's name, found among the runs the store lists in any namespace.
- include (--include at a shell): The parts the read answers, comma-separated: record, lines, concluded, timeline, changed; record where none is named.

## step

```text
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

Reads a run's step, in the parts named by include (tries where none is): its tries, earliest first and the current one last, or the one try asked, each with its task, where it stands, its attempts, check, its closeout (its output narrowed to the fields asked, its body a page at a time, and its files counted unless include names artifacts) or why that does not read, and a person's answer to it; the files its files folder holds, a page at a time, with how many they are, what they weigh and how many are gone; what the step was told (its own body in the workflow, its brief by layer and its task by part); and the path its task walked through the runtime's lifecycle. Answers StepRead, or the keys of it ?keys= names alone as a PartialAnswer.

Calls `GET /api/runs/:runId/steps/:step`.

Its arguments:

- runId (<runId> at a shell): The run's id, found among the runs the store lists in any namespace.
- step (<step> at a shell): The step's name.
- try (--try at a shell): The try's number, from 1: its tries part holds that one try, and its path part is that try's; every try and the latest try's path where not given.
- include (--include at a shell): The parts the read answers, comma-separated: tries, artifacts (the tries, each closeout with the files it handed on), files (a page of what its files folder holds), told, path; tries where none is named, each closeout saying how many files it left out.
- keys (--keys at a shell): The keys of the answer to give alone, comma-separated, each a dotted path from its root, a list read through to each item: tries.check, tries.checks (a step with several), tries.closeout.artifacts. Each try answers beside them its number and what it asked of a person (asked), and a closeout read in part the fields it left out (outputLeftOut, missing). A key the answer does not hold is refused, naming those it does. It alone says which parts are read, include aside, and a closeout's output is whole unless fields names some. Every key of the parts asked where not given.
- fields (--fields at a shell): The fields of the closeout's output to answer, comma-separated, * for every one, an empty one naming none; not given, the fields whose JSON is short. A name no closeout of the answer knows is refused, naming those they do, and so is any on a read that asks no tries.
- bodyFrom (--body-from at a shell): The character the closeout body starts at; 0 where not given.
- bodyLimit (--body-limit at a shell): How many characters of the closeout body to answer.
- filesFrom (--files-from at a shell): The path the page of the step's files starts at, a file's own or the next the page before answered; the first file where not given.
- filesLimit (--files-limit at a shell): How many of the step's files to answer: 100 where not given, and never more than 500.

- On the port: Sends fields= where the call gives no fields: give it to ask otherwise.

## repo_files

```text
  nemia repo files <factory> <volume> [<path>] [--match <glob>] [--ref <ref> | --run <runId>] [--limit <n>] [--continue <token>]
    the files of a factory's repository: one folder's, the root's by default, or
    with --match <glob> every file it names (src/**/*.ts); at the base branch, or
    at --ref <branch, tag or commit> or --run <runId>, a run's branch
```

Lists the files of a factory's repository at one commit, a page at a time: the entries of one folder, folders among them, or, by match, every file a pattern names. It reads what is committed, never a file changed and not committed: the base branch, fetched first, or the ref or the run asked, and the answer says the commit and when the base branch was last fetched. The factory's writable volumes are read, and its read-only ones that have an origin. Answers RepositoryFiles, each entry with its kind and a file's size.

Calls `GET /api/namespaces/:namespace/volumes/:name/files`.

Its arguments:

- namespace (<factory> at a shell): The namespace the object is in: the name of its factory, default for one that names none.
- name (<volume> at a shell): The object's name, unique in its namespace for its kind.
- path (<path> at a shell): The folder to list, by its path from the repository's root; absent, the root. Not taken with match.
- match (--match at a shell): Lists, across every folder, the files whose path this pattern names, from the repository's root: * and ? stay within one folder, and ** crosses them (src/**/*.ts).
- ref (--ref at a shell): The branch, tag or commit to read, any the machine's copy holds; absent, the base branch, fetched first where it was not in the last minute. Not taken with run.
- run (--run at a shell): A run of this factory on this repository, to read its work at its one branch, by the run's id. Not taken with ref.
- limit (--limit at a shell): The most items a page holds, a whole number from 1.
- continue (--continue at a shell): The token the page before answered, to read the page after it, at the same commit; absent, the first page.

- On the port: Answers 20 at most unless limit is given; to read on, give its answer's metadata.continue as continue.

## repo_lines

```text
  nemia repo lines <factory> <volume> <file> [--ref <ref> | --run <runId>] [--from <n>] [--limit <n>]
    the lines of one file of a factory's repository, at the base branch, --ref or
    --run; --from <n>: from that line; --limit <n>: that many
```

Reads the lines of one text file of a factory's repository at one commit, a page at a time, each under its number. It reads what is committed, never a file changed and not committed: the base branch, fetched first, or the ref or the run asked, and the answer says the commit and when the base branch was last fetched. The factory's writable volumes are read, and its read-only ones that have an origin. Answers RepositoryLines, with the line to read on from. NotFound where the commit has no file at the path; Invalid for a binary file, whose bytes its content address serves, and for one past 64 MiB.

Calls `GET /api/namespaces/:namespace/volumes/:name/files/:file`.

Its arguments:

- namespace (<factory> at a shell): The namespace the object is in: the name of its factory, default for one that names none.
- name (<volume> at a shell): The object's name, unique in its namespace for its kind.
- file (<file> at a shell): The file's path from the repository's root, given as it is (`docs/bar.md`) to a tool or a command, which encode it; a client that writes the request's path itself encodes it whole as one segment, its `/` as `%2F`. One that climbs out (`..`) or is absolute is refused, and a link is never followed.
- from (--from at a shell): The line to read from, counted from 1; absent, the first.
- limit (--limit at a shell): The most items a page holds, a whole number from 1.
- ref (--ref at a shell): The branch, tag or commit to read, any the machine's copy holds; absent, the base branch, fetched first where it was not in the last minute. Not taken with run.
- run (--run at a shell): A run of this factory on this repository, to read its work at its one branch, by the run's id. Not taken with ref.

- On the port: Answers 200 at most unless limit is given; to read on, give its answer's next as from.

## repo_search

```text
  nemia repo search <factory> <volume> <pattern> [--fixed] [--ignore-case] [--match <glob>] [--ref <ref> | --run <runId>] [--limit <n>] [--continue <token>]
    the lines of a factory's repository that match <pattern>, as path:line:text, at
    the base branch, --ref or --run; the pattern is git's extended regular
    expression (no \d, no lookaround), or with --fixed the text itself;
    --ignore-case: any case; --match <glob>: only the files it names
```

Searches the text files of a factory's repository at one commit for the lines that match, a page at a time, binary files and links left out. The regular expressions are git's extended ones: \d and lookarounds do not work. It reads what is committed, never a file changed and not committed: the base branch, fetched first, or the ref or the run asked, and the answer says the commit and when the base branch was last fetched. The factory's writable volumes are read, and its read-only ones that have an origin. Answers RepositoryMatches, each line with its path and number, a long one cut, and how many match in all.

Calls `GET /api/namespaces/:namespace/volumes/:name/search`.

Its arguments:

- namespace (<factory> at a shell): The namespace the object is in: the name of its factory, default for one that names none.
- name (<volume> at a shell): The object's name, unique in its namespace for its kind.
- pattern (<pattern> at a shell): What a line holds to match: an extended regular expression as git's grep -E reads it, where \d, \b and lookarounds do not work as elsewhere ([0-9] for a digit); or the text itself with fixed.
- fixed (--fixed at a shell): true to read pattern as the text itself, no character special.
- ignoreCase (--ignore-case at a shell): true to match upper and lower case alike.
- match (--match at a shell): Searches only the files whose path this pattern names, from the repository's root: * and ? stay within one folder, and ** crosses them (src/**/*.ts).
- ref (--ref at a shell): The branch, tag or commit to read, any the machine's copy holds; absent, the base branch, fetched first where it was not in the last minute. Not taken with run.
- run (--run at a shell): A run of this factory on this repository, to read its work at its one branch, by the run's id. Not taken with ref.
- limit (--limit at a shell): The most items a page holds, a whole number from 1.
- continue (--continue at a shell): The token the page before answered, to read the page after it, at the same commit; absent, the first page.

- On the port: Answers 20 at most unless limit is given; to read on, give its answer's metadata.continue as continue.

## repo_log

```text
  nemia repo log <factory> <volume> [<path>] [--ref <ref> | --run <runId>] [--limit <n>] [--continue <token>]
    the commits of a factory's repository, the latest first, those that touched
    <path> alone where one is given; back from the base branch, --ref or --run
```

Reads the history of a factory's repository back from one commit, the latest first, a page at a time. It reads what is committed, never a file changed and not committed: the base branch, fetched first, or the ref or the run asked, and the answer says the commit and when the base branch was last fetched. The factory's writable volumes are read, and its read-only ones that have an origin. Answers RepositoryCommits, each with its author's name, its date and its message, and no email address.

Calls `GET /api/namespaces/:namespace/volumes/:name/commits`.

Its arguments:

- namespace (<factory> at a shell): The namespace the object is in: the name of its factory, default for one that names none.
- name (<volume> at a shell): The object's name, unique in its namespace for its kind.
- path (<path> at a shell): Answers only the commits that touched this file or folder; absent, every commit.
- ref (--ref at a shell): The branch, tag or commit to read, any the machine's copy holds; absent, the base branch, fetched first where it was not in the last minute. Not taken with run.
- run (--run at a shell): A run of this factory on this repository, to read its work at its one branch, by the run's id. Not taken with ref.
- limit (--limit at a shell): The most items a page holds, a whole number from 1.
- continue (--continue at a shell): The token the page before answered, to read the page after it, at the same commit; absent, the first page.

- On the port: Answers 20 at most unless limit is given; to read on, give its answer's metadata.continue as continue.

## programs_log

```text
  nemia programs log <factory> <program> [--attempt <n> | --before <position> | --from <position>] [--limit <n>]
    what a factory's program printed, its last lines by default; --before or --from
    <position>: the lines before or after a page, as that page says it;
    --attempt <n>: the last lines of an earlier start; --limit <n>: that many
```

Reads what one of a factory's programs printed, its standard output and error as one, a page at a time: the last lines of its latest start where no place is named, those before or after a position a page gave, or the last lines of an earlier start. A read takes at most 256 KiB, so a page of long lines holds fewer than it asked. The latest output is kept, a few MiB of each of the last five starts, and older output is deleted: a read of a place whose lines are gone answers the first ones kept, and gone says so. Answers ProgramLog. Invalid for a position given before the program's declaration or its factory changed, since what it printed until then is not kept.

Calls `GET /api/namespaces/:namespace/programs/:name/log`.

Its arguments:

- namespace (<factory> at a shell): The namespace the object is in: the name of its factory, default for one that names none.
- name (<program> at a shell): The object's name, unique in its namespace for its kind.
- attempt (--attempt at a shell): The start of the program to read the last lines of, a whole number from 1; absent, the latest. Not with from or before.
- from (--from at a shell): The position to read on from, a page's next. Not with attempt or before.
- before (--before at a shell): The position to read the lines before, a page's before. Not with attempt or from.
- limit (--limit at a shell): The most lines to answer, a whole number from 1: 200 where absent, and never more than 2000.

- On the port: Answers 200 at most unless limit is given; to read on, give its answer's next as from; to read back, give its answer's before as before.

## programs_restart

```text
  nemia programs restart <factory> <program>
    start a factory's program again: the one that runs is stopped, and a new one
    starts within seconds of its end, with the values its Secrets hold then. One that
    is down starts too. What it printed before goes: read nemia programs log first.
    One factories share starts again for all of them, so it takes a role over every one
```

Starts one of a factory's programs again: its process is asked to stop, and the daemon starts another within seconds of its end, with the values its Secrets hold then; one that is down is started too. What the earlier starts printed is no longer kept. A program that is to start already, or that waits, is left as it is. Answers the Program, whose status says where it stands. Conflict (reason SecretAwaited) where the program runs and a key of a Secret it names has no value, since it would stop and not start: it goes on running, and the remedy sets the key. Forbidden (reason Ungranted) for a program factories share, where the caller has no role over every factory: one process serves them all.

Calls `POST /api/namespaces/:namespace/programs/:name/restart`.

Its arguments:

- namespace (<factory> at a shell): The namespace the object is in: the name of its factory, default for one that names none.
- name (<program> at a shell): The object's name, unique in its namespace for its kind.

## daemon_log

```text
  nemia daemon log [--before <position> | --from <position>] [--limit <n>]
    the daemon's log, its last lines by default, wherever it is kept; --before or
    --from <position>: the lines before or after a page, as that page says it;
    --limit <n>: that many
```

Reads what the daemon printed, wherever its log is kept, a page at a time: its last lines where no position is named, else those before or after a position a page gave. The log is of every factory of the machine, so only the built-in admin role reads it, or a ClusterRole that names daemon/log. A read takes at most 256 KiB, so a page of long lines holds fewer than it asked. Answers DaemonLog. NotFound where the daemon's output goes to no log that can be found, as to a terminal or a pipe, Conflict where this api is not the store's daemon, and Invalid for a position given before the log moved.

Calls `GET /api/daemon/log`.

Its arguments:

- from (--from at a shell): The position to read on from, a page's next. Not with before.
- before (--before at a shell): The position to read the lines before, a page's before. Not with from.
- limit (--limit at a shell): The most lines to answer, a whole number from 1: 200 where absent, and never more than 2000.

- On the port: Answers 200 at most unless limit is given; to read on, give its answer's next as from; to read back, give its answer's before as before.

## server

```text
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

Reads the server: the release the api runs and the newest known, the releases kept and the upgrade under way, your store's folders and the line that turns Nemia on, where the store stands on the way to its first run that succeeded, what the store takes on the disk, part by part, with what becomes of each, and where the last scan of what is beside the store stands, with what the last whole one found. `include` names the parts, from version, upgrades, store, milestones, storage and scan; all six where none. Answers ServerRead.

Calls `GET /api/server`.

Its arguments:

- include (--include at a shell): The parts the read answers, comma-separated; the read's own where none is named.

## server_scan

```text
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

Starts a scan, in the background, of what Nemia’s work fills outside the store: each factory’s volumes there, the runtime’s own store where it is apart, and the command line’s cache. It reads names and sizes, opens no file and writes nothing there; it never walks your home folder whole, nor a harness’s own folder unless a factory mounts it. One runs at a time: where one does, starts none. Answers StorageScan, the scan as it then stands; GET /api/server?include=scan follows it.

Calls `POST /api/server/scan`.

## server_scan_stop

```text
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

Stops the scan that runs, and leaves what the last whole one found as it is. Answers StorageScan, the scan stopped. NotFound where none runs.

Calls `DELETE /api/server/scan`.

## factory_commands

```text
  nemia factory commands <factory> [--json]
    the commands a factory's steps run, its checks among them, as YAML;
    --json: as JSON
```

Reads the command lines a person types for a factory, built off the command table: each of its verbs with the factory's name filled in, and the line that takes back each schedule and volume. Answers FactoryCommands.

Calls `GET /api/factories/:name/commands`.

Its arguments:

- name (<factory> at a shell): The factory's name.

## factory_permissions

```text
  nemia factory permissions <factory> [--json]
    the permission rules of a factory's settings files, each with where it comes from
    and which sessions read it, and what each step of its workflows can reach, as YAML;
    --json: as JSON
```

Reads a factory's permissions whole: the permission rules of the settings files of its home and each volume with which sessions read each, and for each step of each workflow it runs, its agent, fence, skills and MCP servers. Answers FactoryPermissions.

Calls `GET /api/factories/:name/permissions`.

Its arguments:

- name (<factory> at a shell): The factory's name.

## factory_search

```text
  nemia factory search <factory> <pattern> [--fixed] [--ignore-case] [--kind <kind>] [--limit <n>] [--continue <token>]
    the lines of a factory's own workflows, agents and skills that match <pattern>,
    each by its object, its step or file and its line, as an edit of nemia propose
    names them; the pattern is JavaScript's regular expression, or with --fixed the
    text itself; --ignore-case: any case; --kind Workflow|Agent|Skill: that kind alone
```

Searches a factory's own workflows, agents and skills, those a proposal can change, for the lines that match, a page at a time: a builtin's, the library's and a repository's are not searched. The regular expressions are JavaScript's, where a repository's search reads git's. Answers DefinitionMatches, each line by its definition's kind, name and version and the step or file that holds it, as an edit of a proposal names them.

Calls `GET /api/factories/:name/search`.

Its arguments:

- name (<factory> at a shell): The factory's name.
- pattern (<pattern> at a shell): What a line holds to match: a regular expression as JavaScript's RegExp reads it, \d, \b and lookarounds among them; or the text itself with fixed.
- fixed (--fixed at a shell): true to read pattern as the text itself, no character special.
- ignoreCase (--ignore-case at a shell): true to match upper and lower case alike.
- kind (--kind at a shell): Searches the definitions of this kind alone; absent, all three.
- limit (--limit at a shell): The most items a page holds, a whole number from 1.
- continue (--continue at a shell): The token the page before answered, to read the page after it; absent, the first page.

- On the port: Answers 20 at most unless limit is given; to read on, give its answer's metadata.continue as continue.

## factory_server_sign-in

```text
  nemia factory server sign-in <factory> <server> [--json]
    where the sign-in of a factory's MCP server stands, as YAML;
    --json: as JSON
```

Reads where signing a factory's MCP server in stands, with the code or address a waiting sign-in answered. Answers SignInState.

Calls `GET /api/namespaces/:namespace/mcpservers/:name/sign-in`.

Its arguments:

- namespace (<factory> at a shell): The namespace the object is in: the name of its factory, default for one that names none.
- name (<server> at a shell): The object's name, unique in its namespace for its kind.

## factory_export

```text
  nemia factory move <name> --to <context> [--from <context>] [--volume <name>=<url|path> ...] [--cards follow|stay]
    move a factory to the store another context names: its file, its tree's
    edits and its unstarted cards; its volumes given there, left
    untrusted; the source kept until nemia delete factories/<name>. Over MCP it is
    two tools: factory_export on the server it leaves, whose link gives the file,
    then upload_link and factory_import on the server it goes to
```

Makes a link that reads this factory's export with no token, as whoever asks for it here: used once, within ten minutes. The export is made first, so a factory no move takes is refused here and no link is made. Answers FactoryExportLink, once: its url, when it lapses, the command line that saves the export as a file, and what stays on this store. To move the factory, save the export, send that file to the namespace default of the other store (upload_link there), then import it there by the File's id. Nothing of this store is changed: remove the factory here once it runs there, and delete the saved file, which holds its whole folder.

Calls `POST /api/factories/:name/export/link`.

Its arguments:

- name (<name> at a shell): The factory's name.
- cards (--cards at a shell): Whether the factory's cards follow it to another store (follow, the default) or stay on the source (stay).
- base: The http or https address you reach this api at, https://nemia.example.org, which the link is made under. Left out, the address this request came by; give it where a proxy in front hides its public name and the link answered is one you cannot reach.

## factory_import

```text
  nemia factory move <name> --to <context> [--from <context>] [--volume <name>=<url|path> ...] [--cards follow|stay]
    move a factory to the store another context names: its file, its tree's
    edits and its unstarted cards; its volumes given there, left
    untrusted; the source kept until nemia delete factories/<name>. Over MCP it is
    two tools: factory_export on the server it leaves, whose link gives the file,
    then upload_link and factory_import on the server it goes to
```

Files a factory exported from another store under the name in the path, from the export sent to the namespace default first as a File, its repositories and volumes given as this machine's folders or git URLs. All of it is checked before anything is written; where it is refused or fails, no factory, folder or card is left here, the other store is as it was, and the File can be named again. A repository already cloned stays, and the next call uses it. Answers FactoryImported, with the places a harness does not trust yet.

Calls `POST /api/factories/:name/import`.

Its arguments:

- name (<name> at a shell): The factory's name.
- file: The id, file_…, of the File that holds the export as the source answered it, sent first to this store's namespace default: the factory's own namespace is not there yet.
- volumes (--volume at a shell): The value for each volume by its name, or by its path on the source where it has no name: a git URL to clone or a folder of this machine by its whole path, writable or read-only as the volume says.
- from (--from at a shell): The store the factory came from, as the moved cards' line names it.

## workflows_keys

```text
  nemia workflows keys [--json]
    every key a workflow's step takes, its kind and what it means, as
    YAML; --json: as JSON
```

The builder's form: every key a step takes, with its kind and what it means.

Calls `GET /api/workflow-keys`.

## views_catalog

```text
  nemia views catalog [--json]
    the parts a closeout's or a gate's view is drawn with, their props and
    whether a view may write them (a field is placed as field:<name>),
    and the shapes of x-shape, as YAML; --json: as JSON
```

Lists the parts a view is written with, each with its purpose, whether a view may write it or Nemia alone draws it, and its props as JSON Schema, and the shapes an output schema may name by x-shape, each with its schema and the part that draws it. It takes nothing and answers every caller the same. Answers ViewCatalog.

Calls `GET /api/view-catalog`.

## views_preview

```text
  nemia views preview --schema <file> [--view <file>] [--gate] [--output <file>] [--json]
    a view filled before any run, as a closeout would serve it, or a step's
    gate (--gate): the view of --view, or Nemia's default, over the output
    of --output, or one made from the schema. Each refusal says its place
    and its fix, exit 1. One file may be -, stdin. Nothing is written
```

Fills a view before any run exists, from an output schema, a view or none for Nemia's default, and a sample output or none for one made from the schema: answers what is refused, each with its place and its fix, or the view as a closeout or a gate would serve it. Nothing is written or kept. A refusal is a normal answer, a 200. It takes a schema and a view of at most 32,768 characters each and an output of at most 65,536, each nested at most 200 levels, and stops checking the output after 3 seconds or 128 MB; two are checked at once. It has no run, so files are empty, nothing is spent or measured, changes are not judged and a wait says only what it names; of a gate, it assumes a step after it that applies its changes, and that each step a budget names comes after it. Answers ViewPreview.

Calls `POST /api/view-previews`.

Its arguments:

- schema (--schema at a shell): The output schema, a JSON Schema object as a step's output file holds it, its x-shape fields unexpanded. At most 32,768 characters as JSON.
- view (--view at a shell): The view, a json-render spec: its root and its elements by key. At most 32,768 characters as JSON. Absent for Nemia's default view.
- use (--gate at a shell): What the view is drawn for: a closeout read whole, or the step's gate, where a person decides.
- output (--output at a shell): A sample output: a value for each field of the schema, by its name. At most 65,536 characters as JSON. Absent for one made from the schema.

## inbox_files

```text
  nemia inbox files <name> [--get <file> [--out <path>]]
    list the files a card carries; --get writes one of them out,
    to --out or to a file of its own name where the command is typed.
    Over MCP, get of the card lists each file and its id in status.files, and
    inbox_files answers a link to the one whose id it is given, never its bytes
```

Streams a kept file's bytes: a PNG, JPEG, GIF or WebP picture as its own type, inline, and any other as application/octet-stream, an attachment, never sniffed and never run. A picture is answered small where as asks a preview of it.

Calls `GET /api/namespaces/:namespace/files/:id/content`.

Its arguments:

- namespace: The namespace, a factory (default for none), whose starts may name the file.
- id (--get at a shell): The file's id, file_….
- as: What to answer of a picture: preview, the whole picture as a WebP of at most 48 KiB, in an SVG of the original width and height; the file itself where not given, and where no such picture is made of it (a file of another type, a picture that does not read, moves or is within 48 KiB already).

## auth_can-i

```text
  nemia auth can-i <verb> <resource>[/<sub-resource>] [<name>] [-n <factory> | -A] [--json]
    whether you may do a call, why, and where you may not, the roles that
    would allow it. Said in the words of a role rule, as create runs/approve
    or get cards; -n names the factory (default without it), -A asks for
    every factory. A gate that names a role needs two: create runs/approve
    and create gates/answer <role>. A dry run is answered as its write.
    Exits 0 for yes and 1 for no. The call itself can still refuse for its
    own reasons
```

Answers whether the caller may do each call it names, and where it may not, the roles that would allow it, and who the caller is. It keeps nothing. It covers the roles, the access modes, the calls the person keeps and a session writing outside its factory; the call itself stays the authority, since it can still refuse for its own reasons. The query and body of a call are not asked about, so a dry run is answered as the write it stands for. An answer at a gate that names a role needs two calls allowed: create runs/approve on the run, and create gates/answer with the name of that role. Answers SelfSubjectAccessReview.

Calls `POST /api/selfsubjectaccessreviews`.

Its arguments:

- spec (<verb> at a shell): What is asked: the calls the caller would make.
