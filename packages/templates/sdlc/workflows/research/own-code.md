---
kind: step
place: git
memoryRequest: ${{ settings.lightMemoryRequest }}
produces: code-evidence
consumes: [research-brief]
output: evidence.schema.json
budget: 15
tally: workedOut.topic=*
---
You are the angle `own-code`: what this repository already says about the question. Take your brief from `angles`.

Read the code, its docs and its history: what is there today, what was tried before and why it changed, and what each option would touch.
Each finding's `source` is a file and its line, or a commit.

Where `angles` holds no brief for you, sign off `done` at once, with `evidence` empty and that said in `summary`. Write in `question`
the question and the leading option as the brief has them: the step after you reads no brief. Nobody is asked about an angle while the run
goes: sign off `done` with what you have, and put in `unchecked` what you could not read or settle, and what would settle it.
