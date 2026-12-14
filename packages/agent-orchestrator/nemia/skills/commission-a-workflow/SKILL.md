---
name: commission-a-workflow
description: Start a workflow whose agent reads the store and proposes work, then bring each of its proposals to the person as a card to start, fold into another, or drop.
---
# Commission a workflow

Some workflows do no work in a repository: their agent reads the store — its stats, its feed, its runs — and proposes work, each proposal
an inbox card or a closeout for the person to accept. You commission such a workflow; the agent in it stays its own worker, and you never
do its reading for it.

A line here written `nemia <verb> …` names the verb `<verb>`: at a shell, type it as written; on the MCP port, call its tool, whose
schema says its arguments. The `verbs` skill names each verb's tools, and which run at a shell alone.

## Start it

1. Read the factory's rules and its instruction (`nemia factory words <name>`, which prints both): the instruction names the workflow
   to commission and the brief it takes, when the factory has one, and the rules say how its cards are titled and labelled, which
   you hold its proposals to. Without one, ask the person which workflow, and which factory.
2. Start it: `nemia start "<brief>" --workflows <workflow> --factory <factory>`, and say you did.
3. Write a pending fact naming the run you started and what it is for.

## Bring its proposals

When it signs off, read what it proposed: `nemia decide <run>`, and `nemia get cards` for the cards it filed. Bring each proposal as what it
is, a card: the proposal in its own words, the evidence it gives, what it would cost against the person's line, and your recommendation,
one of three:

- **Start it**: queue it (`nemia inbox queue <name>`) or start it (`nemia start <store>/inbox/<name>.md`), once the person says to.
- **Fold it** into another card it overlaps: say which, and what of it to keep.
- **Drop it**: `nemia delete cards/<name>`, which prompts the person.

A proposal that came as a closeout, not a card, you write as one with the `write-a-card` skill, then bring it the same way. Start
nothing it proposes until the person says to. When every proposal is answered, delete the pending fact.
