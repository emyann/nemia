# build

Use build for an intent that is settled but leaves a decision to make: a shape, a contract, or a choice between ways. A spec settles
that decision, and a person approves the spec before anything is built.

**Takes:** an accepted intent, from an intake run or a card that names the work.
**Refuses:** a change its card already settles, whatever its size (that is `quick`), and an idea that is still loose (that is `intake`).

**How it runs:** Seldon designs and writes the spec, and a person approves it at design's gate. Where the work is several parts, design
signs off a cut instead, and one build run starts for each part. Grace builds the spec. Agora reviews it and sends it back while a
finding is worth a round, five rounds at most. A review that passes files the landing, which merges to main with no further gate.

**Gates:** the spec only. A person who wants to read the change before it lands says so at the start (`--gate review`).

**Costs:** the most of the workflows: a typical run is about $15, and a long one about $25.

**Hands on:** the change, merged on main; or, for a cut, one build run for each part.
