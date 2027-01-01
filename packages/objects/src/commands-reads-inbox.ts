/**
 * The manual of `nemia get cards`, which `nemia inbox add --help` prints: every form of the inbox, what a card holds, and what each form
 * refuses. `nemia inbox add`'s words (`INBOX_ADD_WORDS`, `commands-inbox.ts`) carry it, for the inbox has no bare read: the cards are
 * listed by `nemia get cards`. Pure.
 */

/** `nemia inbox add --help`: every form of the inbox, what a card is, and what is refused by name. */
export const INBOX_MANUAL = `nemia get cards [--all] [--search <words>] [--phase <phase>] [--sort newest|oldest|name] [--limit <n>] [--continue <token>]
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
already queued, of one a run was started from, and of one that names no factory, or default; a from: naming a run the store does not have, or one twice.`;
