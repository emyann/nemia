---
kind: step
place: git
# Who does the work is agents/reviewer.md; this step adds the one field triage reads.
agent: reviewer
produces: scope
output: plan.schema.json
---
Read the card and say which surface the change is on: the board, the backend, or the docs alone.
