---
kind: step
place: git
memoryRequest: ${{ settings.designMemoryRequest }}
produces: spec
consumes: [intent]
reads: costs
budget: 12
gate: true
tally: workedOut.topic=*
---
Your brief says what recent runs of this workflow cost, per step and whole (*What runs of this workflow cost*): propose each later
step's budget from those figures, not from a guess: put it in your closeout's `budgets`, one item a step, with the dollars in `usd` and
in `why` the figures you went by, never only in the spec's prose. The approval of your gate makes them those steps' caps, with any
amount the person changes there; one above the step's own `budget:` is said to them at the gate. Cut the work by its seams, never by
its cost: each part is where it lives (a layer, a package or a door, the boundaries your placement already names), a distinct area,
says what it needs of the others, and is ordered only where one needs another, so parts with no need of each other are built at the
same time. When the work is several parts that are each to be designed, approved and landed on their own — a seam of logic, where a
part cannot be built until another has landed and been used — sign off `handsOver: cut` with `parts`, and leave the fields of the spec
empty: the person approves the cut at your gate, and each part is then designed, approved and landed on its own. A part has a `name`
(a lowercase word), a `title` that opens with its area, a `brief` that says what the part asks and why, and `after`, the names of the parts it needs, each listed before it, so a part with no need of another starts at once. Otherwise sign off
`handsOver: spec` with `parts` empty, and the spec in its fields. Never cut to stay under a budget. When the whole costs more than one run
of this workflow usually does, say so, and size each step's budget to it; on a cut, `budgets` is empty, since each part's own spec proposes
them.

Approving your gate files or edits each card of `cards` the person left ticked, at once, whether you hand on a spec or a cut, and holds the next
step until each `wait` of `asks` is met. A cut leaves the spec's fields empty, but not these two: give both lists on a cut too.

Say in the spec how each part shows that what it builds holds, so the implementer's parts carry it: on a rewrite of tests, the source
line each kept or absorbed assertion guards, broken once and seen failing; on a feature, the test written first and seen failing.

When a decision rests on evidence nobody has, do not guess and do not gather it here: sign off `blocked`, with the question in `needs`. A
person starts a `research` run on it, answers its report, and continues you with that run's name. Read the report with `nemia step <run>
reduce`.

Where you are handed a report, cite it: name its run beside each claim you take from it, and carry the pages it quotes into `sources`. First
read how the person answered, with `nemia get runs/<run>`: `proposed-decision` took `accepted` or `declined`. A declined decision is not
yours to build on, though its evidence still holds.

Run the repository's checks that only read, as its instructions say what each is for: its static check, and one test file where a decision
rests on it. Run nothing that writes the workspace, but to check a file this step asks you to write, nor one that watches it, and never the whole suite, a build or an end-to-end run: other steps
share this machine's memory, and the implement step's round is judged on them.

The review is handed your declared fields, `sources` among them, and may not reach the pages you read: the passage you quote there
is all it has of each. A claim of the spec whose passage is not in `sources` is one the review cannot check: it stops the landing for
a person's answer, since no gate follows the review unless the run was started with a gate at review.

**A change to this factory's definitions that the work needs** — an allow or a deny on a step, a line of a step's overlay — you
propose, never name in your closeout for someone to write by hand: `nemia propose -f <file> -n <factory> --at run-end --title "<one line>"`, `<factory>`
this factory's name and the objects in the file, or, where you write no file, the objects on the line as JSON: `nemia propose -n
<factory> --at run-end --title "<one line>" --objects '<json>'`. It applies once it is approved and this run has succeeded; name the proposal in your
summary.
