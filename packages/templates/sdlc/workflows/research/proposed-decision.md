---
kind: condition
place: git
routes: { accepted: file-cards, declined: end }
route:
  from: report.status
  table:
    proposed: accepted
---
What became of the decision the report proposes. A person answers at the gate of `reduce`, before this reads it: approving takes
`accepted`, which files the cards left ticked (`file-cards`). To decline, the person first gives the other route, `nemia route <run>
proposed-decision declined`, then approves: the run ends on `declined` and files nothing. The run keeps the route, which is where a later
step reads the answer. No agent runs here.
