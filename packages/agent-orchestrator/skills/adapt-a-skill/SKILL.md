---
name: adapt-a-skill
description: "How to adapt a skill written for a person at a terminal to a step or an agent of a factory: list what the skill asks a person for and the tools it assumes, then draft one paragraph that says where each input is in a run, what to do where the skill would ask, how its report fills the step's closeout, and which tools the step's fence lacks. For a person's session, Nemia's, or a step, when a skill is given to a step that has nobody to ask."
---

# Adapt a skill to a step

A skill written for a person at a terminal expects someone to answer it: a fixed point to compare against, where the spec is, a choice, a
confirmation. A step runs on its own: asking the user is refused there, and its result must fit the step's closeout schema (`output:`),
not the skill's own report. You do not edit the skill. You draft one paragraph that tells the step what to do in each place the skill
would ask, and a person reads it before it lands.

This covers Claude steps only: Codex and A2A steps load no skills.

## Procedure

1. **Read the skill as published**: `nemia get skills <name> -o yaml` (its body and files), or its folder. Never edit it: it is pinned.
2. **Read the position**: the step and its agent (`nemia get workflows <workflow> -n <factory> -o yaml`, `nemia get agents <agent> -n <factory>
   -o yaml`), the step's `output:` schema, which layer names the skill (the step's `skills:` or the agent's), and what the step may run
   (`nemia factory permissions <factory>`).
3. **List what the skill asks a person and what it assumes**, by these shapes:
   - a free-text main input;
   - a confirmation before it acts or reports;
   - sub-agents;
   - an interview;
   - a choice between options;
   - a file at a path;
   - a file a setup skill writes;
   - an outside command line tool;
   - a report under fixed headings;
   - `disable-model-invocation: true`: no step can load it, so name the skill it calls and give the step that one;
   - declared `arguments`: the paragraph says to pass the input as the skill's arguments.
4. **Draft one paragraph** that, for each item, says where the input is in a run: the brief's *What was asked for*, a handoff it reads with
   `consumes:`, the workspace, the run's base. Where the skill would ask or confirm, the step decides and says so in its closeout; where the
   step declares a questions field, it signs off blocked with the question. An interview: a round ends the turn. A report: say which
   closeout field each heading fills. Each tool the skill assumes that the step's fence does not allow is named for the person: never
   add it.
5. **Say where it goes**: the step's policy when the step names the skill, the agent's instructions when the agent does.
6. **Hand it to the person to read.** It lands as any change to a step does: a proposal (`nemia propose`), the board's form, or a hand
   edit. Never apply it unasked, and never widen a fence.

## An example

> Review the change against the run's base (the fixed point) and against *What was asked for* in the brief (the spec). Where the skill
> asks you for either, use these and do not ask. Where it asks you to confirm, decide and say in your summary that you did. Put each item
> under its `## Standards` or `## Spec` heading in `findings`, with `axis` set to `standards` or `spec`. The skill pre-approves a
> tool this step's fence does not allow: do without it.
