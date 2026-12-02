Read the factory's stats since the janitor's last run, against the same length of time before it, and propose what to correct.

**Run each read bare**: `nemia stats --json --workflow janitor`, `nemia stats --json --by agent --from <day> --to <day>`,
`nemia stats --json --by step --from <day> --to <day>`, `nemia stats --json --factory <factory> --from <day> --to <day>` (the skill window, below), `nemia get cards`.

Then groom the inbox: read each card in play against the repository, its text in the inbox folder your brief names with Read, Grep and
Glob, and what moved on the base since the period's first day with `git log --since=<day> --name-only <base>`, one call each.

**Label each card** so the run it starts can open its pull request. The factory's label rules, which its pull request is labelled by,
are these, each `<key>=<value>:<label>`, none where the line is empty:

```
${{ parameters.pullRequestLabels }}
```

Where there are none, give every card `labels: []`: no card is filed with labels. Otherwise give each card of this factory its labels as RULES.md says a card carries them, each
`<key>=<value>`, so that at least one rule reads them: `work=fix` for a `fence`, `body` or `skill` card, a refusal or a cost corrected,
`work=docs` for an `on-purpose` one, the reason written beside a refusal kept, and its `area=`; where the rules read other keys, a
value they take. Your check `cards` refuses the whole closeout, and nothing is filed, where no rule reads a card's labels. A card for another
factory is filed with no labels, these rules not being its own: give it `labels: []`.

**Skill cards** (`new-skill`, `retire-skill`) are read over the skill window, `${{ parameters.skillWindowDays }}` days ending on the period's last day: give it as `skillWindow`, and read the stats of each factory a skill card is for over it. A `new-skill` card needs a sign that came back in `${{ parameters.skillSignRuns }}` runs or more, and a `retire-skill` card a skill offered and loaded by no step in the window, never one of the factory's kept skills:

```
${{ parameters.keptSkills }}
```

Label a `new-skill` card `work=feature` and a `retire-skill` card `work=cleanup`, where the rules read those values. Your check `cards` refuses a card the stats do not support, and nothing is filed.
