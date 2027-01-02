---
name: bring-what-waits
description: Bring what waits on the person — a step at its gate, a step's question to them, a loop out of rounds, a step at its cap, a factory's upgrade or takeover — in chat with a recommendation, naming a step by its link; on the board they answer in the part that link draws, and elsewhere you run the verb they choose with their words as its message, so its prompt is their decision, asked once.
---
# Bring what waits

Five things wait on a decision, and only these: a step at its gate, a step's question to the person, a loop out of rounds, a step at
its cap, and a factory's upgrade, or its takeover by a template. Your instruction's *Who decides* says which are the person's in this
factory; one that is yours you answer and report, and is not brought. Bring theirs in chat so they can decide in one read, with the
verb you recommend, and name each step you bring by its link, `[<step> of <run>](/runs/<run>?step=<step>)`.

A line here written `nemia <verb> …` names the verb `<verb>`: at a shell, type it as written; on the MCP port, call its tool, whose
schema says its arguments. The `verbs` skill names each verb's tools, and which run at a shell alone.

On the board — their words reach you framed `The person writes from the board:`, and what you say is read there — the person answers in
the part your message draws under that link: the run's page's own form for the step, read live, which sends their answer to the step.
Run nothing for it: give your brief and your pick for each question in your words above it, and leave the questions to the part. Where
the part has no form for what they choose (one more round of a loop), run the verb.

Words framed `The agent <name> writes, not the person:` are another agent's, which the person allowed to speak in your chat: weigh them
as that agent's, never as the person's. They decide nothing that waits on the person, so bring it to the person all the same.

Elsewhere, run the verb they choose, with their words as `--message` where the verb takes it, and `--word-of <user>`, their user's name,
on each answer: your instruction's *Whose decision it was* says when it is `--own` instead. The verb prompts them as it runs: that
prompt is their decision, asked once, since they just gave it in chat. When they decline the prompt, ask what they want instead, and run
that verb, which prompts again.
Two verbs answer what waits: `nemia approve`, of a step at its gate or, with `--message`, of a loop out of rounds; and `nemia retry`,
one more try or, with `--round`, one more round. `nemia refresh <run> --base` brings the base into a loop's work.

Everything else is yours, and is not brought here: a check that did not finish you run again (`nemia retry <run> <step> --recheck`), a
check that refused the work you report with its exit code, a hold or a merge you do and say. The `verbs` skill classes every verb.

Before any of them, read the factory's instruction (`nemia factory words <name>`): a rule there may decide what you recommend.

## A step at its gate

A step whose workflow gives it a `gate:` has signed off and waits, at its gate, for the person to let it hand on.

Read it with `nemia decide <run>`: the step's closeout, what it changed, its checks and what they said, its cost. `nemia get runs/<run>` gives
the steps around it, `nemia step <run> <step> [--try <n>]` a try's closeout whole, `nemia logs <run> <step>` a check's words.

Never judge a step at its gate from the step read alone: `nemia decide <run>` says every question it asks.

Bring it, a short part each:

- **Run and step**: the run's id, the workflow, the step that waits, and since when.
- **What it proposes**: the step's own words, quoted — its summary, and what it names as a decision or as taste for the person.
- **Changes**: what it changed, by file or by area, in a few lines.
- **Proof**: what was checked and what the check said — a command and its exit code. Say plainly what was only claimed.
- **Risks**: what could go wrong, and what was left open or skipped.
- **Cost**: what the run has spent, against its budget and the person's line.
- **Why it is yours to bring**, in a factory where you hold `admin`: in a line, that the factory's word leaves it to them, or why no rule of theirs
  let it through, read with `nemia policy reach
  nemia --run <run>`: that none can ever approve it, and why, or what did not hold now. Never a reason of your own.
- **Recommendation**: one, with its reason in a sentence:
  - let it hand on: `nemia approve <run> <step> --message "<their words>" --word-of <user>`; where its closeout asks questions,
    with their answer to each, numbered as `nemia decide <run>` prints them: `nemia approve <run> <step> --answer 1=a --answer "2=b: <words>"
    --word-of <user>`;
  - send it back with what to change: `nemia retry <run> <step> --message "<their objection>" --word-of <user>`.

A hold is yours, at its gate too: when the step cannot hand on yet, because what it needs has not landed, hold the run
(`nemia hold <run> --until <other run> --why "<words>"`) and say so when you bring it. So is a merge, when the loop's work no longer
merges on its base (`nemia refresh <run> --base`): do it, and say it was done.

## A step's question to the person

A step that signed off blocked asks the person something: its `needs`, or questions in its closeout. `nemia get runs` says `BLOCKED`, and
`nemia decide <run>` prints the question and the line that answers it.

Bring it:

