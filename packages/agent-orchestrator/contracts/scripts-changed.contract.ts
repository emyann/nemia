/**
 * Which scripts beside a workflow's steps a proposal changes (agent-orchestrator, src/propose/workflow-access.ts, `scriptsChanged`): what
 * the access review says widens, each by its name. A file beside the steps is a script unless a step names it as its result schema or
 * one of its views (`output:`, `view:`, `gateView:`): those are read as data and refused where they are not. Nothing else is known of any
 * other file, which a command may run, or a script import or read, so each is a script, whatever its name ends in.
 *
 * `before` and `after` are the text files directly in the workflow's folder that are not its page or its steps, as it stands and as the
 * proposal leaves it; `named` the files the steps name as data once it is applied. A file the proposal takes away is not one it
 * changes: what ran it no longer finds it.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { WorkflowFile } from 'objects';

/** Whether `files` hold `file` as it is, under its name and with its text. */
const held = (files: readonly WorkflowFile[], file: WorkflowFile) => files.some((one) => one.path === file.path && one.text === file.text);

const scriptsChangedSpec = spec<(before: readonly WorkflowFile[], after: readonly WorkflowFile[], named: readonly string[]) => readonly string[]>(
  {
    ensures: {
      everyChangeIsNamed: {
        description: 'A file added or rewritten beside the steps is named, unless a step names it as its schema or a view',
        condition: ({ input: [before, after, named], output }) =>
          after.every((file) => held(before, file) || named.includes(file.path) || output.includes(file.path)),
      },
      dataIsNeverNamed: {
        description: 'A file a step names as its schema or a view is never named, whatever its text became',
        condition: ({ input: [, , named], output }) => output.every((path) => !named.includes(path)),
      },
      onlyWhatChangedIsNamed: {
        description: 'A file is named only where the proposal leaves it there with a text it did not have: never one kept, never one removed',
        condition: ({ input: [before, after], output }) =>
          output.every((path) => after.some((file) => file.path === path && !held(before, file))),
      },
    },
  },
);

/** `scriptsChanged`'s type, which the code takes: it then imports nothing of tsverify. */
export type ScriptsChangedOf = Implementation<typeof scriptsChangedSpec>;
