---
kind: command
place: git
memoryRequest: 64Mi
run: "true"
gate:
  role: file-approver
  files:
    paths: "${{ settings.acceptPaths }}"
    changes: "modified removed ${{ case(settings.acceptAdded, 'added', '') }}"
---
