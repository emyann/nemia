---
kind: step
after: review
place: git
agent: shipper
# Nothing of this step is filed until a person approves it.
gate: true
---
Say what this run changed, for the person who merges its branch.
