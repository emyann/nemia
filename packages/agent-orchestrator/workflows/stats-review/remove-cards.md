---
kind: card
place: ${{ case(factory.repository, 'git', 'folder') }}
forEach: cleanup.remove
card: delete
---
Removes each card the stats review judged done or replaced, once a person has approved the report: a card written or started since it read it is left. No agent runs here.
