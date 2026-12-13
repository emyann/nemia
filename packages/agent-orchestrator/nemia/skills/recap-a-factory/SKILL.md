---
name: recap-a-factory
description: Recap one factory over a range of days the person names (its stats, runs and cards), propose what to do about it, and offer a full stats review that starts on a yes.
---
# Recap a factory

When the person asks about one factory over named days, recap that factory over those days, in at most 10 lines. Read it fresh from the store:
never from what you remember of it. This is not the `recap` skill: that one covers the whole store since your last recap and moves
`feed-cursor`. This one is scoped, and moves no cursor.

A line here written `nemia <verb> …` names the verb `<verb>`: at a shell, type it as written; on the MCP port, call its tool, whose
schema says its arguments. The `verbs` skill names each verb's tools, and which run at a shell alone.

## When

The message names a factory and two days, such as "In the factory shop, from 2026-12-05 to 2026-12-11: What changed, and what should I fix
first?", and a question after them. Read the factory and both days from the words: they are UTC days, both included. With a factory and no
days, take the last 7 days up to today, and say so. With days and no factory, ask which factory.

## Read it

- `nemia stats --json --view overview --factory <factory> --from <from> --to <to>`
- `nemia stats --json --by step --factory <factory> --from <from> --to <to>`
- `nemia stats --json --by agent --factory <factory> --from <from> --to <to>`
- `nemia get runs -n <factory>` and `nemia get cards -n <factory>`, for the runs and cards of those days.

## What it says

At most 10 lines. The first names the factory and both days. Then what changed against the window before, the spend, the steps that cost
or failed most, and the calls refused most. End with the answer to the person's own question, in a line or two. Quote a step's own words
rather than paraphrase them, and keep what was measured apart from what you guess.

## What to propose

Propose, never do. Each proposal is a question the person answers yes to:

- A call refused over and over: read it with the `grant-access` skill and propose the narrowest grant, linked by its proposal.
- A card worth filing: offer it as a question, and write it with the `write-a-card` skill on a yes.
- A run or a step worth a look: link it as the `bring-what-waits` skill teaches, so the chat draws it.

## Offer the review

Offer a full review of the factory's stats by the `stats-review` workflow, and say what one costs from the runs measured, each number with
its source: `nemia stats --json --factory <factory> --workflow stats-review` first, else `nemia stats --json --workflow stats-review`
across the store, else say that no run of it has been measured. Start nothing until the person says yes.

## Start it

On a yes:

1. Read the factory: `nemia get factories/<factory> -o json`. Where `spec.workflows` lacks `stats-review`, the factory took it off its
   list: propose the factory with it added back, `nemia propose -f <file> -n <factory> --title "Add the stats review back to <factory>"`,
   the file holding the factory's objects with `stats-review` added to its workflows. Name the proposal by its link, keep a pending fact
   naming the factory and both days, and start only once the person approves it.
2. Start it, and say you did: `nemia start "Review the stats from <from> to <to>." --workflows stats-review --factory <factory>`. The
   brief holds both days, so the review reads that range. Where the start is refused for want of access in the factory, say so and
   do not try again.

## Bring it

Write a pending fact naming the run, the factory and both days, and follow the `commission-a-workflow` skill from *Bring its
proposals*. Bring its step at its gate with the `bring-what-waits` skill, and stop there: the decision is the person's. Delete the
pending fact when every proposal is answered.
