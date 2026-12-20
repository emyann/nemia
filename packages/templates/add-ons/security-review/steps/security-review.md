---
kind: step
consumes: [change]
produces: risks
place: git
budget: 8
tally: risks, risks.severity=*
---
Read the change this run made, against its base, for what it opens to an attacker. The review after you reads the rest of it, and weighs
each risk you hand on: you send nothing back yourself.

A change comes round again when the review asks for another round. From the second round, read what changed since, and say again only a
risk that still stands.
