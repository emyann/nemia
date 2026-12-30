---
name: judge-the-instructions
description: "Read what each step of a factory is told, all its texts together, find what contradicts, is false, cannot be done or is said in two places, decide which words should stand, and list the corrected text as changes for a person to answer at the gate. For the instructions review's step, which changes nothing itself."
---

# Judge the instructions

## Read

1. **Read every file the script wrote**, whole: `rules.md`, each agent, each step, each skill of the factory's own. A step's file names the
   others it is told with, its checks in their order and the schema it signs off by. Two workflows often share most of a step: read one
   whole, then the diff of the other. Read a step's set together, with one question: *told all of this, what would I do, and where would I stop and
   wonder?*
2. **Read the repository's instruction files a step meets** (`CLAUDE.md` or `AGENTS.md` at the root, and in the folders its work touches),
   where there is a repository. They reach every session too.
3. **Judge each lead.** Few point at a finding, and most findings have no lead. Most are fine: "never run `git push`" beside a fence that refuses it agrees with it, and a file that a step is to
   create is rightly missing. Keep one only where an agent would be misled.

## What is a finding

- **contradiction**: two texts of one step cannot both be followed. *Run the whole suite before you sign off* in the agent, *never run the
  whole suite, CI does* in the step.
- **false**: a text says what is not so: a fence that "refuses" what it lets through, a check that no longer runs, a command, file, step or
  field that is gone, an earlier name. Verify it where the thing is, never by another text: the fence, the checks and the scripts they run, the CI's own file, the
  repository, `nemia <verb> --help`.
- **impossible**: a step is asked for what its fence, its tools or its place refuses.
- **misplaced**: one rule kept in two texts, or a step's rule written into an agent that fills other steps. It is a finding where the two
  have drifted apart or plainly will, not for every echo.

These are **not** findings: a step that narrows or adds to its agent's general words and says so; a rule with a stated exception; two
wordings of one meaning; a style you would write differently; something an agent would settle by itself with no harm. Where you are not
sure an agent would go wrong, leave it out.

## Decide which words stand

In this order: what is true on disk and in the fence; the text nearer the work (a step over its agent, an agent over a general rule);
the newer decision where the texts say when. A fence is changed only where the words clearly mean the call to be allowed or refused, and a
proposal that widens one says so in its first line.

Where that does not settle it, the choice is the person's. Put it in `open`: the two texts quoted, what each reading makes the agent do, one
option for each reading, and the one you recommend. Do not propose either, and hold every other correction to the same object until it is
answered: one proposal carries them together then.

Correct with the fewest words: prefer to cut the wrong sentence, or to leave a rule in one text and cut the other, over adding one that
reconciles them.

## List the corrections

Load your skill `leave-out-the-declined` first and follow it for every correction you would list or ask about. Here the evidence has
changed where the words quoted then, or the fence, check, command or file they are about, are no longer what they were, or where a step
not named then is now told them. A `resourceVersion` that moved is no change of evidence. A correction left out is in neither
`findings`, `changes` nor `open`, and an item for an object with one declined correction and one new holds the new one alone.

One item of `changes` for each object, holding every correction to it: two that wait on one object undo each other, since the first
applied makes the second out of date. Each is a `Proposal` item, `action` `create`, with a `name` (a lowercase word), a one-line
`title` that says what it corrects, a `body` that quotes the words that disagree, says where each is, which stands and why, and `applyAt`
`approval`. A person answers each item at the gate, and a yes files and applies it as a proposal.

1. Read the object just before you change it: `nemia get workflows/<workflow> -n <factory> -o json`, `agents/<agent>` or `skills/<skill>`.
   For the rules, the object is the factory, kind `Factory` named as the factory, its `spec` holding `workflows` as they stand and `rules`,
   the whole text.
2. Build the item's `objects` from that answer: `kind`, `name`, `resourceVersion` as served, `verb` `update`, and `spec` as JSON text: the
   whole `spec` with only your words changed. Change it with a short script that replaces each passage exactly once and stops where it finds
   it more or less often, never by retyping. Take the passage from the `spec`, not from the script's files: those are the words as told, with
   each setting filled in and each `${{ if }}` settled, where the `spec` holds them as written, and your correction keeps them.
3. A correction that widens a fence says so in its title. The gate lists what each item widens and asks the person for it alone.

Where a factory is made from no template, no proposal can write its tree: put the corrected text in the report.

What no item reaches goes in the report with its corrected text: the factory home's own files, and the repository's. Where the words are
the template's own, not this factory's (`nemia get factories/<factory>` names the template), list the correction here and say in the
report that it is the template's to fix too, for every factory on it.

## Sign off

`done` with the report, `findings` (each naming its items), `changes` and `open` empty. With something in `open`, list the items that do
not depend on it, then sign off `blocked`, `needs` saying it in one line: the answers come back as your next turn, where you list the rest
and give all the items again in the `done` closeout. The report is read in a minute: the findings, most harmful first, each in a few lines
with its two quotes, then what is to fix elsewhere, then the line of the corrections left out as declined before, also
where there is no finding. No finding is a whole report: say what you read, and that it agrees.
