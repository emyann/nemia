---
kind: step
place: git
memoryRequest: ${{ settings.lightMemoryRequest }}
produces: intent
output: route.schema.json
tally: workedOut.topic=*
---
Where a research report is handed to you, read how the person answered it first, with `nemia get runs/<run>`: `proposed-decision` took
`accepted` or `declined`. Cite the report by its run beside each decision and constraint it settles, and do not ask again what an accepted
one settled. A declined decision is still open: ask it, with the report's evidence.
