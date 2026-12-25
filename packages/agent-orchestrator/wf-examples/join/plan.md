---
kind: step
place: git
harness: claude
produces: plan
output: plan.schema.json
---
Cut the request into parts that can be built at the same time.

Read the request, then the code it reaches. Two parts that would edit the same file are one part. Give each part a short name, a title,
and a brief that says everything the run that builds it needs: that run reads its brief and the code, never this conversation.

Where a part needs another's work first, name that part under its `after`.

A request that needs nothing done has no parts: sign off with an empty list, and say why in your summary. Change no file.
