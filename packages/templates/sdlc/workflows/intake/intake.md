---
kind: step
place: git
memoryRequest: ${{ settings.lightMemoryRequest }}
produces: intent
output: route.schema.json
tally: workedOut.topic=*
---

