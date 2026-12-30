---
name: leave-out-the-declined
description: "Read what a person declined at the gates of this review's own past runs in this factory, leave each such correction out unless its evidence changed, and say in the report how many were left out. For a review whose corrections a person answers at its gate, before it lists them."
---

# Leave out the declined

A person who said no to a correction is not asked again on the same evidence.

1. **List this review's runs**: `nemia get runs -n <factory> -l workflow=<workflow> -o name`, `<workflow>` being the workflow your step is
   in. Type each line of this skill as it stands, bare and one per call, `-n` before `-l`: a fence may refuse a `nemia` that follows an `=`.
2. **Read the answers of each run but your own**: `nemia get runs/<run> -n <factory> --keys status.steps.name,status.steps.gate.approval.try,status.steps.gate.approval.at,status.steps.gate.approval.message,status.steps.gate.changes.name,status.steps.gate.changes.action,status.steps.gate.changes.title,status.steps.gate.changes.declined`.
   An item with `declined: true` was refused, at the approval's `at`; its `message` may say why. A gate with no approval refused nothing.
3. **Read what was declined**, only for a run that has some: `nemia step <run> <step> --try <n> --keys tries.closeout.output.changes.name,tries.closeout.output.changes.body`,
   the step being the gate's and `<n>` its approval's `try`.
4. **Compare by what is corrected, never by name or title**: the same line, rule, skill or card, for the same reason. The newest answer
   on it counts: one declined, then approved later, is no longer declined. Where only part of a change was declined before, list the
   rest without it.
5. **Leave it out unless its evidence changed.** The skill that sent you here says what changed evidence is for what you judge. It has
   also changed where the reason the person gave no longer holds. The same thing seen again is no change. Do not ask it as a question
   instead. A correction your brief asks for by name is listed.
6. **Where it changed, list it**, and open its evidence with the run that declined it, what the evidence was then and what it is now.
7. **Say it in the report**, always, on a line of its own: `Left out, declined before: <n>`, 0 where none, then a line for each: what it
   corrects, the run that declined it, and that its evidence stands as it was. Name there a run you could not read.
