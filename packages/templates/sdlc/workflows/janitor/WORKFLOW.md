# janitor

Use janitor on demand, to look back at how the factory's work went and say what to correct.

**Takes:** a request to review the period since the last janitor run.
**Refuses:** nothing is started from a card; it is run by a person.

**How it runs:** Argus reads the factory's stats since the janitor's last run, against the same length of time before it, and writes a
short report. He proposes one correction per card: an allow or a deny by name, a line in an agent's body or a skill, or a refusal kept on
purpose, each with the numbers behind it. He may suggest a skill to write or one to retire, and he reads each card in play against the
repository, saying it is done, replaced, stale or standing. He proposes and changes no card himself.

**Gates:** a person reads the report at his gate. Once they approve it, the run files the correction cards and removes the cards done or
replaced.

**Costs:** one reading session over the stats, with the report's numbers checked.

**Hands on:** the report, correction cards in the inbox, and the inbox cleaned.
