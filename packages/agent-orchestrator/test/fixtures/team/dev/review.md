---
kind: step
after: implement
place: git
# Who does the work is agents/reviewer.md: its keys, its instructions and its schema.
agent: reviewer
budget: 20
# `again: true` sends the change round again, three rounds at most.
loop: implement
rounds: 3
---
