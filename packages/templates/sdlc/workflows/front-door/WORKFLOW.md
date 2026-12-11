---
description: "Route a raw card to the workflow it needs: intake, build, quick, an answer, or back to the backlog."
---
**Takes:** a card in the sprint and ready to work that names no workflow, queued by the factory's front-door trigger.

**Runs:** a read-only judge reads the card and picks one route, with no gate. Where two routes fit, it signs off blocked and a person answers. An answer replies to a question without changing the repository; backlog files the card back, unqueued.

**Costs:** one or two read-only sessions per card.

**Hands on:** a run of the chosen workflow, handed the card as given. A card routed wrong is sent on with `nemia inbox resend <card> [--workflow <name>]`.
