---
kind: card
place: ${{ case(factory.repository, 'git', 'folder') }}
forEach: cleanup.amend
card: patch
---
Writes each card the stats review judged stale with the body it amended, once a person has approved the report: a card written or started since it read it is left. No agent runs here.
