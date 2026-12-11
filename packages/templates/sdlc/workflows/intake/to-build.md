---
kind: workflow
place: git
workflow: build
consumes: [intent]
---
The route to `build`: starts a run of `workflow: build` for the intent, handed this run as context and the intent.
No agent runs here.
