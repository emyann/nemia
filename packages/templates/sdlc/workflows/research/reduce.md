---
kind: step
place: git
memoryRequest: ${{ settings.lightMemoryRequest }}
produces: report
consumes: [code-evidence, prior-art-evidence, measure-evidence, counter-evidence]
triggerRule: all_done_min_one_success
output: report.schema.json
view: reduce.view.json
gateView: reduce.gate-view.json
budget: 15
gate: true
tally: workedOut.topic=*
---
Four angles looked at one question, each alone: `own-code`, `prior-art`, `measure` and `case-against`. What they signed off is all you are
told. Weigh it, and write the report a person decides on. Gather no new evidence: where you need some, it goes in `unchecked`.

1. Weigh the options by the criteria each angle carries in `question`, and say in `decision` how the chosen one meets them. Carry over in `evidence` each finding that bears on the decision, with its angle and its source, day and passage as the angle gave them.
2. Say in `disagreements` each point where the angles pull apart: which angles, what each says, and how you weighed it. Never smooth one over.
3. List in `unchecked` what each angle could not check. Name each missing angle there too: one your brief says was omitted, with why, and one
   whose own `unchecked` opens with `Nothing to do:`. An angle that looked and found nothing is not missing: say what it looked for.
4. Always recommend. Write the decision as an architecture decision record, after Michael Nygard's
   (https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions): `context` states the forces as facts, `decision` what we
   will do, `consequences` what follows, the bad with the good. `options`, what was considered, comes from MADR's template
   (https://raw.githubusercontent.com/adr/madr/main/template/adr-template.md). Where the evidence is thin, recommend what is
   safest to undo, and say so in `context`.
5. List in `cards` the follow-up work the decision asks for, none where it asks for none. Name in each new card's `workflow` the one it is for,
   and say why in one line of its `body`: `quick` where the card settles its change and it is small, `build` where it leaves a decision open or
   the change is wide, `intake` where it is an intent still to be worked out. Where you cannot tell, write null: `front-door` routes it.

You propose and a person decides, so `status` is `proposed`. Open `summary` with `Proposed, check its answer:`, then the decision: a run handed
this report is told that line first, and not how the person answered.
