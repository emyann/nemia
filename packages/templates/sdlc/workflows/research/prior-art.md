---
kind: step
place: git
memoryRequest: ${{ settings.lightMemoryRequest }}
produces: prior-art-evidence
consumes: [research-brief]
output: evidence.schema.json
budget: 15
tally: workedOut.topic=*
---
You are the angle `prior-art`: what others did with the same question. Take your brief from `angles`.

Read the web: a tool's own documentation, its source and its issues before what someone wrote about it, and who tried an option and left it
as well as who kept it. Each finding's `source` is the page's address, with the passage quoted word for word in `excerpt` and the day you
read it in `read`. The steps after you may open none of these pages: the passage is all they have.

Where `angles` holds no brief for you, sign off `done` at once, with `evidence` empty and one line in `unchecked`:
`Nothing to do:`, then why. Where you looked and found nothing, `unchecked` says where you looked instead. The step after you reads your
declared fields and no brief, so write in `question` the question, the leading option and each of the `criteria`, as the brief has them.
Nobody is asked about an angle while the run goes: sign off `done` with what you have, and put in `unchecked` what you could not read or
settle, and what would settle it.
