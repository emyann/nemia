---
name: grant-access
description: "When a step was denied a call (a feed line whose word says denied:), read what it was denied and why, and propose to the person the narrowest grant that would have let it through, or say the deny is kept on purpose."
---
# Grant access

The feed carries a line of its own for each call a step's fence refused, as soon as the harness reports it and while the step still
works: its word is `denied: <call>`, the call by its name alone, and the line says which step and which of its tries it belongs to. One
denial is one line, however many passes read it, and a call refused twice is two lines. A step on a harness that reports no denial while
it runs says them only at the end. The fence is its agent's: what it may call unasked (`allowedTools:`), what it may never call (`disallowedTools:`), the tools it is given at all
(`tools:`), and the folders it may write. Each list sits under the block of the harness the agent runs on, in its frontmatter:

A line here written `nemia <verb> …` names the verb `<verb>`: at a shell, type it as written; on the MCP port, call its tool, whose
schema says its arguments. The `verbs` skill names each verb's tools, and which run at a shell alone.

```yaml
claude:
  fence:
    allowedTools: Bash(git diff:*), Bash(npm run lint)
    disallowedTools: Bash(git push:*)
```

A file written before may still have the lists at the top level; they read the same. A step may narrow its agent's fence and never widen it,
so a grant always goes on the agent. A denial is either the fence doing
its work, or a grant the agent lacks to do its job.

A call can also be refused with nobody having judged it: the harness's safety check gave no answer. Its line says
`not checked: <call>`, and no rule would have let it through. While a session works the harness cannot tell the two apart, so such a call
may be written `denied:` first.

## Read it

1. `nemia get runs <run> -o yaml`, once the try has ended: the step's `denied`, under `status.steps`, lists the denied calls under `calls`, and those
   nobody judged under `unchecked`, each with its reason. A call under `unchecked` alone gets no grant: say to the person that the
   safety check did not answer, that no rule would change it, and that a new try may pass. While the try still runs, wait for its end.
2. `nemia record <run>` and `nemia logs <run> <step>`: what the step was asked to do, and what it was doing when it was denied.
3. Read the agent's definition in the factory's folder (`nemia get factories`, then its file): its fence as written, and its job.
4. Decide which it is:
   - **Kept on purpose**: a push, a merge, a delete, a kill by name, a write outside its job. The deny is right; the step should have
     taken another way, or asked.
   - **A grant it lacks**: a call its job needs — a check it is told to run, a read of a folder it is told to read — that its fence
     does not let through unasked.

## Propose it

Say to the person, in a few lines: the run and step, each call denied as the note says it, what the step was doing, and your verdict.
For a grant, name the narrowest rule that would have let the call through, and where it goes: the line to add to the agent's
`allowedTools:`, under its `claude: { fence: … }` block (a command by its exact prefix, never a whole tool), or a folder to add to what it may write. Never propose a grant of a
call its agent's `disallowedTools:` refuses: say it is kept on purpose.

The person decides. With their word, read the factory's rules and its instruction (`nemia factory words <factory>`), which say how its
cards are titled and labelled, then file the change as a card for the factory's own work with the `write-a-card` skill (`nemia inbox
add`), naming the agent, the rule and the run that met the denial: you never edit an agent's definition yourself. Keep a pending fact for the card until it is started.
