---
kind: condition
place: git
after: plan
input: plan
# A condition: no agent, no workspace; its table reads the fact plan signed.
routes: { web: [build-web, handoff], backend: build-backend, docs: end }
route: { from: plan.surface, table: { web: web, backend: backend, docs: docs } }
# A change to the docs alone ends the run here.
---
Send the change to the surface it is on.
