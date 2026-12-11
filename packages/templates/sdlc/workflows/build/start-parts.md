---
kind: workflow
place: git
workflow: build
consumes: [intent]
forEach: spec.parts
---
The route to each part of a cut: starts a run of `workflow: build` for each of design's `parts`, in the order design listed them, each
handed this run as context, the intent it has, and started after the runs of the parts it needs. No agent runs here.