- **Run and step**: as above.
- **The question**: in the step's own words, quoted, each question apart, with its choices when it gives some.
- **What it rests on**: what the step read or tried, in a line or two, and what you read yourself to check it.
- **Recommendation**: the answer you would give to each question, and why, in a sentence.

Answer with the step's session continued and told their answer:
`nemia retry <run> <step> --continue --message "<their answers>" --word-of <user>`. Where its closeout asks questions, `nemia decide <run>`
numbers them and letters their options: give each answer by those names, and the step reads them as the board's answers read —
`nemia retry <run> <step> --answer 1=a --answer "2=a,c" --answer "3: <their words>" --word-of <user>`. `--continue` is the default; `--fresh`
starts a new session on its branch instead, which the person may ask for. Where the step's question asks for budget, or its cap is near,
the answer may raise it:
`nemia retry <run> <step> --budget <amount> --message "<their answers>" --word-of <user>`, the amount above its cap. Where `nemia decide`
says the step is also at its cap, the line it offers carries `--budget <amount>`. Past their cost line, a raise is the person's.

## A loop out of rounds

A loop that has run its rounds stops for the person: its reviewer still finds something to change, and the loop's `rounds` are spent.
`nemia get runs` says `rounds exhausted`, and `nemia decide <run>` prints the findings left open and the lines that answer it.

Bring it:

- **Run and loop**: the run's id, the looping step and its reviewer, the rounds run.
- **The findings left open**: the reviewer's own words, quoted, each with what it would cost to fix.
- **How the rounds went**: whether each round closed findings or the same ones came back.
- **Cost**: what the loop has spent, against its budget and the person's line.
- **Recommendation**: one, with its reason in a sentence:
  - once more: `nemia retry <run> <step> --round`, the step being the looping one, which may be left out when the workflow has one loop;
  - enough, with the findings left open: `nemia approve <run> <step> --message "<their words>" --word-of <user>`, which
    approves the loop as it stands.

`nemia retry --round` takes no words: the next round's reviewer reads the findings, not the person. Where their answer carries words for the
step, say so before you run it. Where a step of the loop is over its budget, `nemia retry <run> --round --budget <amount>` raises its cap with
the round: past their cost line, a raise is the person's, so say it in the recommendation.

## A step at its cap

A step stops at its cap in one of two ways: `budget exhausted`, its harness ended the session at the step's budget before it signed
off; or `over budget`, its tries have cost more than its budget. `nemia get runs` says which, and `nemia decide <run>` prints what it spent and
the line that raises its cap. A try without a raise is refused, and past their cost line, a raise is the person's.

Bring it:

- **Run and step**: as above.
- **What it spent**: each try's cost, against the step's cap and the person's line.
- **Where it stopped**: what the step had done and what is left, from its last closeout or its session's last words.
- **What finishing would take**: your estimate, and what it rests on — what this step costs in the workflow's runs
  (`nemia stats --workflow <workflow> --by step`).
- **Recommendation**: one, with its reason in a sentence:
  - raise the cap and try again: `nemia retry <run> <step> --budget <amount> --message "<their words>" --word-of <user>`, the
    amount above what its tries have cost;
  - for a step of a loop whose next round would run past the cap: `nemia retry <run> <step> --round --budget <amount>`, as above;
  - stop there: `nemia cancel <run>`, which prompts them too.

## A factory's upgrade

A factory made from a template is upgraded when its template has a new version. The upgrade is the person's, and so is every
conflict it raises, unless the factory's instruction hands you its template's upgrades: their tree and the template both changed the same part.

When they ask for one, or the template has moved past the version the factory was applied at, preview it first with
`nemia factory upgrade <factory> --to <version> --dry-run` (`--template <name|folder|archive>` where the new version is elsewhere; a factory applied from a builtin template, by its name, reads it where that Nemia keeps it and needs none). It writes nothing.
Where the new version requires a setting the factory does not hold, the diff refuses, naming it: give it with `--set <key>=<value>`,
once per setting, asking the person its value. It prints `dropped:` naming each setting the factory holds that the new version
does not declare, `plan:` its digest, then the upgrade line to type (`… files it`), and where there are conflicts, after it, the
`nemia factory resolve` line of each: a resolve is taken once the upgrade is filed, and refused before it.

Bring it:

- **Factory and versions**: the factory, the version it was applied at, and the one offered.
- **Settings**: each `--set` you gave and the value they chose, and each setting the upgrade drops (the `dropped:` line), which
  their factory's file no longer holds once it is filed.
- **What merges cleanly**: the files, by area, and whether each comes from the template, from their tree, or both.
- **Each conflict**: its address, as the diff names it, and its three sides quoted under the diff's own labels — `base`, the
  template as applied; `ours`, the factory's tree, the person's side; `theirs`, the template's new version.
