---
description: Read what every step of the factory is told, find what contradicts or is no longer true, and list each correction for a person to answer.
settings:
  lightMemoryRequest:
    type: string
    description: "The memory the session of the review's step asks of the machine, a Kubernetes quantity such as 1Gi, by which the daemon admits it. The session keeps its limit, the daemon's default. Empty asks the daemon's default request."
    default: 1Gi
    group: Machine
---
Nemia ships this workflow, and every new factory lists it from the start. Take it off the factory's `workflows` list (`nemia edit factories/<factory>`) and a start of it is refused.

**Takes:** no card; started on demand. Worth a run after a template's upgrade or a change to an agent, a step or the rules. To run it on a schedule, add one with `nemia schedule`. A brief that names workflows, steps or agents narrows it to them.

**Runs:** the instructions reviewer reads each step as its agent meets it: the agent's instructions, the factory's rules, the step's own words, its skills, its fence and its checks. It looks for texts that contradict each other, that say what is no longer so, that ask for what the fence refuses, or that repeat a rule kept elsewhere, and lists the corrected text as changes, one per workflow, agent or skill it corrects. A person answers each at the gate, yes or no, and a yes applies it through the proposal machinery. Where it cannot tell which of two texts the person means, it asks. A change declined at an earlier review is not proposed again unless its evidence changed, and the report counts those left out. Nemia's own workflows are not read.

**Costs:** one session, not measured yet.

**Hands on:** a report and the corrections, each a change a person answers at the gate; a yes applies it as a proposal in this factory, undoable like any other. The reviewer changes nothing itself, files no card and starts no run. A factory made from no template has no tree a proposal writes, so its corrections are in the report alone.
