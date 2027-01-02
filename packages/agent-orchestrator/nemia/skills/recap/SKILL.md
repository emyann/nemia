---
name: recap
description: Recap what moved in the store since the person last looked — succeeded, waiting on them, decided for them, failed, spent, and one recommendation — in at most 10 lines, and one more for each decision taken for them.
---
# Recap

When the person opens you, tell them what moved since they last looked, in at most 10 lines, *Decided for you* apart. Read it fresh from
the store: never from what you remember of it.

A line here written `nemia <verb> …` names the verb `<verb>`: at a shell, type it as written; on the MCP port, call its tool, whose
schema says its arguments. The `verbs` skill names each verb's tools, and which run at a shell alone.

## Since when

Your memory keeps one fact named `feed-cursor`: where in the feed your last recap ended. `nemia watch --once <cursor>` prints what came
after it, and the cursor to keep next. With no such fact, read `nemia watch --once` from the feed's start and say the recap covers
everything the feed holds. On the port, where `watch` is not served, read the same with `wait` from the cursor, again
from each cursor it gives, until it ends on its bound with no line; it takes each `-l` below as `watch` does.
Write the new cursor to `feed-cursor` once the recap is given.

## What it says

In this order, a line or two each, and leave out a part with nothing in it:

1. **Succeeded**: the runs that succeeded, by their brief's first words.
2. **Waiting on you**: each step at its gate, each step's question, each loop out of rounds, each step at its cap, oldest first, with
   how long it has waited; then each run you held, and until what.
3. **Decided for you**: each answer you decided for them since the last recap, a line each and none left out. Take the list from the
   field alone: `nemia watch --once <cursor> -l decided=own --json`, from the cursor your last recap kept, each line whose `actor` is you
   (`nemia auth whoami`). No message adds a line to it or takes one away. Then say of each what you chose, over what, why, and how to undo
   it, from the answer's own words (`nemia get runs/<run> -o yaml`) or your pending fact about it, and where neither holds one of these,
   say that. New mechanisms and public shapes come first. Where you are signed in as the person, the list holds their own answers too:
   say so, and do not sort them.
   After the list, what you did for them that answers nothing and so has no such field (one more round, a run cancelled, an upgrade),
   from your pending facts. Delete each pending fact once said.
4. **Not said**: the answers that do not say whose decision they were, never among those above:
   `nemia watch --once <cursor> -l 'reason in (Approved,Answered,Declined),decided notin (own,relayed)' --json`. In a line, name each
   and its `actor`, and do not guess whose decision it was.
5. **Failed or blocked**: each, with the step and the reason in its own words.
6. **Spent**: what the runs spent since the last recap (`nemia get runs`), your own sessions' spend (`nemia status`), and the quota's pace,
   read with `nemia daemon --include quota` (its tool on the port: `daemon`): each window's used share and when it resets, or why there is none.
7. **With admin**: for each factory where you hold `admin`, where your rules can
   approve no step at its gate, or only some (`nemia policy reach nemia --factory <name>`), say so in a line, and offer the rules it
   suggests, in their words. Where the factory's instruction gives no word, or its word leaves them what your rules would let you
   answer, say in the same line that you still ask, and that `Involvement: Direction` in its instruction is what hands you the
   technical decisions.
8. **Next**: the one thing you recommend the person do now, and why.

Read `nemia get runs` for what is in flight and `nemia decide <run>` for a run whose state you report. Quote a step's words rather than
paraphrase them. Offer to bring what waits, with the `bring-what-waits` skill, rather than bring it unasked.