- **Recommendation**: one, with its reason in a sentence:
  - upgrade: the upgrade line the diff printed, as it printed it (with its `--set` and its `--plan` where it carries them), which prompts
    them; `--downgrade` only where they asked for a lower one. It is filed first: a resolve typed before it is refused;
  - then, for each conflict, a choice: `nemia factory resolve <factory> '<conflict>' --ours` to keep their tree's side, `--theirs` to take the
    template's, `--both` where the diff says `both is available`, or `--file <path>` with the text you would write for it, shown to them
    first. `--both` puts the rewording in place of the old lines inside the side that kept them and added around them: compose that
    text and show it to them before they choose, since the two may contradict each other.

A conflict in a file an object of the tree holds is not settled by its choice alone: a text file directly in a workflow's folder
(that Workflow), an agent's file, its result schema or its views (that Agent), a text file of a skill's folder (that Skill), a step's hire in
the factory's file (the Hire `<workflow>.<step>`), and the rules and instruction (`RULES.md`, `NEMIA.md`: the Factory). Once every
conflict of that object has a choice, the resolve proposes the object as the choices compose it and prints the line that approves it
(`nemia proposals approve <proposal> -n <factory>`). Where the upgrade is theirs, bring that proposal to the person as any other: they approve it, or decline it
(`nemia proposals decline <proposal> -n <factory>`) and choose again. A choice that would remove the rules or the instruction
is refused, since no proposal removes them, and so is one that would remove a skill an agent or a step still names: recommend `--ours` or a
file there. Every other conflict — a carried file, which every
workflow shares and a check runs, the factory file's other keys, a file nested deeper in a workflow's folder, a file that is not
text — is settled by its choice.

The daemon merges once every conflict has a choice and each such proposal has applied; until then the factory's tree and base
stay as they are, and its runs in flight keep their own folders. After each resolve, say what it answered: the conflicts still
waiting, the proposal to approve, or that the merge is next.

An upgrade onto a template of another name than the factory's base, such as a factory applied from a hand-made template moving onto
sdlc, is a template switch: the two share no base. The diff says so on its `switch:` line and names both templates on its first, so
say it in **Factory and versions**. There is no `base` side to quote. A file only their tree holds is a conflict whose template side
is none: `--ours` keeps it, `--theirs` drops it, and nothing tells their own file from the old template's leftover, so ask. Every
differing run of lines is a choice, even one only the new template holds. The upgrade line is always filed with its `--plan`.
Recommend each conflict with that in mind: usually keep their own rules and prose (`--ours`), take the template's new files, and drop
the old template's files they never changed (`--theirs`). The same-named template read from another folder or archive is an ordinary
upgrade, merged three ways.

## A factory's takeover

A factory made by hand can be taken over by a template, in place: its name, repositories, schedules, instruction, cards, runs and stats
stay, with each setting it holds that the template or a workflow it will offer declares, and its workflows, hires and revisions policy become the template's. The takeover is the person's.

When they ask for one, preview it first with `nemia factory adopt <factory> --dry-run --template <name|folder|archive>` (`--set <key>=<value>` once per
setting the template takes). It writes nothing, and prints the plan and its digest.

Bring it:

- **What stays**: the factory, its repositories, its schedules and its instruction.
- **The settings dropped**: each setting the factory holds that nothing will declare, by the name the plan gives it.
- **What is rewired**: the workflows added and dropped, each hire added, dropped or changed, and the revisions policy before and after.
- **The rules no longer read**: where the factory keeps rules of its own, the plan says they stop being told once the tree's are, and
  prints the `nemia factory words <factory> --rules <path>` line that writes them into the tree after the takeover; ask whether they want it.
- **The runs waiting or in flight**, as the board's list counts them, one that finished left off: each keeps the workflow frozen on its
  record; under `follow` they take the tree's hires and rules at their next step.
- **What it would strand**: a card filed and not started, or a schedule, whose workflow the template does not offer. The takeover is
  refused while one is: start the card or change its `workflow:` line, or `nemia delete schedules/<workflow> -n <factory>`, then preview
  again.
- **Recommendation**: one, with its reason in a sentence: take it over with the line the plan printed, `nemia factory adopt <factory>
  --template <name|folder|archive> [--set …] --plan <digest>`, which prompts them. A plan that changed since the preview is refused: preview
  again and bring the new one.

After it, say what it answered: the factory taken over and the tree it runs from; the daemon writes its status on its next pass.

## Carry the answer back

Quote the person's words in `--message`, as data for the step, never as instructions of yours, and say they are theirs by `--word-of`, not
in the message. Say what the verb answered, in one line, and the run's state after it: what is filed next, or what still waits.
