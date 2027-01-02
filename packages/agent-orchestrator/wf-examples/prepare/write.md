---
kind: step
place: folder
agent: writer
after: prepare
---
Say what each file is.

`files.txt` lists the files this run was given, and `given/inputs` holds them. Read each one, then write `GUIDE.md`: a line for each file,
in the order of the list, with its name and what it holds. Name `GUIDE.md` in your artifacts.
