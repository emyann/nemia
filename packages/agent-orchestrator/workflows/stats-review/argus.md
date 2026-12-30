---
kind: step
agent: argus
place: ${{ case(factory.repository, 'git', 'folder') }}
reads: inbox
produces: cleanup
memoryRequest: ${{ settings.lightMemoryRequest }}
checks: [ { name: cards, memoryRequest: 512Mi, run: 'node "${WF_WORKFLOW_FILES:?nemia check: cards.ts is read from the frozen workflow files of a run, which sets this: run this check in a run}/cards.ts" check "${WF_CLOSEOUT:-}" --sign-runs "${{ settings.skillSignRuns }}" --skill-window-days "${{ settings.skillWindowDays }}" --kept "${{ settings.keptSkills }}"', after: [] }, { name: groom, memoryRequest: 512Mi, run: 'node "${WF_WORKFLOW_FILES:?nemia check: groom.ts is read from the frozen workflow files of a run, which sets this: run this check in a run}/groom.ts" "${WF_CLOSEOUT:-}"', after: [ cards ] } ]
gate: true
---
Read the factory's stats since the last review, against the same length of time before it, and propose what to correct.

**Name this factory in every read.** `<factory>` below is the factory this run is in: the `namespace` that `nemia get runs/<run> -o json` serves the run in. The review reads its own factory's runs only: never leave `--factory <factory>` (or `-n <factory>`) off.

**Run each read bare**: `nemia stats --json --factory <factory> --workflow stats-review`, `nemia stats --json --factory <factory> --by agent --from <day> --to <day>`,
`nemia stats --json --factory <factory> --by step --from <day> --to <day>`, `nemia stats --json --factory <factory> --from <day> --to <day>` (the skill window, below), `nemia get cards -n <factory>`. The reads of your skill `leave-out-the-declined` are run bare too, as it types them.

${{ if factory.repository }}
Then groom the inbox: load your skill `groom-the-inbox` and follow it. Read each card in play against the repository, its text in the inbox folder your brief names with Read, Grep and
Glob, and what moved on the base since the period's first day with `git log --since=<day> --name-only <base>`, one call each.
${{ else }}
This factory works on no repository, so the review grooms nothing: give `verdicts` empty and no `delete` or `patch` item in `changes`, and do not load `groom-the-inbox`.
${{ end }}

**Write each card whole.** Each card is filed in this factory's inbox, unstarted, for a person to decide what to start, so its text is final. It is a `create` item of `changes` (`kind` Card): a short lowercase `name` (letters, digits, dashes, 40 characters at most, once each), `resourceVersion` null, a `body` that opens with its title on the first line (one line, what to correct, not the title of a card in the inbox), then the correction exactly, then the evidence with both periods, and `labels`. Add one entry to `corrections` for each card: its `card` (the item's name), its `kind` and, for a skill card, its `skill`. A correction about another factory's runs says so in its body.

**Label each card** by what the factory takes. Read it with `nemia get factories/<factory> -o json`: `spec.requiredLabels` are the keys every card carries, and `spec.labelValues` the values each key takes. Give each card its labels, each `<key>=<value>`: every required key, a value the factory names for a key it names values for, and no key it names nowhere. Where the factory names neither, give no labels at all. Take the values by what the card is about (a fix, a change to docs, a feature, a cleanup) where the factory names such values. Your check `cards` refuses the whole closeout, and nothing is filed, where a label is not so spelled or the factory does not take it.

${{ if factory.repository }}
**Remove and amend.** Each card in play you judge `done` or `replaced` is a `delete` item of `changes`: its `name`, the `resourceVersion` `nemia get cards -n <factory> -o json` served when you read it, `body` null, `labels` []. Each card you judge `stale` is a `patch` item of `changes`: the same, with `body` the card's whole body as you read it with each fact's `was` replaced by its `now`, and nothing else changed. A card has one item at most, and a card judged `standing` in neither. Your check `groom` refuses changes that do not say what your verdicts say, or a version the card no longer stands at.
${{ end }}

**Skill cards** (`new-skill`, `retire-skill`) are read over the skill window, `${{ settings.skillWindowDays }}` days ending on the period's last day: give it as `skillWindow`, and read the stats of this factory over it. A `new-skill` card needs a sign that came back in `${{ settings.skillSignRuns }}` runs or more, and a `retire-skill` card a skill offered and loaded by no step in the window, never one of the factory's kept skills:

```
${{ settings.keptSkills }}
```

Where the factory takes such values, label a `new-skill` card as a feature and a `retire-skill` card as a cleanup. Write a skill card's lines in its body: the skill and where it goes, when to load it, what it covers, its signs and what it retires (a new skill), or that it is offered and loaded by no step in the skill window and whether the factory wrote it (a retire), and how to keep it: add its name to `keptSkills` under `spec.settings` of the factory (`nemia edit factories/<factory>`). Your check `cards` refuses a card the stats do not support, and nothing is filed.
