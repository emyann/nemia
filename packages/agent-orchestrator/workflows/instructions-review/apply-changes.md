---
kind: card
place: ${{ case(factory.repository, 'git', 'folder') }}
forEach: review.changes
---
Carries out each correction the review listed, once a person has answered it at the gate: a yes files it as a proposal in this factory and approves it, applying the definition, and a no files nothing. A correction that widens access waits for the person's own answer. No agent runs here.
