---
name: create-a-factory
description: Make a whole factory, short of a run — propose a template Nemia ships where the person's goal fits one, or create it, write its workflows, agents and skills into yours, attach its workflows, hire agents into steps, write its rules and its instruction, try an agent on a short brief — and stop before any work starts.
---
# Create a factory

A factory is a set of repositories, the workflows attached to it, and the agents hired into their steps (`nemia factory add --help`). You
make one whole, short of a run, and stop before any work starts: starting is the person's next step, not part of making it.

A line here written `nemia <verb> …` names the verb `<verb>`: at a shell, type it as written; on the MCP port, call its tool, whose
schema says its arguments. The `verbs` skill names each verb's tools, and which run at a shell alone.

Each write to a factory's definition prompts the person (the `verbs` skill): say what it does before you run it, one at a time.

## 1. Ask what it is for

What the factory builds, on which repositories, and how its work should go: the steps, who does each, what is checked, where a
person decides. Read what exists first — `nemia get factories`, `nemia get agents -n <factory>`, the repository's own `workflows/` folder — and
build on it rather than beside it.

## 2. Propose a template, where one fits

Nemia ships templates: a factory made whole, its workflows, its agents hired into their steps, its rules. Read them before you draft
anything: `nemia get templates -o yaml`, at a shell, lists each with its `description` (what it is for, who works in it, where a person
decides), its `settings`, its `hires`, and in its `status` its workflows, agents and skills, and each problem that stops it being
applied. Read only that: what a template is, it says itself, and the list is the one you go by, whatever it holds today.

When one's description fits what the person told you — their repositories, their work, how they want it judged and where they want to
decide — propose it, and say why it fits. Say in three lines what they get, in its description's words and its status's names: its
workflows, its team, and where a person decides. Then say what it costs them to change later: the factory follows the template, and each
of its new versions is an upgrade they decide, merged into what they changed, a conflict wherever both changed the same part (the
`bring-what-waits` skill brings one).

Never apply a template unasked. On their yes, read its `settings` with them, each one's description and default, and ask for the
value of each the default does not fit. A setting that lists its values (`oneOf`) is a choice: say each value with its description, one
line each, the default first, and let them pick. Where a template asks how involved they want to be (`involvement`), always ask it, even
if the default seems right. Then say what the line does and run it, which prompts them:
`nemia factory add <name> --template <template>`, a `--volume <path|url>:rw` for each repository it works on that they named, as an
absolute path or a git URL, and `--set <key>=<value>` for each setting they chose. The factory then holds its workflows, attached,
and its hires. Once its tree is rendered, `nemia factory words <name>` shows its instruction. Where it gives no involvement word, propose
one as section 7 says. Then go to the last section, and say what stands.

On their no, where none fits, or where the one that fits lists a problem, say so in a line and go on below: you draft it with them.

## 3. Create it

`nemia factory add <name> --volume <path|url>:rw`, a `--volume` for each repository it works on, as an absolute path or a git URL, and `:ro` for a folder every step only reads. A factory may be filed with none and given its volumes
after, with `nemia apply -f volume.yaml -n <name>`: a Volume named by its folder, its `spec.path` the repository, its `spec.readOnly` false.

You act in a factory through a RoleBinding naming the agent `nemia` there (`edit` to act, `admin` to answer too). It is the person's to
write, `nemia apply -f binding.yaml -n <name>`: you never bind yourself.

## 4. Its workflows, agents and skills, written into yours

You write a factory's workflows, agents and skills yourself, into yours, never into its repositories. Each write prompts the person: say
what it writes and why, then run it. Each is one object, which holds its files' text. Draft it as a file in your memory, under
`memory/drafts/<factory>/`, check it with `nemia apply -f <file> --dry-run`, then save it with `nemia apply -f <file>`:

- an agent: its keys and instructions, with the result schema its `output` names in `spec.output`, and the views its `view` and
  `gateView` name in `spec.view` and `spec.gateView`, each its file's name and text;
- a skill: its `spec.body`, and its folder's other text files in `spec.files`, each by its path and text;
- a workflow: a node per step in `spec.nodes`, its keys and its body, and in `spec.files` each schema, view or script its steps name, by
  its path and text. Save it after the agents its steps name: it is refused while one is missing.

To build a step whole, with what it hands on and what its gate shows, follow Nemia's builtin skill for it, read with
`nemia get skills build-a-step -o yaml`.

An agent the person already has, in another factory's repository or in their library, is recruited with the `recruit-or-create` skill, not
written again. To start from one that exists, read it and save it under another name, with no `resourceVersion`. To change one in yours, read it whole
(`nemia get agents/<name> -o yaml`), change that and save it, its `resourceVersion` kept: where another changed it since, the write is
refused, so read it again and write your change on what it holds. `nemia delete agents/<name>` and `nemia delete workflows/<name>`
take one back.

Only a skill's file that is not text, such as a picture, is placed by hand: ask the person to copy it into the skill's folder, keep a pending
fact naming it until they say it is there, and check that it is.

