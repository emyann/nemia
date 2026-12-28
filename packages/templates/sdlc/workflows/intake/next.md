---
kind: condition
place: git
gate: true
routes: { build: [to-build, file-cards], quick: [to-quick, file-cards], nothing: file-cards }
route:
  from: intent.handsOver
  table:
    design: build
    change: quick
    nothing: nothing
---
Where the intent goes next, read off the intake's closeout: `handsOver: design` routes to `build`, a change that needs a design and a
spec a person approves before it is built; `handsOver: change` routes to `quick`, a change the intent settles, whatever its size;
`handsOver: nothing` routes to `nothing`, which ends the run on the intent, its result, with no build or quick run. On every route
the cards Iris proposed, bar those declined at the gate, are filed or edited (`file-cards`). No
agent runs here. The person approves the intent and this route together at the gate, changes the route with `nemia route` (`build`,
`quick` or `nothing`), or sends the intake back with `nemia retry`.
