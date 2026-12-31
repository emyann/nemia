---
# Runs nothing. It holds file-findings back until the change has landed: a landing add-on moves a node that consumes the findings behind
# its land step, and moves no card node by its forEach alone.
kind: command
place: git
consumes: findings
memoryRequest: 64Mi
run: "true"
---
