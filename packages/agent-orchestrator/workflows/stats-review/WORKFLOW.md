---
description: Read how the factory's work went and propose corrections as cards, which a person approves.
settings:
  lightMemoryRequest:
    type: string
    description: "The memory the session of the review's step asks of the machine, a Kubernetes quantity such as 1Gi, by which the daemon admits it. The session keeps its limit, the daemon's default. Read the peaks it reached (nemia stats, and a run's step page) before you set it. Empty asks the daemon's default request."
    default: 1Gi
    group: Machine
  skillSignRuns:
    type: string
    description: "How many runs a sign must come back in before the review suggests a new skill on it: a refused call, a review finding's rule, or a topic a session worked out. One run can be an accident. Read by the review's check, which refuses a new-skill card whose signs none came back in that many runs of its skill window."
    default: "3"
    group: Stats review
  skillWindowDays:
    type: string
    description: "How many days, ending on the review's period's last day, its skill cards read: a skill is suggested for retiring only where no step loaded it in these days, and a new skill only on signs seen in them. Read by the review's check, which refuses a closeout whose skill window is not this long."
    default: "30"
    group: Stats review
  keptSkills:
    type: string
    description: "The skills a person chose to keep, apart by spaces, by their bare names: the review's check refuses a retire-skill card for any of them. Each retire card says how to add one: nemia edit factories/<factory>, and under spec.settings write keptSkills with the names, old and new. Empty (the default) keeps none."
    default: ""
    group: Stats review
---
Nemia ships this workflow, and every new factory lists it from the start. Take it off the factory's `workflows` list (`nemia edit factories/<factory>`) and a start of it is refused.

**Takes:** no card; started on demand. To run it on a schedule, add one with `nemia schedule`.

**Runs:** the stats reviewer reads `nemia stats` of this factory since its last review against the period before, writes a short report, and proposes one correction per card: an allow or a deny, a line in an agent or a skill, a skill to write or retire. A person approves the report at its gate, and may decline any change it lists; then one node carries out the changes they left: it files the cards, each labelled as the factory's own `requiredLabels` and `labelValues` ask (a factory that sets neither gets cards with no labels). Where the factory has a repository, the reviewer also says of each card in play whether it is done, replaced, stale or standing, and the node removes the cards judged done or replaced and amends the stale ones, each skipping a card written or started since. Where it has none, the review does the stats alone and grooms nothing. A change declined at an earlier review is not proposed again unless its evidence changed, and the report counts those left out.

**Costs:** one session of about $9.60 a try, about $19 a run, and one person's read. Measured on 4 runs (8 tries) of the nemia factory, 12 November to 12 December 2026.

**Hands on:** cards in this factory's inbox, unstarted; it starts no run.
