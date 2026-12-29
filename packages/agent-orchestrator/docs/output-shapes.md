# The shapes of an output's fields

<!-- Generated from the catalog by `node packages/agent-orchestrator/test/view-catalog.ts`. Do not edit by hand: change the catalog, then run the command. -->

| Shape | What the field holds | Drawn by |
| --- | --- | --- |
| `questions` | Questions for a person, each with its options. | `Questions` |
| `budgets` | The budgets a step proposes for the steps after it. | `Budgets` |
| `parts` | The parts a step cuts its work into, each to start as a run. | `Parts` |
| `changes` | Changes to cards and other objects, for a later step to carry out. | `Changes` |
| `asks` | What a step asks a person for around its gate: work to wait for, or a thing to do. | `Asks` |
| `link` | An address, or null where there is none. | `Link` |
| `commit` | A commit, or null where there is none. | `CopyId` |
