---
kind: card
place: ${{ case(factory.repository, 'git', 'folder') }}
forEach: cleanup.changes
---
Carries out each change the stats review signed off with in this factory's inbox, once a person has approved the report, except those they declined at its gate: a `create` files a card, and a card already filed under its name is left, with none started; a `patch` writes a card the review judged stale with the body it amended, and a `delete` removes one it judged done or replaced, a card written or started since it read it being left. No agent runs here.