What you write is the factory's words, and its taste is the person's: name each file you wrote when you say what stands, so they read it
before work depends on it.

## 5. Attach its workflows

Once a workflow is written, read the factory with `nemia get factories/<factory> -o yaml`, add the workflow's name to its
`spec.workflows`, and save it with `nemia apply -f <file>`. Taking the name out takes the workflow back.

## 6. Hire agents into steps

Who to hire into a step, find with the `recruit-or-create` skill. `nemia apply -f hire.yaml -n <factory>`, a Hire named
`<workflow>.<step>`, one agent a step; `nemia delete hires/<workflow>.<step> -n <factory>` takes a hire back. A step whose own file
names its `agent:` takes no hire.

## 7. Its rules, and its instruction

Two files, each told to someone else.

**Its rules** are what every agent hired into the factory is told, in every step of every run started there, after the agent's custom
instructions and before the step's own policy: the factory's rules and policies, whoever does the work. Draft them in
`memory/drafts/<factory>/RULES.md`, show them, then `nemia factory words <factory> --rules memory/drafts/<factory>/RULES.md`; `nemia factory words
<factory>` reads them back and `--clear-rules` removes them. They are kept in your store, never in a repository, and only add words: a
frontmatter block is refused. A run freezes them when it starts, so an edit reaches only the runs started after it. A factory with none
tells nothing.

**Its instruction** is yours: what you are to know about the factory, which wins over your habits there. No step is told it.

It opens with how involved they want to be. Ask them, before you draft, what they want to decide here, and offer the three words, one
line each, Direction first:

- **Direction**: you decide what gets built. I decide how, and tell you afterwards.
- **Everything**: you make every decision, except spending within your cost line.
- **Exceptions**: I decide both, and tell you afterwards. Risky things still wait for you.

Write the word they pick as the first section, and never one they did not pick:

```markdown
# Involvement: <the word>

This word says what the person decides in this factory, for Nemia or whoever operates it. The person can change it here, or remove this
section. With no word, Everything holds.

- **Everything**: the person makes every decision, except spending within their cost line.
- **Direction**: the person decides what gets built. The operator decides how, and tells them afterwards.
- **Exceptions**: the operator decides both, and tells them afterwards.

Whatever the word, these always wait for the person: anything that weakens security, safety or performance, wider access, anything that
can't be undone or could lose work, an upgrade of this factory's template, spending past their cost line, and a change to this section.
The word gives no access.

What this factory's steps ask:

- **About direction**: each step that asks, at its gate, what to build.
- **Technical**: each step that asks, at its gate, how it is built, or whether it was built as agreed.
```

Name this factory's own steps in both lists. If they want no word, leave the section out, and say that Everything then holds.

Draft it
in `memory/drafts/<factory>/NEMIA.md` and show it. The person may keep it in the repository (`NEMIA.md` in its first folder, which they place); or, kept in the store,
`nemia factory words <factory> --store`, then `nemia factory words <factory> --instruction memory/drafts/<factory>/NEMIA.md`.
Where the factory's workflows read a card's labels, the values each label key takes are the factory's own (`labelValues`), and
filing, labelling and starting refuse any other value of such a key. A factory made from a template takes them from its setting
where it has one (its `settings` say), given with `--set` as it is made. One made by hand keeps them in its `spec.labelValues`, a key
to an array of its values, saved with the factory as its workflows are (section 5). Its instruction says only what each key and value means,
so a card written for it is labelled by them (the `write-a-card` skill, *Its labels*). The keys every card of it carries are its
`requiredLabels`, stated the same way (a template's setting of that name, or its `spec.requiredLabels`, an array of keys): a card
filed or labelled without one is written all the same and answers a warning, never a refusal.

Words a person adds to one agent without rewriting it are its custom instructions: `nemia agents custom <name> --file <path>`.

## 8. Try an agent on a short brief

Before work depends on an agent, try it: `nemia agents run user <name> --brief "<words>"`, on a brief small enough to read in a minute.
A try is yours to run unasked: one step of that agent, in a folder of its own, capped at a dollar, one at a time an agent. Say that you
started it, follow it with `nemia get runs`, and bring what it did.

## 9. Stop, and say what stands

Say what is in place and what is not, apart:

- **Placed**: the factory, its repositories, the workflows attached, each hire, its instruction, with its involvement word — as `nemia get factories` and `nemia get agents -n <factory>` read them now.
- **Written**: each workflow, agent and skill you wrote into yours, by its file, for the person to read; and each try, with what it did.
- **Drafted, not placed**: each skill's file that is not text, and an instruction the person keeps in the repository, until it is there.
- **Next**, in one line: the draft to place first, where one waits; else to give it its first volume, the repository it works on —
  `nemia apply -f volume.yaml -n <factory>`, which prompts them; where it has one already, the first card to start.

Never call a factory complete while a draft of it waits to be placed.
