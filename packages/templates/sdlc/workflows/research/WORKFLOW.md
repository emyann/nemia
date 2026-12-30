---
description: "Gather evidence on a question before a decision: a report with a recommended decision, which a person answers."
settings:
  lightMemoryRequest:
    type: string
    description: "The memory the steps that run no test, build or typecheck ask of the machine, a Kubernetes quantity such as 1Gi, by which the daemon admits them: front-door's door and answer, intake's intake, and every step of research but measure. Each keeps its limit, the daemon's default. Read the peaks they reached (nemia stats, and a run's step page) before you set it. Empty asks the daemon's default request."
    default: 1Gi
    group: Machine
handsBack: [report]
---
**Takes:** a question whose answer is a decision, and which reading the repository alone does not settle.

**Refuses:** a question that reading answers (the door's answer), an idea still loose (intake), a change to make (build or quick).

**Runs:** a researcher frames the question, then takes four angles side by side: the repository's own code, prior art, a measure, and the case against the leading option. A last session weighs what they found and recommends. An angle that fails is named in the report, and the run goes on. No code changes.

**Costs:** up to six sessions, and one answer from a person.

**Hands on:** a report: the evidence by angle with its sources, where the angles disagree, what could not be checked, and a proposed decision. The person answers it once, at the gate of `reduce`:

- **Accept:** `nemia approve <run> reduce`. The decision is accepted, and the follow-up cards left ticked are filed.
- **Decline:** `nemia route <run> proposed-decision declined`, then `nemia approve <run> reduce`. The run ends with the decision declined, and files no card. Keep this order: approving first accepts.
- **Send back:** `nemia retry <run> reduce --message "<what to change>"`. A route given before stays: give it again to change it.

**Handing it to another run:** `nemia start "<brief>" --workflows <workflow> --from <run>`. That run is told what the report proposed, not how you answered. After a decline, open the brief with it: "The decision of research <run> was declined."
