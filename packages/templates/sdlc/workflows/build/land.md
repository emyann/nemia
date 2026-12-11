---
kind: wait
after: approve-candidates
place: git
waitsFor: "${{ case(settings.github, 'turn', '') }}, ${{ case(settings.github, 'ci', '') }}, landed, ${{ case(settings.github, 'base-ci', '') }}"
---

