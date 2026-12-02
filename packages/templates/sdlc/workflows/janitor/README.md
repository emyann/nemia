# janitor

Read how the factory's work went and say what to correct. Argus, the janitor, reads `nemia stats` since the janitor's last run, against
the same length of time before it, writes a short report, and proposes one correction per card: an allow or a deny by name, a line in an
agent's body or a skill, or a refusal kept on purpose, each with the numbers behind it. Argus also reads each card in play against the repository and says, per card, done (the commit on
the base that landed it), replaced (the decision or card that did), stale (each fact that moved, what it said and what it says now) or
standing. Argus proposes and changes no card himself: a person reads his report at his gate, and once they approve it the run acts.

```
argus (gate) → file-cards, clean-inbox
```

**Skill cards.** Argus also suggests two more kinds of card, and never acts on either. A `new-skill` card suggests a skill to write: its name, where it goes
(the factory's home or the repository), when to load it, what it covers and the steps it is for, on a sign that came back in `skillSignRuns` runs
or more (3 by default) of the skill window (`skillWindowDays`, 30 by default, ending on the period's last day): a call or a command a step was refused,
the rule a review finding cites, or a topic sessions signed off as worked out (`workedOut`). Where a step's skill listing would pass its harness's
budget with it, the card names a skill of that step to retire. A `retire-skill` card suggests taking off offer a skill that some step was offered and
no step loaded in the window, saying whether the factory wrote it; a skill the factory did not write is only taken off offer, never edited. The
check reads `nemia stats --json --factory <the card's factory> --from --to` over the window and refuses, filing nothing, a card its numbers do
not support (`skill-cards.ts`, `skillCardVerdict`). A skill of a factory's home is filed as a card all the same, and applied by hand.

**Keeping a skill.** Nothing remembers a card a person removed, so a skill to keep is named in the factory parameter `keptSkills` (bare names apart by
spaces): the check refuses a `retire-skill` card for any of them, and each retire card says so. Add one with
`nemia factory upgrade <factory> --to <version> --set "keptSkills=<the names>"`.

Argus is gated: the run waits for one approval, after his checks pass, and the person reads `groom.md` there. Sent back, nothing is filed, removed or amended. Once approved, the two nodes after him run side by side, each acting as Argus with no session.

Argus's first check, `cards`, holds the closeout to what the filing needs and files nothing (`cards.ts check`), so a closeout that
cannot be filed goes back to Argus. Then the command node `file-cards`, after Argus,
files the cards (`cards.ts file`, read from the run's frozen workflow files, `$WF_WORKFLOW_FILES`, never from the tree; where that is
not set, it says so on stderr and fails): each through `nemia inbox add`, with its factory and workflow (its
repository is the one the factory wires to the workflow), so it is ready to start, and with its labels, so the run it starts can open
its pull request: both lines hand it the factory's `pullRequestLabels` rules (`--labels`), and a card of the run's own factory is
filed with the labels Argus gave it, one `--label` each, which at least one rule reads. Where the factory names no rules, or a card is
for another factory, whose rules are not these, the card is filed with no labels, and its line says why. It refuses the whole
closeout, filing nothing, when a card names no factory or workflow, when two cards share a title, when a label of a card it labels is
not `<key>=<value>`, gives a key twice or no rule reads its labels, or when the period compared with is not as long as the period read
and does not end the day before it, or when a skill card is not supported by the stats of its window, or the closeout's `skillWindow` is not as long as asked. A card whose title the inbox already has is not filed again, so the node run again files only what is missing. Nothing is
started: the inbox is where a person decides.

Argus's second check, `groom`, grooms the inbox (`groom.ts`, from the same frozen files): the cards of the run's own factory alone, the namespace
`nemia get runs/<run> -o json` serves the run in, read through `nemia get cards -n <that factory> -o json`, up to 64 MiB of it, which a listing reaches only when the cards done or
replaced are long left in the inbox, and the refusal past it says to remove them; another factory's cards
are its own janitor's. It checks the verdicts whole before it writes anything, refusing, exit 1, a verdict word not of the four, two verdicts on one card, a done
card whose commit is not on the base (the run's `WF_BASE_REF`, whether the factory lands on GitHub or in the checkout), a replaced card
that names nothing replacing it, a stale card whose facts are none or whose `was` it does not find exactly once in the card, and a card of
the factory in play filed before the period's last day with no verdict, and it refuses where the run is not named (`WF_RUN`). A verdict on a card no longer in play is skipped. It changes no card: it
writes, in the step's artifacts, `groom.md`, every verdict with its reasons, and for each stale card `groom/<card>.json`, the card as
the api serves it with each fact amended, and `groom/plan.json`, the act on each done, replaced or stale card with the version it was read at.

The command node `clean-inbox` (`clean.ts`, told the groom check's files folder as `WF_PARENT_ARTIFACTS`) acts on that plan once the gate is approved:
`nemia delete cards/<card>` for a done or replaced card, `nemia apply -f <the file>` for a stale one. A card gone, started since, already amended or written since the
groom check read it is skipped and named in its report, `clean.md`; the run does not fail for it. Run again on the same plan, it changes nothing more.

A regular run reads closely only the cards filed or edited in its period, or whose paths, verbs or names the period's commits on the
base touch; the rest stand. The first groom after upgrading, or after a long gap, reads every card:
`nemia start "Groom every card" --workflows janitor --factory <factory>`, bounded by the run's budget.

Schedule it in the factory, and the daemon starts it every Monday morning:
`nemia apply -f schedule.yaml -n <factory>`, a Schedule named `janitor` whose `spec` is `cron: "0 9 * * 1"`, `brief: Read the stats` and `tz: <zone>`. Then `nemia get schedules -n <factory>` and
`nemia get runs` say its next run and its last, and `nemia delete schedules/janitor -n <factory>` takes it back. A hand start still works, when
the stats are worth reading sooner: `nemia start "Read the stats" --workflows janitor --factory <factory>`, with a period in the message
when the default is not the one wanted.
