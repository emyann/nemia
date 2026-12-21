---
kind: step
agent: themis
place: ${{ case(factory.repository, 'git', 'folder') }}
gate: true
produces: review
memoryRequest: ${{ settings.lightMemoryRequest }}
---
Review what the steps of this factory are told, and list each correction in `changes`, which a person answers at the gate.

`<factory>` is the factory this run is in: the `namespace` that `nemia get runs/<run> -o json` serves the run in. Read it alone, and list corrections to it alone.

Gather the texts first, from your workspace:

```
node "$WF_WORKFLOW_FILES/told.ts" --factory <factory> --out "$WF_STEP_FILES/told"
```

It writes each text once, names the files, and lists leads: what a script can see that may be wrong. Then read and judge as your skill says.
