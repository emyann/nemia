---
after: next
place: git
when: cut
workflow: build
forEach: design.parts
---
The route to each part of a cut: starts a run of `workflow: build` for each of design's `parts`, in the order design listed them, each
handed this run as context and started after the runs of the parts it needs. No agent runs here.
