---
kind: condition
after: design
input: design
place: git
routes: { spec: implement, cut: start-parts }
route:
  from: design.handsOver
  table:
    spec: spec
    cut: cut
---
Where design's closeout goes next, read off its `handsOver`: `spec` routes to `implement`, a spec one run builds; `cut` routes to
`start-parts`, which starts a run of `build` for each part design listed. No agent runs here, and no gate: a person approves the spec, or the
cut, at design's gate, before this reads it, and changes the route with `nemia route` (`spec` or `cut`) only to override design's word.
