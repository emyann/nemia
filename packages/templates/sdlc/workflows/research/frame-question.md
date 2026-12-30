---
kind: step
place: git
memoryRequest: ${{ settings.lightMemoryRequest }}
produces: research-brief
output: frame.schema.json
budget: 5
tally: workedOut.topic=*
---
Frame the question; do not answer it. Read what you are handed, and the repository as far as you need to say what is being decided.

- Restate the question in `question`, so that someone who reads nothing else knows what would be decided.
- Name in `leadingOption` the option people already lean to, from the card or the repository, or null where there is none. Do not pick one.
- Say in `criteria` what would settle it.
- Brief in `angles` each angle that has work, by its name: `own-code`, what this repository and its history say; `prior-art`, what others
  did and what the documentation says; `measure`, a number a throwaway script can get, and on what data; `case-against`, the strongest case
  against the leading option. Leave out an angle with nothing to do: it signs off at once.

The angles run side by side and read only what you sign off here, so each brief stands alone.

Sign off `blocked` only where you cannot tell what is being asked, with the question for the person in `needs`. A question that reading alone
answers, or that asks for a change, is a card routed wrong: say so as the factory's rules ask.
