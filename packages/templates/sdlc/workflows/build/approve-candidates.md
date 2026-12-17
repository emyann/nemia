---
kind: command
consumes: [findings]
place: git
memoryRequest: ${{ settings.lightMemoryRequest }}
run: |-
  node "${WF_CARRIED_FILES:?nemia check: approve.ts is read from the frozen carried files of a run, which sets this: run this node in a run}/approve.ts" --github ${{ settings.github }} --command "${{ settings.approveCommand }}"
---

