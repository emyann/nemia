---
kind: step
place: git
reads: inbox
memoryRequest: ${{ parameters.lightMemoryRequest }}
checks: [ { name: cards, run: 'node "${WF_WORKFLOW_FILES:?nemia check: cards.ts is read from the frozen workflow files of a run, which sets this: run this check in a run}/cards.ts" check "${WF_CLOSEOUT:-}" --labels "${{ parameters.pullRequestLabels }}" --sign-runs "${{ parameters.skillSignRuns }}" --skill-window-days "${{ parameters.skillWindowDays }}" --kept "${{ parameters.keptSkills }}"', after: [] }, { name: groom, run: 'node "${WF_WORKFLOW_FILES:?nemia check: groom.ts is read from the frozen workflow files of a run, which sets this: run this check in a run}/groom.ts" "${WF_CLOSEOUT:-}"', after: [ cards ] } ]
gate: true
---
Read the factory's stats since the janitor's last run, against the same length of time before it, and propose what to correct.

**Run each read bare**: `nemia stats --json --workflow janitor`, `nemia stats --json --by agent --from <day> --to <day>`,
`nemia stats --json --by step --from <day> --to <day>`, `nemia stats --json --factory <factory> --from <day> --to <day>` (the skill window, below), `nemia get cards`.

Then groom the inbox: read each card in play against the repository, its text in the inbox folder your brief names with Read, Grep and
Glob, and what moved on the base since the period's first day with `git log --since=<day> --name-only <base>`, one call each.

**Write each card whole.** Each card is filed in this factory's inbox, routed by the front door once a person moves it into the sprint, so its text is final. It is an item of `cards`: a short lowercase `name` (letters, digits, dashes, 40 characters at most, once each), `resourceVersion` null, a `body` that opens with its title on the first line (one line, what to correct, not the title of a card in the inbox), then the correction exactly, then the evidence with both periods, and `labels`. Add one entry to `corrections` for each card: its `card` (the item's name), its `kind` and, for a skill card, its `skill`. A correction about another factory's runs says so in its body.

**Label each card** so the run it starts can open its pull request. The factory's label rules, which its pull request is labelled by,
are these, each `<key>=<value>:<label>`, none where the line is empty:

```
${{ parameters.pullRequestLabels }}
```

Give each card its labels as RULES.md says a card carries them, each `<key>=<value>`, so that at least one rule reads them where there are rules: `work=fix` for a `fence`, `body` or `skill` card, a refusal or a cost corrected, `work=docs` for an `on-purpose` one, the reason written beside a refusal kept, and its `area=`; where the rules read other keys, a value they take. Where there are none, labels are still each `<key>=<value>`. Your check `cards` refuses the whole closeout, and nothing is filed, where a label is not so spelled, or no rule reads a card's labels.

**Remove and amend.** Each card in play you judge `done` or `replaced` goes in `remove`: its `name`, the `resourceVersion` `nemia get cards -o json` served when you read it, `body` null, `labels` []. Each card you judge `stale` goes in `amend`: the same, with `body` the card's whole body as you read it with each fact's `was` replaced by its `now`, and nothing else changed. A card goes in one list at most, and a card judged `standing` in neither. Your check `groom` refuses a list that does not say what your verdicts say, or a version the card no longer stands at.

**Skill cards** (`new-skill`, `retire-skill`) are read over the skill window, `${{ parameters.skillWindowDays }}` days ending on the period's last day: give it as `skillWindow`, and read the stats of this factory over it. A `new-skill` card needs a sign that came back in `${{ parameters.skillSignRuns }}` runs or more, and a `retire-skill` card a skill offered and loaded by no step in the window, never one of the factory's kept skills:

```
${{ parameters.keptSkills }}
```

Label a `new-skill` card `work=feature` and a `retire-skill` card `work=cleanup`, where the rules read those values. Write a skill card's lines in its body: the skill and where it goes, when to load it, what it covers, its signs and what it retires (a new skill), or that it is offered and loaded by no step in the skill window and whether the factory wrote it (a retire), and how to keep it: add it to the factory parameter keptSkills. Your check `cards` refuses a card the stats do not support, and nothing is filed.
