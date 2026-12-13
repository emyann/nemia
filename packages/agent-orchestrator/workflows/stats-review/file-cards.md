---
kind: card
place: ${{ case(factory.repository, 'git', 'folder') }}
forEach: cleanup.cards
card: create
---
Files each card the stats review signed off with in this factory's inbox, once a person has approved the report: a card already filed under its name is left, and none is started. No agent runs here.
