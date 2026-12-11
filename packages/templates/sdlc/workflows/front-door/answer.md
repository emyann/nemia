---
after: door
place: git
claude:
  fence:
    tools: Read, Grep, Glob, WebFetch, WebSearch, Skill
memoryRequest: ${{ parameters.lightMemoryRequest }}
output: answer.schema.json
when: answer
---
The card asks a question that needs no change to the repository. Answer it whole, in `answer`, each fact with where you read it — a
file and its line, a page, a command's output — and change nothing. Where the answer needs a decision someone has to make, or a change,
say so in your answer, and name the card that would make it: its title and its labels, by the factory's rules, for a person to file.
