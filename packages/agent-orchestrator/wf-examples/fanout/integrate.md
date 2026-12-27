---
kind: step
place: git
harness: claude
after: docs, tests
check: npm test
---
Both changes have been merged into this branch. Run `npm test` and confirm it passes.
If the merge left conflicts, resolve them. Then write INTEGRATED.md with one line saying what
you found. Commit anything you changed.
