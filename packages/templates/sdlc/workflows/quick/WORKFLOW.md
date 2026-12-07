# quick

Use quick when the card settles the change: it says what to change and leaves no decision, with no taste call, no name to pick and no
choice between behaviours. Its size does not matter; the review reads every line of it.

**Takes:** a change a card settles, or an intent from an intake run that needs no design.
**Refuses:** a change that leaves a decision to make (that is `build`, with a spec a person approves), and an idea still loose (that is
`intake`). The build step signs off blocked on a decision the card does not give, and never makes it.

**How it runs:** Grace plans and builds the change in one session. Agora reads it as a second engineer would. A review that passes files
the landing, which merges to main with no further gate.

**Gates:** none by default. A person who wants to read the change before it lands says so at the start (`--gate review`).

**Costs:** less than build, since there is no design step and no spec to approve.

**Hands on:** the change, merged on main.
