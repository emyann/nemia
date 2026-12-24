---
kind: command
consumes: [findings]
place: git
memoryRequest: ${{ settings.approveCommandMemoryRequest }}
run: |-
  node "${WF_CARRIED_FILES:?nemia check: approve.ts is read from the frozen carried files of a run, which sets this: run this node in a run}/approve.ts" --command "${{ settings.approveCommand }}"
---
