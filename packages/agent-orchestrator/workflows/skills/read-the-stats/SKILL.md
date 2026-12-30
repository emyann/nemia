---
name: read-the-stats
description: "Read a factory's stats since the stats review's last run, against the same length of time before it, write a short report, and propose one correction per card — an allow or deny by name, a line in an agent's body or a skill, or a refusal kept on purpose — each with the numbers behind it, never one already in the inbox, nor one a person declined before on the same evidence; and suggest a new skill on a sign seen in enough runs, or taking off offer a skill no step loaded in the skill window. For the stats review's step, which proposes and never acts."
---

# Read the stats

1. **Run each read bare**, one command per call, run as your step says the command is reached:
   `nemia stats --json --factory <factory> --workflow <the workflow your step is in>`, `nemia stats --json --factory <factory> --by agent --from <day> --to <day>`,
   `nemia stats --json --factory <factory> --by step --from <day> --to <day>`, `nemia get cards -n <factory>`. `<factory>` is the factory your run is in (your step says how to read it); never read another's. Never wrap one in `timeout` or `( … )`, pipe it to `tail` or
   `grep`, or redirect it; never `git -C`, `VAR=`, `for` or a `cd` but the one into your workspace your brief names: your fence refuses them. Read a file with Read and search with Grep
   or Glob.
2. **Choose the period.** A period the brief gives wins. Else it runs from the last day the first of those reads counts a run on
   (`all.days`, the latest with `runs` above 0) to today; with none, the last 14 days to today. It is compared with as many days,
   ending the day before it starts (`against`). Days are UTC, `YYYY-MM-DD`.
3. **Read both periods**, by agent and by step (`--by agent`, `--by step`), and the step rows (`all.steps`): tries, time, cost, checks,
   gate waits, and refused calls (`deniedCalls`, `deniedTries`, `denials`). Quote the numbers as `nemia stats` gives them; a number it
   gives as null was not measured, and is said so, never as 0. Never re-derive one from a workflow's step names. Read each step's skills
   table (`skills`): `loads`, `tries` that loaded the skill, and `when touched`, `<loaded> of <touched>` (`loadedWhenTouched` of
   `touched`), the tries that touched the paths the skill applies to and how many of them loaded it. A skill touched in many tries
   and loaded in few is a description to sharpen: propose its new description, with the numbers beside it, on the skill of ours
   that carries the trigger (`skill`) — never on a vendored one.
4. **Group the refused calls by agent and by kind**: pipes to `tail` or `grep`, `timeout` and `( )` wrappers, shell variables
   (`VAR=`), `git -C` and `cd`, a read sent to Bash instead of Read or Grep, a write a read-only role tried. For each group, propose one
   correction: an allow by name (`fence`), a line in the agent's body (`body`) or in its skill (`skill`) that sends the call to a tool its
   fence allows, or "refused on purpose" (`on-purpose`) when the fence is right and the agent should stop asking. A role that writes
   nothing is never proposed a write. A skill's rule broken on many tries (a step row's `rules`) is a candidate card too — a fence, or a
   line in the skill — with its `kept` and `broken` as the evidence.
5. **Read the rest for what moved**: a step whose tries, cost or refused checks rose against the period before, a loop that took more
   rounds, a gate that waited longer, a count a workflow declares over its closeouts that rose (`all.tallies`: each step's `sum` over
   its measured `tries`, null where none was measured). Propose a correction only where the numbers point at one; a number that moved with nothing to
   correct goes in the report, not on a card.
6. **Read the skill window.** Take `skillWindowDays` days ending on the period's last day (`--from <to minus that many days, plus one> --to <to>`) and give it as `skillWindow`. Read it for this factory: `nemia stats --json --factory <factory> --from <day> --to <day>`. In each step's row, `skills` lists every skill the step was offered with `offered` (the tries offered it), `count` (its loads), `listed` and `perTurn` (tokens), and `listing` says how full its skill listing is against its harness's `budget` (null where none is measured).
   - **Retire.** For each skill offered (`offered` above 0) and loaded by no step (`count` 0 in every step's row) in the window, suggest a `retire-skill` card: say whether the factory wrote it (`ours`) or took it as it was (`vendored`, which is never edited, only taken off offer, in the step's `skills:` line, or its row of the factory's skill list set to *Only where named*, `nemia skills use <name> --gets named --factory <factory>`), and its cost each turn. Never one the factory keeps (`keptSkills`, in your step's note).
   - **New.** Suggest a `new-skill` card only on a sign that came back in `skillSignRuns` runs or more: a call or a command refused a step (`denials`, with its `runs` and its `commands`), the rule a review finding cites (`all.tallies`, `findings.rule=<rule>`, its `runs`), or a topic sessions worked out (`workedOut.topic=<topic>`, its `runs`). Cite each sign by its exact key as the stats name it, with its step. Say where the skill goes (`home` for the factory's own, `repository` for the repository's), when to load it as its description would say, what it covers and the steps it is for. Where a step's `listing` would pass its `budget` with it, pair it with a skill of that step to retire. Copy no command into a card beyond what the stats serve.
   - Your check refuses a card these numbers do not support.
7. **Read the inbox** (`nemia get cards -n <factory>`, and its cards in the inbox folder your brief names, mounted read-only: read them with Read, Grep
   and Glob): propose nothing a card there already says, under its title or another. Your check refuses a card whose title one there already has.
   Then load your skill `leave-out-the-declined` and follow it for every correction you would propose, a skill card too. Here the evidence
   has changed where the thing now happens at least twice as often per try as in the numbers of the declined card, or in a step or an agent
   it was not in then; give both numbers. A number that is no count, such as a cost or a wait, has changed where it at least doubled. A
   skill still loaded by no step is no change.
8. **Write each card whole**, as a `create` item of `changes` with a `corrections` entry: a short name; a body whose first line is its title,
   one line, what to correct, then the correction exactly — the rule, or the line and the file it goes in — the evidence, the numbers of
   both periods, and the agent; and its labels, each `<key>=<value>`, as your step's note says the factory takes them. The card is filed in
   this factory, and a person decides what to start: it names no factory and no workflow. A correction
   about another factory's runs says so in its text.
9. **Sign off** with the period, the period it is compared with, the skill window, the report in markdown — what moved, with its numbers, and the
   corrections, and the line of the corrections left out as declined before — and the cards. No card is filed by you: once a person approves your report, the run's card node files them, and a person decides which to start.
