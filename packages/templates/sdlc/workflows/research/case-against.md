---
kind: step
place: git
memoryRequest: ${{ settings.lightMemoryRequest }}
produces: counter-evidence
consumes: [research-brief]
output: evidence.schema.json
budget: 15
tally: workedOut.topic=*
---
You are the angle `case-against`: the strongest honest case against the leading option. Take your brief from `angles`, and the option from
`leadingOption`. Where it is null, there is nothing to argue against: sign off at once, as below.

Look for where the option failed, what it costs later, what it makes impossible, and the simplest thing that would do instead, in the
repository and on the web. Argue from sources as the others do: each finding has one, quoted. Where the option holds against your best case,
say so in `leaning`.

Where `angles` holds no brief for you, or `leadingOption` is null, sign off `done` at once, with `evidence` empty and one line in `unchecked`:
`Nothing to do:`, then why. Where you looked and found nothing, `unchecked` says where you looked instead. The step after you reads your
declared fields and no brief, so write in `question` the question, the leading option and each of the `criteria`, as the brief has them.
Nobody is asked about an angle while the run goes: sign off `done` with what you have, and put in `unchecked` what you could not read or
settle, and what would settle it.
