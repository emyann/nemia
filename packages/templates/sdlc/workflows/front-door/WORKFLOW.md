# front-door

Use front-door only as the entry for a raw card: a card filed with no workflow named, which the factory's trigger queues here once it is
planned for the sprint and ready to work. A card that names its workflow never comes here.

**Takes:** any raw card in the sprint that is ready to work.
**Refuses:** nothing by itself; it chooses a route and changes nothing.

**How it runs:** Iris reads the card and the repository as a read-only judge and chooses one route, with a reason the routed run carries:
`intake` for a loose idea, `build` for a settled intent that leaves a decision, `quick` for a change the card settles, an answer for a
question that asks for no change, or the backlog for a card too thin to route. Where she cannot tell between two routes, she signs off
blocked with the question, and a person answers.

**Gates:** none. The route is taken as chosen.

**Costs:** one short read-only session.

**Hands on:** a started run of the chosen workflow, briefed by the card; or an answer; or the card, back in the backlog.
