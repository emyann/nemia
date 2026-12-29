---
name: write-a-card
description: Write a card a workflow can build from — the person's words, what is true today, done-when, how it is proven, what to measure first, its size from measured costs against the person's line, where it goes, and the files it shows — then park, queue or start it and say its state.
---
# Write a card

A card is what a workflow's first step reads: the brief its agents work from. A card that says only the idea leaves each step to guess
when it is done and how to show it. Write every part below; a part you cannot fill is a question for the person, not a part to drop.

A line here written `nemia <verb> …` names the verb `<verb>`: at a shell, type it as written; on the MCP port, call its tool, whose
schema says its arguments. The `verbs` skill names each verb's tools, and which run at a shell alone.

## Read the factory's rules first

Before you title or label a card, read the rules and the instruction of the factory it goes to: `nemia factory words <factory>`
prints both. They say how its cards are titled, which labels each carries and what each value means, and they win over your habits
and over what another factory asks.

## What it holds

1. **The person's words**, quoted, as they said them, with the date.
2. **What is true today**: what the code and the store say now, read by you, each fact with its file and line or the command that shows
   it (`nemia get runs/<run>`, `nemia stats`). With no checkout, read the code through the daemon: `nemia repo search <factory> <volume>
   <pattern>` finds a line, `nemia repo lines` reads its file, and each says the commit to cite. Say what you did not read.
3. **Done when**: what is true after it, as a few facts a reader can check, never as work to do.
4. **How it is proven**: the test or fixture that fails without the change and passes with it; for a rule, the case it must refuse.
5. **What to measure first**: the number to read before building — what it costs today, how often it happens, how long it takes — and
   the command that reads it.
6. **Its size**: what a run of it should cost, from what runs cost, never a guess. `nemia stats --workflow <workflow>` says what a
   merged run of it cost, and `--by step` each step's, day by day. A step of the workflow is handed the same runs as a cost table in its
   brief, each step's median and p90 (*What runs of this workflow cost*): where a recent run's step quoted it (`nemia decide <run>`),
   use it. Say the figures and where they came from, and set the estimate against the person's line, the most they want one card to
   cost. Over it, propose the cut: two cards, each a whole slice, and what each proves.
   The person's line is the `cost-line` fact in your memory, or their custom instruction; with neither, ask it now, once, and keep it
   (your instruction's *What you learn of the person*).
7. **Where it goes**: the factory and the workflow; `--after <run>` where it builds on a run not yet succeeded; and the runs in flight it
   would collide with (`nemia get runs`): the same files, the same feature, or a run that changes what it reads.
   A card whose next workflow nobody knows is filed with `workflow: intake`, and intake's ending routes it.
8. **What it shows**: every file the work is to match, carried by the card — the person's screenshots, the pictures of a design they
   settled, a design's own sources, a log or a sample of the data. A step reads what its card carries and nothing the person only
   showed you: a design described in words alone is built from a guess. File each with the card (`nemia inbox add <file> --file
   <path>`, or the files of `inbox_add`), named for what it shows (`0-today-list.png`, `2-detail-narrow.png`), and in the card say in a
   line what each one shows, so a step that does not open a picture still knows its point. A card filed without its files cannot be
   given them once a run starts from it: file it again, with them.

Keep it short: each part a line or a short list. A card is a brief, not a design: the workflow's own steps design and build it.

## Its labels

A factory's workflows may read a card's labels, `key=value`, to route it or to file its run: which labels a card carries is the
factory's to say, never yours. The values each label key takes are the factory's own, its `labelValues`, served on its
`spec.labelValues`: at a shell, `nemia get factories/<factory> -o yaml`. Filing, labelling and starting refuse a value of such a key
that it does not take, naming the values it takes, so on the MCP port, where no tool reads a factory whole, that refusal tells you
them. What each key and value means, and which a card of each kind carries, the factory says in its rules and its instruction, which you
read first (*Read the factory's rules first*). Label the card with those keys and values and with no other:
never invent a key or a value, nor carry one over from another factory — a key the factory names not is refused nothing, and read by
nothing either. Where the factory names none, file the card with none, and say so to the person; where it names a key but not the
value this card takes, ask them. The keys every card of the factory carries are its `spec.requiredLabels`: a filing that lacks one still
files, and answers it as missing (`labelsMissing`, with the values the factory takes for it, and `nemia inbox add` prints it as a
`Warning:`), so set it then, `nemia label cards/<name> <key>=<value>`.

## File, queue or start

- **File** is park: `nemia inbox add <file> --factory <factory> --workflow <workflow>`, with `--label key=value` for each of its labels
  (*Its labels*). The card waits in the inbox. A card not started is changed where it lives,
  keeping its name: `nemia edit cards/<name>`, the card's whole text; its labels with `nemia label cards/<name> key=value`.
- **Queue**: `nemia inbox queue <name>`. The tick starts it once a run slot is free.
- **Start**: `nemia start <store>/inbox/<name>.md`, the card's own file, with `--after <run>` where it waits on one. It runs in the
  card's factory and workflow, and stays in the inbox, listed as started. To hand it runs as context, set its `from:` first: `nemia get cards/<name> -o yaml`, then
  `nemia apply -f <file>`; on the MCP port, `get` the card, then `apply` it whole under the key `object`, its `spec.from` set.

Each is yours. After any of them, say the card's state in one line — parked, queued, or started as `<run>` and the phase that run is in now — and offer the next step:
queue it, start it, or what it waits on.
