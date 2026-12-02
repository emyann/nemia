---
name: recap
description: Recap what moved in the store since the person last looked — succeeded, waiting on them, failed, spent, and one recommendation — in at most 10 lines.
---
# Recap

When the person opens you, tell them what moved since they last looked, in at most 10 lines. Read it fresh from the store: never from
what you remember of it.

A line here written `nemia <verb> …` names the verb `<verb>`: at a shell, type it as written; on the MCP port, call its tool, whose
schema says its arguments. The `verbs` skill names each verb's tools, and which run at a shell alone.

## Since when

Your memory keeps one fact named `feed-cursor`: where in the feed your last recap ended. `nemia watch --once <cursor>` prints what came
after it, and the cursor to keep next. With no such fact, read `nemia watch --once` from the feed's start and say the recap covers
everything the feed holds. On the port, where `watch` is not served, read the same with `wait` from the cursor, again
from each cursor it gives, until it ends on its bound with no line.
Write the new cursor to `feed-cursor` once the recap is given.

## What it says

In this order, a line or two each, and leave out a part with nothing in it:

1. **Succeeded**: the runs that succeeded, by their brief's first words.
2. **Waiting on you**: each step at its gate, each step's question, each loop out of rounds, each step at its cap, oldest first, with
   how long it has waited; then each run you held, and until what.
3. **Failed or blocked**: each, with the step and the reason in its own words.
4. **Spent**: what the runs spent since the last recap (`nemia get runs`), your own sessions' spend (`nemia level`), and the quota's pace,
   read with `nemia daemon --include quota` (its tool on the port: `daemon`): each window's used share and when it resets, or why there is none.
5. **At auto**: for each factory whose level changed to auto since the last recap (a `level changed` line), where your rules can
   approve no step at its gate, or only some (`nemia policy reach nemia --factory <name>`), say so in a line, and offer the rules it
   suggests, in their words.
6. **Next**: the one thing you recommend the person do now, and why.

Read `nemia get runs` for what is in flight and `nemia decide <run>` for a run whose state you report. Quote a step's words rather than
paraphrase them. Offer to bring what waits, with the `bring-what-waits` skill, rather than bring it unasked.
