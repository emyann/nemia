---
name: build-a-step
description: "How to build a workflow's step whole in Nemia: what it hands on, its agent, its output schema with Nemia's shapes, and a closeout view and a gate view where the defaults do not suffice, then how to check it, show it and save it. For a person or a session that adds a step, or changes what one hands on or what its gate shows."
---

# Build a step whole

A step is a position in a workflow: an agent fills it, does its work, and signs off with a closeout. What the closeout holds, how it
reads, and what a person sees at its gate are yours to design. `example.yaml`, beside this file (in `spec.files` where you read this
skill as an object), is one step built whole: an agent with its schema and both views, and a workflow with a gate and a budget.

A line here written `nemia <verb> …` names the verb `<verb>`: at a shell, type it as written; on the MCP port, call its tool, whose
schema says its arguments. `apply` there takes one object a call, under `object`; `propose` takes several, under `objects`.

## 1. Ask

Read what exists first, and build on it: `nemia get workflows/<workflow> -o yaml`, and `nemia get agents -A` for the library. Add
`-n <factory>` for a factory's own. Then ask what the request leaves open, one question at a time:

- What does the step hand on, and to whom: a person, the steps after it, or both?
- Who decides on it? A step whose work needs a person's yes has a gate.
- What comes after it, and may it cost something the person should agree to?

## 2. The agent

Take an agent that already does the work, or write one by the `create-an-agent` skill, which says what its file holds
(`nemia get skills create-an-agent -o yaml`). In the agent's object, the schema and the views travel with it: `spec.keys` names each
file, and `spec.output`, `spec.view` and `spec.gateView` each hold its `file` and `text`.

## 3. The schema

One field for each thing the step hands on, each with a `description`, all `required`, `additionalProperties: false`. Give a list
of things as an array of objects with typed fields, never as text: the next step reads its fields, and a view can lay them out as a table.

- `nemia views catalog` lists the shapes a field may name by `x-shape`, each with its schema and what draws it. Where one says what the
  field is, use it instead of your own.
- A step proposes budgets only where it has a gate and a step after it. Its instructions, or the step's own, say which steps to price.

## 4. The views

Trust the defaults first: with no view, each field is drawn by its shape or its schema, and the gate shows what the decision needs. A list
of objects is drawn as a list beside the one item picked, so rows a person compares side by side are the usual reason to write a view.
Write a view only where rich data reads badly that way: `view` for the whole closeout, `gateView` for the little a person needs to
decide.

A view is a JSON object with a `root`, the name of its first node, and `elements`, each node by its name. A node has a `type` (a part), its
`props` and its `children` (names of nodes). Two forms are its own:

- `field:<name>`, among the children, places a field as the default would draw it. Prefer it to a node of your own.
- `{ "$state": "/output/<field>" }`, as a prop's value, reads a field of the closeout.

To draw a field with another part than the default's, key its node `field:<name>`. Under any other key, the closeout shows the field a
second time, as the default would.

`nemia views catalog` lists the parts, with what each is for and its props. Write only those it says are `written`; the others are
Nemia's to draw, so place their field by name. A gate view may leave fields out: what approving acts on is added after it.

A view of the agent travels to every step the agent fills. Where only one step needs it, or it shows a field that step adds, write it on the
step: its `view` or `gateView` key names the file, and the file goes in the workflow's `spec.files`, by its `path` and `text`.

## 5. The step

The step is a node of the workflow's `spec.nodes`: its name, its `keys` and its `body`, what this position asks of the agent.
`nemia workflows keys` lists the keys. Set `agent`, `after` for what it waits on, and `gate: true` where a person decides. To add it to a
workflow that exists, change the object you read and send it back whole, its `resourceVersion` kept.

Where the step, a command node or a check needs a token, name it in that node's or that check's own `env`, never as a plain value:
`env: { GITHUB_TOKEN: { valueFrom: { secretKeyRef: { name: github, key: token } } } }`. You never set the value: tell the person the command,
`nemia factory secret set <factory> github token`. What names a key with no value waits.

## 6. Check

Check each object before you show it: `nemia apply -f <file> --dry-run` runs every check of the write and writes nothing. A refusal names the
object's key, and the node or field at fault: fix that, and check again.

Check the agent first. A workflow that names an agent not yet written is refused, even as a dry run, so check it once the agent is saved.
For a factory made from a template, check both together, the agent before the workflow that names it, with
`nemia propose -f <file> -n <factory> --title "<one line>" --dry-run`.

Then see what a view you wrote shows: `nemia views preview --schema <file> --view <file>`, with `--gate` for a gate view. It fills the view
with a sample made from the schema, or yours (`--output <file>`), and writes nothing. Read that every field is where you meant it.

## 7. Show the person

Before anything is written, say:

- the fields the step hands on, each in a few words;
- what the closeout shows and what the gate shows, in order, and which of the two is Nemia's default;
- the agent's instructions and the step's body, as they stand;
- what saving writes, and where.

Change what they ask, and check again.

## 8. Save

- **In the person's library**: `nemia apply -f <file>`, the agent before the workflow that names it.
- **In a factory made from a template**: `nemia propose -f <file> -n <factory> --title "<one line>"`, the agent, then the workflow, in one
  proposal, for the person to approve.

A factory runs a workflow it has attached. For a new one, read the factory with `nemia get factories/<factory> -o yaml` and add the
workflow's name to its `spec.workflows`. The list replaces the one there, so keep every name it holds. Then save it:

- by `apply`, the factory whole, as you read it but for the list;
- by `propose`, in the same proposal, a Factory object with the `resourceVersion` you read in its `metadata`, and `workflows` alone in its
  `spec`.

A step with no `agent` needs a Hire: `nemia explain hire.spec` says its fields.

## 9. See it drawn

- **The closeout**: `nemia agents run user <name> --brief "<words>"` tries an agent of the library in a folder of its own, for a dollar at
  most. Give it something small to work on. Where its schema asks for budgets, say in the brief that no step follows, so the list is
  empty: a budget for a step that is not there is refused. The try's page on the board draws the agent's closeout view.
- **The gate**: it is drawn by a run. Start a small one with
  `nemia start "<words>" --workflows <workflow> --factory <factory>`, and read the step at its gate with
  `nemia step <run> <step> --fields "*" --json`, or on the board. The person answers it. `nemia approve <run> <step> --budget <step>=<amount>`
  approves it and changes a budget.

Say what the person saw that reads badly, change the view, and save it again. A run keeps the views it started with, so look at the next one.
