---
name: implement-a-change
description: "Build a change from its spec in this repository: tests first where a rule is claimed, small commits, the tests of what changed green for the right reason, and each review finding answered in the next round. For a step that writes the code."
---

# Implement a change

1. **Read the spec** (handed to you in your brief) and the `CLAUDE.md` of each package it touches. If main moved since your branch
   was cut, merge it in first. Build each change where the spec places it (its `where`); one that cannot live there is a wrong spec.
2. **Prove before you build** where the spec claims a rule: write the test that makes it refuse, see it fail, then make it pass.
   Where the spec names the layer that proves a rule, prove it there and nowhere else: one fact restated at every level is three
   tests to change for it. Assert the fact a refusal carries (that it refused, its kind, its exit code), never its sentence. A new
   step of a story is a checkpoint of its scenario, and a new input of a function a row of its table: a focused test of its own is
   for what no story reaches.
   **Before you write a test of one of these kinds, read its entry in `traps.md`, beside this skill**, and only then: a guard; a
   rule about order or names; a time or a wait; a failure that shows only under load; a test that depends on the environment; a
   test that reads source text; a field moved to another key or added to a returned type; a value that comes from outside (a file,
   a page, JSON, a child process); a stand-in for the real thing.
3. **Remove what the change makes dead**: what the spec names as replaced or left unused, and what your change makes unused as you go
   — the old path, the alias, the fallback, the flag, and the tests and docs of the behaviour it takes away. Search the repository for
   each before it goes: what another package, app or template still reaches is not dead. Keep a compatibility path only where the
   spec gives its reason.
4. **Work in small commits** with plain messages, as you go; the run commits only what you leave, in one commit under your step's name.
   Read a file with Read, search with Grep and Glob, and change one with Edit or Write. Never `python3`, `sed`, `grep`, `cat` or
   `head` in Bash: your step refuses them.
5. **Check what you changed**: its test files, the tests that read a doc, skill or workflow file you touched, and the packages you
   touched where a file alone does not say enough, each as the repository's instructions say how; then the checks the repository's
   instructions say a session runs whole. Never more than they say: where your step has a check, it runs the rest outside your
   session, and a failing test you did not run comes back as its refusal, answered in the next try. Green is the floor, not the bar.
   Run every command from the workspace's root, never after a `cd`: the repository's static check (the one command its instructions
   name for the format, the lint and the types) from the root, and a package's compiler alone, where you measure one, with the
   package's folder given to it as its project. A `cd`, other than the one into your workspace in a call of its own, is refused.
   You run as a job, and a turn you end is your last: run each long command in the foreground, where one call may take 10 minutes,
   or with `run_in_background`, and wait for it before you sign off. Never wrap a command in `timeout` or `( … )`: your step refuses
   both. Stop only what you started, by the pid you kept (`$!`, then `kill <pid>`); never `pkill` or `killall`, since other runs share
   this machine.
6. **Never make it pass by weakening it**: a test loosened, a limit's ceiling raised, a check skipped. Cut the function; lower the
   ceiling of a file you shrank.
7. **Answer the review**, from the second round: for each finding, fix it, or say in `replies` why not (`won't fix`, and the reason). A
   finding you cannot answer honestly is a reason to sign off `blocked`, saying what you need.

When the spec is wrong — it names what is not there, or asks what a rule refuses — do not build around it: sign off `blocked` and say so.
