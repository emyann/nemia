/**
 * A step file read (`parseWorkflow`) and written (`renderStep`), as tables: each key read, and refused blank, twice or with a word it
 * does not take; the list entries of `tools:`, `disallowedTools:` and `allowedTools:`; the former names a file may still say; what
 * `renderStep` writes and refuses; and the frontmatter's own syntax. A refusal is a `WorkflowError` with exit 2, opening on the step
 * it is about and naming the line and its fix; its sentence is the code's to word. Reading a folder from disk is `test/workflow.test.ts`.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { CLAUDE_PERMISSION_MODES, CODEX_SANDBOXES } from 'agent-runtime';
import {
  asNamed,
  DEFAULT_ROUNDS,
  harnessPromptNamed,
  isFolderTeam,
  parseAgent,
  parseFolder,
  parseWorkflow,
  renderAgent,
  renderStep,
  splitFrontmatter,
  NODE_KEYS,
  WorkflowError,
  type StepDraft,
  type NodeKey,
  type StepSpec,
} from '../workflow.ts';
import { readsMounts } from '../filed/filed.ts';
import { FILED_AS } from '../keys/filed-as.ts';
import { readFrontmatter } from '../frontmatter/frontmatter.ts';

/** `lines` with `place: git` before them, unless they say a place already, as every step file must. */
const placed = (lines: string) => (/^(place:|workspace: folder)/m.test(lines) ? lines : `place: git\n${lines}`);

/** A step with this frontmatter and a body, with `place: git` unless it says a place (`placed`), as a folder hands it to the parser. */
const fm = (name: string, lines: string) => parseWorkflow(name, `---\nkind: step\n${placed(lines)}\n---\nDo the work.\n`);

/** A strict output schema declaring `findings` and `again`, as a looping step's is. */
const LOOPING = {
  type: 'object',
  properties: {
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: { file: { type: 'string' }, line: { type: ['integer', 'null'] }, what: { type: 'string' } },
        required: ['file', 'line', 'what'],
        additionalProperties: false,
      },
    },
    again: { type: 'boolean' },
  },
  required: ['findings', 'again'],
  additionalProperties: false,
};
const readLooping = (file: string) => (file === 'review.schema.json' ? JSON.stringify(LOOPING) : undefined);

/** A row: what it does; a refusal's causes are `CAUSES`' entry of its name. */
type Row = { row: string; run: () => unknown };

/** What each refusal row carries: the reason, and the key it is about where it is one, of each of its causes. */
const CAUSES: Record<string, [reason: string, field?: string][]> = {
  'REFUSED: a step with nothing to say': [['FieldValueRequired', 'body']],
  'REFUSED: a key no step has, with the keys it has': [['FieldValueNotSupported', 'colour']],
  'REFUSED: input:, which consumes: replaces': [['FieldValueNotSupported', 'input']],
  'REFUSED: a produces: that is not one name': [['FieldValueInvalid', 'produces']],
  'REFUSED: a consumes: that names a field': [['FieldValueInvalid', 'consumes']],
  'REFUSED: a key in another case': [['FieldValueNotSupported', 'Harness']],
  'REFUSED: a key of the prototype': [['FieldValueNotSupported', 'constructor']],
  "REFUSED: the agent's own line": [['FieldValueNotSupported', 'role']],
  'REFUSED: `afer`, which would make a root': [['FieldValueNotSupported', 'afer']],
  'REFUSED: guide': [['FieldValueNotSupported', 'guide']],
  'REFUSED: maxAttempts: 1': [['FieldValueNotSupported', 'maxAttempts']],
  'REFUSED: maxAttempts: 2': [['FieldValueNotSupported', 'maxAttempts']],
  'REFUSED: background: true': [['FieldValueNotSupported', 'background']],
  'REFUSED: background: false': [['FieldValueNotSupported', 'background']],
  'REFUSED: a key set twice': [['FieldValueDuplicate', 'harness']],
  'REFUSED: after set twice, saying how to list': [['FieldValueDuplicate', 'after']],
  'REFUSED: a key with no value': [['FieldValueRequired', 'model']],
  'REFUSED: check: a flow list, the shell the former line form wrote, at its line, with the YAML to write': [['FieldValueInvalid']],
  'REFUSED: check: blank': [['FieldValueRequired', 'check']],
  'REFUSED: check: only spaces': [['FieldValueRequired', 'check']],
  'REFUSED: check: none, which runs as a command': [['FieldValueInvalid', 'check']],
  'REFUSED: check: "", YAML\'s empty text': [['FieldValueRequired', 'check']],
  "REFUSED: check: '', YAML's empty text": [['FieldValueRequired', 'check']],
  'REFUSED: check: a list on a key of one value': [['FieldValueInvalid', 'check']],
  'REFUSED: check: twice': [['FieldValueDuplicate', 'check']],
  'REFUSED: retries: -1': [['FieldValueInvalid', 'retries']],
  'REFUSED: retries: 1.5': [['FieldValueInvalid', 'retries']],
  'REFUSED: retries: once': [['FieldValueInvalid', 'retries']],
  'REFUSED: deadlineSeconds: 5m, with the seconds': [['FieldValueInvalid', 'deadlineSeconds']],
  'REFUSED: deadlineSeconds: 2h, with the seconds': [['FieldValueInvalid', 'deadlineSeconds']],
  'REFUSED: deadlineSeconds: 0': [['FieldValueInvalid', 'deadlineSeconds']],
  'REFUSED: deadlineSeconds: -5': [['FieldValueInvalid', 'deadlineSeconds']],
  'REFUSED: deadlineSeconds: 1.5': [['FieldValueInvalid', 'deadlineSeconds']],
  'REFUSED: deadlineSeconds: 9e2': [['FieldValueInvalid', 'deadlineSeconds']],
  'REFUSED: deadlineSeconds: NaN': [['FieldValueInvalid', 'deadlineSeconds']],
  'REFUSED: deadlineSeconds: Infinity': [['FieldValueInvalid', 'deadlineSeconds']],
  'REFUSED: deadlineSeconds: ninety': [['FieldValueInvalid', 'deadlineSeconds']],
  'REFUSED: deadlineSeconds: 0x10': [['FieldValueInvalid', 'deadlineSeconds']],
  "REFUSED: memory: user, Claude Code's subagent memory": [['FieldValueInvalid', 'memory']],
  "REFUSED: memory: project, Claude Code's subagent memory": [['FieldValueInvalid', 'memory']],
  "REFUSED: memory: local, Claude Code's subagent memory": [['FieldValueInvalid', 'memory']],
  'REFUSED: memory: 8 GB, which the runtime does not read': [['FieldValueInvalid', 'memory']],
  'REFUSED: memory: 8gb, which the runtime does not read': [['FieldValueInvalid', 'memory']],
  'REFUSED: memory: 129e6, which the runtime does not read': [['FieldValueInvalid', 'memory']],
  'REFUSED: memory: 100m, which the runtime does not read': [['FieldValueInvalid', 'memory']],
  'REFUSED: memory: 1.5Gi, which the runtime does not read': [['FieldValueInvalid', 'memory']],
  'REFUSED: memory: 0, which the runtime does not read': [['FieldValueInvalid', 'memory']],
  'REFUSED: memory: lots, which the runtime does not read': [['FieldValueInvalid', 'memory']],
  'REFUSED: checkMemory: lots, which the runtime does not read': [['FieldValueInvalid', 'checkMemory']],
  'REFUSED: checkMemory: 0, which the runtime does not read': [['FieldValueInvalid', 'checkMemory']],
  'REFUSED: checkMemory: 1.5Gi, which the runtime does not read': [['FieldValueInvalid', 'checkMemory']],
  'REFUSED: checkMemory: 100m, which the runtime does not read': [['FieldValueInvalid', 'checkMemory']],
  'REFUSED: checkMemory: with no check to ask it for': [['FieldValueInvalid', 'checkMemory']],
  'REFUSED: memoryRequest: 1 GB, which the runtime does not read': [['FieldValueInvalid', 'memoryRequest']],
  'REFUSED: memoryRequest: lots, which the runtime does not read': [['FieldValueInvalid', 'memoryRequest']],
  'REFUSED: memoryRequest: 0, which the runtime does not read': [['FieldValueInvalid', 'memoryRequest']],
  'REFUSED: memoryRequest: 1.5Gi, which the runtime does not read': [['FieldValueInvalid', 'memoryRequest']],
  'REFUSED: memoryRequest: 100m, which the runtime does not read': [['FieldValueInvalid', 'memoryRequest']],
  'REFUSED: memoryRequest: above its own memory:': [['FieldValueInvalid', 'memoryRequest']],
  'REFUSED: budget: 0': [['FieldValueInvalid', 'budget']],
  'REFUSED: budget: 0.00': [['FieldValueInvalid', 'budget']],
  'REFUSED: budget: -1': [['FieldValueInvalid', 'budget']],
  'REFUSED: budget: -2.50': [['FieldValueInvalid', 'budget']],
  'REFUSED: budget: five': [['FieldValueInvalid', 'budget']],
  'REFUSED: budget: lots': [['FieldValueInvalid', 'budget']],
  'REFUSED: budget: 1e3': [['FieldValueInvalid', 'budget']],
  'REFUSED: budget: .5': [['FieldValueInvalid', 'budget']],
  'REFUSED: budget: 2.': [['FieldValueInvalid', 'budget']],
  'REFUSED: budget: Infinity': [['FieldValueInvalid', 'budget']],
  'REFUSED: budget: NaN': [['FieldValueInvalid', 'budget']],
  'REFUSED: budget: 5 5': [['FieldValueInvalid', 'budget']],
  'REFUSED: budget: $5, a unit': [['FieldValueInvalid', 'budget']],
  'REFUSED: budget: 2.50 USD, a unit': [['FieldValueInvalid', 'budget']],
  'REFUSED: budget: blank': [['FieldValueRequired', 'budget']],
  'REFUSED: budget: only spaces': [['FieldValueRequired', 'budget']],
  'REFUSED: harness: a word that is none': [['FieldValueNotSupported', 'harness']],
  "REFUSED: harness: check, the run's own": [['FieldValueInvalid', 'harness']],
  'REFUSED: harness: in another case': [['FieldValueNotSupported', 'harness']],
  'REFUSED: harness: the retired one': [['FieldValueNotSupported', 'harness']],
  'REFUSED: context: lots': [['FieldValueInvalid', 'context']],
  'REFUSED: context: 200 k': [['FieldValueInvalid', 'context']],
  'REFUSED: context: 1.5M': [['FieldValueInvalid', 'context']],
  'REFUSED: context: 200,000': [['FieldValueInvalid', 'context']],
  'REFUSED: context: 0': [['FieldValueInvalid', 'context']],
  'REFUSED: context: -1': [['FieldValueInvalid', 'context']],
  'REFUSED: context: 200kb': [['FieldValueInvalid', 'context']],
  'REFUSED: context: 0k': [['FieldValueInvalid', 'context']],
  'REFUSED: context: blank': [['FieldValueRequired', 'context']],
  'REFUSED: sandbox: read-only on claude, the default harness': [['FieldValueInvalid', 'sandbox']],
  'REFUSED: sandbox: workspace-write on claude, the default harness': [['FieldValueInvalid', 'sandbox']],
  'REFUSED: sandbox: danger-full-access on claude, the default harness': [['FieldValueInvalid', 'sandbox']],
  'REFUSED: sandbox: read-only on claude': [['FieldValueInvalid', 'sandbox']],
  'REFUSED: sandbox: workspace-write on claude': [['FieldValueInvalid', 'sandbox']],
  'REFUSED: sandbox: danger-full-access on claude': [['FieldValueInvalid', 'sandbox']],
  'REFUSED: gate: false': [['FieldValueInvalid', 'gate']],
  'REFUSED: gate: yes': [['FieldValueInvalid', 'gate']],
  'REFUSED: gate: True': [['FieldValueInvalid', 'gate']],
  'REFUSED: gate: plan': [['FieldValueInvalid', 'gate']],
  'REFUSED: gate: 1': [['FieldValueInvalid', 'gate']],
  'REFUSED: gate: a role with no name': [['FieldValueInvalid', 'gate']],
  'REFUSED: gate: a role beside another key': [['FieldValueNotSupported', 'gate']],
  'REFUSED: gate: an empty map': [['FieldValueInvalid', 'gate']],
  'REFUSED: gate: files with an unknown key': [['FieldValueNotSupported', 'gate']],
  'REFUSED: gate: files with an unknown change': [['FieldValueInvalid', 'gate']],
  'REFUSED: gate: files with no changes': [['FieldValueInvalid', 'gate']],
  'REFUSED: gate: files that are no map': [['FieldValueInvalid', 'gate']],
  'REFUSED: gate: blank': [['FieldValueRequired', 'gate']],
  'REFUSED: gate: twice': [['FieldValueDuplicate', 'gate']],
  'REFUSED: workspace: base': [['FieldValueNotSupported', 'workspace']],
  'REFUSED: workspace: main': [['FieldValueNotSupported', 'workspace']],
  'REFUSED: workspace: worktree': [['FieldValueNotSupported', 'workspace']],
  'REFUSED: place: Folder': [['FieldValueNotSupported', 'place']],
  'REFUSED: place: folders': [['FieldValueNotSupported', 'place']],
  'REFUSED: place: cloud': [['FieldValueNotSupported', 'place']],
  'REFUSED: place: none in the frontmatter': [['FieldValueRequired', 'place']],
  'REFUSED: place: none, a bare body': [['FieldValueRequired', 'place']],
  'REFUSED: place: none, which an agent cannot give': [['FieldValueRequired', 'place']],
  'REFUSED: place: none, which a hired agent cannot give': [['FieldValueRequired', 'place']],
  'REFUSED: place: none, beside a step that says one — for the missing line': [['FieldValueRequired', 'steps[review].place']],
  'REFUSED: place: on an agent, which is wiring': [['FieldValueNotSupported', 'place']],
  'REFUSED: slot: None': [['FieldValueInvalid', 'slot']],
  'REFUSED: slot: false': [['FieldValueInvalid', 'slot']],
  'REFUSED: slot: 0': [['FieldValueInvalid', 'slot']],
  'REFUSED: slot: off': [['FieldValueInvalid', 'slot']],
  'REFUSED: slot: one': [['FieldValueInvalid', 'slot']],
  'REFUSED: slot: true': [['FieldValueInvalid', 'slot']],
  'REFUSED: slot: blank': [['FieldValueRequired', 'slot']],
  'REFUSED: slot: twice': [['FieldValueDuplicate', 'slot']],
  'REFUSED: remote: yes': [['FieldValueInvalid', 'remote']],
  'REFUSED: remote: no': [['FieldValueInvalid', 'remote']],
  'REFUSED: remote: on': [['FieldValueInvalid', 'remote']],
  'REFUSED: remote: True': [['FieldValueInvalid', 'remote']],
  'REFUSED: remote: 1': [['FieldValueInvalid', 'remote']],
  'REFUSED: remote: claude': [['FieldValueInvalid', 'remote']],
  'REFUSED: remote: blank': [['FieldValueRequired', 'remote']],
  'REFUSED: remote: twice': [['FieldValueDuplicate', 'remote']],
  'REFUSED: tracing: maybe': [['FieldValueInvalid', 'tracing']],
  'REFUSED: tracing: twice': [['FieldValueDuplicate', 'tracing']],
  'REFUSED: tracing: false on codex, which has none': [['FieldValueInvalid', 'tracing']],
  'REFUSED: codeMode: yes': [['FieldValueInvalid', 'codeMode']],
  'REFUSED: codeMode: on': [['FieldValueInvalid', 'codeMode']],
  'REFUSED: codeMode: True': [['FieldValueInvalid', 'codeMode']],
  'REFUSED: codeMode: twice': [['FieldValueDuplicate', 'codeMode']],
  'REFUSED: denials: true': [['FieldValueInvalid', 'denials']],
  'REFUSED: denials: stop': [['FieldValueInvalid', 'denials']],
  'REFUSED: denials: Fail': [['FieldValueInvalid', 'denials']],
  'REFUSED: denials: record': [['FieldValueInvalid', 'denials']],
  'REFUSED: denials: blank': [['FieldValueRequired', 'denials']],
  'REFUSED: denials: twice': [['FieldValueDuplicate', 'denials']],
  'REFUSED: denials: on codex': [['FieldValueInvalid', 'denials']],
  'REFUSED: reads: runs': [['FieldValueNotSupported', 'reads']],
  'REFUSED: reads: /home/me/.agent-workflows/inbox': [['FieldValueNotSupported', 'reads']],
  'REFUSED: reads: cost': [['FieldValueNotSupported', 'reads']],
  'REFUSED: reads: inbox twice': [['FieldValueDuplicate', 'reads']],
  'REFUSED: reads: costs twice': [['FieldValueDuplicate', 'reads']],
  'REFUSED: reads: no name': [['FieldValueRequired', 'reads']],
  'REFUSED: reads: on a remote agent': [['FieldValueInvalid', 'reads']],
  'REFUSED: tools: blank': [['FieldValueRequired', 'tools']],
  'REFUSED: tools: only a comma': [['FieldValueRequired', 'tools']],
  'REFUSED: tools: only commas': [['FieldValueRequired', 'tools']],
  'REFUSED: tools: no commas': [['FieldValueInvalid', 'tools']],
  'REFUSED: tools: a comma inside an entry': [['FieldValueInvalid', 'tools']],
  'REFUSED: tools: an item of a YAML list holding a comma': [['FieldValueInvalid', 'tools']],
  'REFUSED: tools: a rule': [['FieldValueInvalid', 'tools']],
  'REFUSED: tools: a rule with no space': [['FieldValueInvalid', 'tools']],
  'REFUSED: tools: on codex': [['FieldValueInvalid', 'tools']],
  'REFUSED: tools: on codex, the harness after it': [['FieldValueInvalid', 'tools']],
  'REFUSED: disallowedTools: blank': [['FieldValueRequired', 'disallowedTools']],
  'REFUSED: disallowedTools: only a comma': [['FieldValueRequired', 'disallowedTools']],
  'REFUSED: disallowedTools: only commas': [['FieldValueRequired', 'disallowedTools']],
  'REFUSED: disallowedTools: a comma inside the parentheses': [['FieldValueInvalid', 'disallowedTools']],
  'REFUSED: disallowedTools: a comma in quotes inside them': [['FieldValueInvalid', 'disallowedTools']],
  'REFUSED: disallowedTools: a space outside them': [['FieldValueInvalid', 'disallowedTools']],
  'REFUSED: disallowedTools: unclosed': [['FieldValueInvalid', 'disallowedTools']],
  'REFUSED: disallowedTools: a space before them': [['FieldValueInvalid', 'disallowedTools']],
  'REFUSED: allowedTools: blank': [['FieldValueRequired', 'allowedTools']],
  'REFUSED: allowedTools: only a comma': [['FieldValueRequired', 'allowedTools']],
  'REFUSED: allowedTools: a comma inside an entry': [['FieldValueInvalid', 'allowedTools']],
  'REFUSED: allowedTools: a space outside': [['FieldValueInvalid', 'allowedTools']],
  'REFUSED: allowedTools: unclosed': [['FieldValueInvalid', 'allowedTools']],
  'REFUSED: allowedTools: a Write rule, never matched': [['FieldValueInvalid', 'allowedTools']],
  'REFUSED: allowedTools: a NotebookEdit rule, anywhere in the list': [['FieldValueInvalid', 'allowedTools']],
  'REFUSED: allowedTools: a Write rule on claude': [['FieldValueInvalid', 'allowedTools']],
  'REFUSED: disallowedTools: a Write rule, never matched': [['FieldValueInvalid', 'disallowedTools']],
  'REFUSED: disallowedTools: a NotebookEdit rule, anywhere in the list': [['FieldValueInvalid', 'disallowedTools']],
  'REFUSED: renderStep handed disallow': [['FieldValueNotSupported', 'disallow']],
  'REFUSED: renderAgent handed allow': [['FieldValueNotSupported', 'allow']],
  'REFUSED: allow beside allowedTools': [['FieldValueDuplicate', 'allowedTools']],
  'REFUSED: disallowedTools beside disallow, whichever first': [['FieldValueDuplicate', 'disallowedTools']],
  'REFUSED: allow beside allowedTools in an agent, even with one value': [['FieldValueDuplicate', 'allowedTools']],
  'REFUSED: allow twice': [['FieldValueDuplicate', 'allowedTools']],
  'REFUSED: allow: blank': [['FieldValueRequired', 'allowedTools']],
  'REFUSED: disallow: blank': [['FieldValueRequired', 'disallowedTools']],
  'REFUSED: allow: a Write rule': [['FieldValueInvalid', 'allowedTools']],
  'REFUSED: disallow: a NotebookEdit rule': [['FieldValueInvalid', 'disallowedTools']],
  'REFUSED: allow: a comma inside an entry': [['FieldValueInvalid', 'allowedTools']],
  'REFUSED: codex permissionMode: read-only beside sandbox: read-only': [['FieldValueDuplicate', 'permissionMode']],
  'REFUSED: codex permissionMode: workspace-write beside sandbox: read-only': [['FieldValueDuplicate', 'permissionMode']],
  'REFUSED: codex permissionMode: bypassPermissions beside sandbox: danger-full-access': [['FieldValueDuplicate', 'permissionMode']],
  'REFUSED: workspace: folder beside place: folder': [['FieldValueDuplicate', 'workspace']],
  'REFUSED: workspace: folder beside place: git': [['FieldValueDuplicate', 'workspace']],
  'REFUSED: a codex draft sending permissionMode: read-only': [['FieldValueNotSupported', 'permissionMode']],
  'REFUSED: a codex draft sending permissionMode: bypassPermissions': [['FieldValueNotSupported', 'permissionMode']],
  'REFUSED: a codex draft sending permissionMode: dontAsk': [['FieldValueNotSupported', 'permissionMode']],
  'REFUSED: a codex agent draft sending permissionMode: read-only': [['FieldValueNotSupported', 'permissionMode']],
  'REFUSED: a codex agent draft sending permissionMode: dontAsk': [['FieldValueNotSupported', 'permissionMode']],
  "REFUSED: a key no step has, in the parser's words — afer": [['FieldValueNotSupported', 'afer']],
  "REFUSED: a key no step has, in the parser's words — guide": [['FieldValueNotSupported', 'guide']],
  "REFUSED: a key no step has, in the parser's words — maxAttempts": [['FieldValueNotSupported', 'maxAttempts']],
  "REFUSED: a key no step has, in the parser's words — colour": [['FieldValueNotSupported', 'colour']],
  'REFUSED: a key sent as an object': [['FieldValueInvalid', 'model']],
  "REFUSED: a comma in a step's name in after": [['FieldValueNotSupported', 'after']],
  "REFUSED: a comma in a step's name in consumes": [['FieldValueNotSupported', 'consumes']],
  'REFUSED: written as given for the parser to refuse —     tools:': [['FieldValueRequired', 'tools']],
  'REFUSED: written as given for the parser to refuse — model:': [['FieldValueRequired', 'model']],
  'REFUSED: written as given for the parser to refuse — deadlineSeconds: 5m': [['FieldValueInvalid', 'deadlineSeconds']],
  'REFUSED: written as given for the parser to refuse — gate: false': [['FieldValueInvalid', 'gate']],
  'REFUSED: written as given for the parser to refuse — harness: banana': [['FieldValueNotSupported', 'harness']],
  'REFUSED: written as given for the parser to refuse —     disallowedTools: Bash(git push, git reset)': [
    ['FieldValueInvalid', 'disallowedTools'],
  ],
  'REFUSED: written as given for the parser to refuse — output:': [['FieldValueRequired', 'output']],
  'REFUSED: frontmatter that never closes': [['FieldValueInvalid']],
  'REFUSED: an empty block before a body that opens on ---': [['FieldValueInvalid']],
  'REFUSED: a line that is not key: value': [['FieldValueInvalid']],
  'REFUSED: a line with no key': [['FieldValueInvalid']],
};

/** Each row of `rows` as a subtest of `t`: a refusal read as a `WorkflowError` with exit 2 naming what it says; any other, run. */
function table(rows: readonly Row[]) {
  for (const { row, run } of rows)
    test(row, () => {
      const causes = CAUSES[row];
      if (!causes) return void run();
      assert.throws(run, (e: unknown) => {
        assert.ok(e instanceof WorkflowError, String(e));
        assert.equal(e.exitCode, 2, e.message);
        assert.deepEqual(
          e.causes.map(({ reason, field }) => (field === undefined ? [reason] : [reason, field])),
          causes,
        );
        return true;
      });
    });
}

/** A row reading step `name` with `lines`, its fields as `is` says. */
const reads = (row: string, name: string, lines: string, is: Partial<Record<keyof StepSpec, unknown>>) => ({
  row,
  run: () => {
    const w = fm(name, lines) as Record<string, unknown>;
    for (const [key, value] of Object.entries(is)) assert.deepEqual(w[key], value, key);
  },
});

/** A row refusing step `name` with `lines`, its causes `CAUSES`' entry of `row`. */
const refuses = (row: string, name: string, lines: string) => ({
  row: `REFUSED: ${row}`,
  run: () => fm(name, lines),
});

test("an edit keeps a gate's role, paths and changes that hold a setting's expression, for the load to fill, and refuses a word beside them", () => {
  const gate = {
    role: 'signer',
    files: { paths: '${{ settings.paths }}', changes: "modified removed ${{ case(settings.added, 'added', '') }}" },
  };
  const step = fm('plan', 'gate: true');
  const written = (drafted: unknown) => {
    const block = splitFrontmatter('plan', renderStep({ ...step, gate: drafted } as Parameters<typeof renderStep>[0])).block;
    return readFrontmatter('plan', block ?? '').entries.find(({ key }) => key === 'gate')?.value;
  };
  assert.deepEqual(written(gate), gate);
  const mixed = { files: { paths: ['a', '${{ settings.paths }}'], changes: ['modified'] } };
  assert.deepEqual(written(mixed), mixed);
  assert.throws(() => written({ files: { ...gate.files, changes: 'renamed' } }), WorkflowError);
});

describe('each key a step has: read as written, and refused blank, twice or with a word it does not take', () => {
  table([
    reads('frontmatter and prose: the keys, and the body whole', 'review', 'harness: codex\nafter: implement', {
      harness: 'codex',
      after: ['implement'],
      body: 'Do the work.',
    }),
    reads('a step with no key but its place: nothing set', 'only', 'harness: claude', {
      after: [],
      check: undefined,
      retries: undefined,
      tools: undefined,
      effort: undefined,
      context: undefined,
      disallowedTools: undefined,
      allowedTools: undefined,
      budget: undefined,
      gate: undefined,
      slot: undefined,
      triggerRule: undefined,
      remote: undefined,
      denials: undefined,
      reads: undefined,
      consumes: undefined,
      produces: undefined,
    }),
    {
      row: 'REFUSED: a step with nothing to say',
      run: () => parseWorkflow('empty', '---\nkind: step\nplace: git\nharness: claude\n---\n'),
    },
    refuses('a key no step has, with the keys it has', 'review', 'colour: red'),
    refuses('input:, which consumes: replaces', 'review', 'input: design'),
    refuses('a produces: that is not one name', 'review', 'produces: a.b'),
    refuses('a consumes: that names a field', 'review', 'consumes: a.b'),
    refuses('a key in another case', 'review', 'Harness: codex'),
    refuses('a key of the prototype', 'review', 'constructor: x'),
    refuses("the agent's own line", 'review', 'role: Reviewer'),
    refuses('`afer`, which would make a root', 'review', 'afer: implement'),
    refuses('guide', 'implement', 'guide: CLAUDE.md'),
    ...['1', '2'].map((v) => refuses(`maxAttempts: ${v}`, 'implement', `maxAttempts: ${v}`)),
    ...['true', 'false'].map((v) => refuses(`background: ${v}`, 'implement', `background: ${v}`)),
    {
      row: 'the retired keys are no longer keys',
      run: () =>
        assert.deepEqual(
          ['maxAttempts', 'background'].filter((k) => (NODE_KEYS as readonly string[]).includes(k)),
          [],
        ),
    },
    refuses('a key set twice', 'review', 'harness: claude\nharness: codex'),
    refuses('after set twice, saying how to list', 'integrate', 'after: docs\nafter: tests'),
    refuses('a key with no value', 'implement', 'model:'),

    reads('after: a list, trimmed', 'x', 'after: a, b ,c', { after: ['a', 'b', 'c'] }),
    reads('resume: implies after', 'respond', 'resume: implement', { resume: 'implement', after: ['implement'] }),
    reads('consumes: a list, like after', 'integrate', 'after: a, b\nconsumes: a, b', { consumes: ['a', 'b'] }),
    reads('produces: one name', 'plan', 'produces: scope', { produces: 'scope' }),

    reads(
      'check: verbatim, colons and all; retries: a count',
      'implement',
      `check: 'npm test && node -e "console.log(1 ? 2 : 3)"'\nretries: 2`,
      {
        check: 'npm test && node -e "console.log(1 ? 2 : 3)"',
        retries: 2,
      },
    ),
    {
      row: 'REFUSED: check: a flow list, the shell the former line form wrote, at its line, with the YAML to write',
      run: () => fm('implement', 'check: [ -f x ]'),
    },
    refuses('check: blank', 'implement', 'check:'),
    refuses('check: only spaces', 'implement', 'check:   '),
    refuses('check: none, which runs as a command', 'implement', 'check: none'),
    ...['""', "''"].map((none) => refuses(`check: ${none}, YAML's empty text`, 'implement', `check: ${none}`)),
    { row: 'REFUSED: check: a list on a key of one value', run: () => fm('implement', 'check:\n  - npm test') },
    refuses('check: twice', 'implement', 'check: npm test\ncheck: npm run lint'),

    reads('retries: 0, what absent means', 'x', 'retries: 0', { retries: 0 }),
    ...['-1', '1.5', 'once'].map((bad) => refuses(`retries: ${bad}`, 'x', `retries: ${bad}`)),

    reads('deadlineSeconds: a count', 'review', 'deadlineSeconds: 900', { deadlineSeconds: 900 }),
    refuses('deadlineSeconds: 5m, with the seconds', 'review', 'deadlineSeconds: 5m'),
    refuses('deadlineSeconds: 2h, with the seconds', 'review', 'deadlineSeconds: 2h'),
    ...['0', '-5', '1.5', '9e2', 'NaN', 'Infinity', 'ninety', '0x10'].map((bad) =>
      refuses(`deadlineSeconds: ${bad}`, 'review', `deadlineSeconds: ${bad}`),
    ),

    ...['4Gi', '512Mi', '8G', '1073741824'].map((q) => reads(`memory: ${q}, as written`, 'implement', `memory: ${q}`, { memory: q })),
    ...['user', 'project', 'local'].map((scope) =>
      refuses(`memory: ${scope}, Claude Code's subagent memory`, 'implement', `memory: ${scope}`),
    ),
    ...['8 GB', '8gb', '129e6', '100m', '1.5Gi', '0', 'lots'].map((bad) =>
      refuses(`memory: ${bad}, which the runtime does not read`, 'implement', `memory: ${bad}`),
    ),

    ...['256Mi', '64Mi', '1G'].map((q) =>
      reads(`checkMemory: ${q} beside a check, as written`, 'land', `check: npm test\ncheckMemory: ${q}`, { checkMemory: q }),
    ),
    reads("checkMemory: none, the daemon's default", 'land', 'check: npm test', { checkMemory: undefined }),
    ...['lots', '0', '1.5Gi', '100m'].map((bad) =>
      refuses(`checkMemory: ${bad}, which the runtime does not read`, 'land', `check: npm test\ncheckMemory: ${bad}`),
    ),
    refuses('checkMemory: with no check to ask it for', 'land', 'checkMemory: 256Mi'),

    ...['1Gi', '768Mi', '1G'].map((q) => reads(`memoryRequest: ${q}, as written`, 'intake', `memoryRequest: ${q}`, { memoryRequest: q })),
    reads('memoryRequest: at its own memory:', 'intake', 'memory: 2Gi\nmemoryRequest: 2Gi', { memoryRequest: '2Gi', memory: '2Gi' }),
    reads('memoryRequest: under its own memory:', 'intake', 'memory: 4Gi\nmemoryRequest: 1Gi', { memoryRequest: '1Gi', memory: '4Gi' }),
    reads("memoryRequest: none, the daemon's default", 'intake', 'memory: 4Gi', { memoryRequest: undefined }),
    ...['1 GB', 'lots', '0', '1.5Gi', '100m'].map((bad) =>
      refuses(`memoryRequest: ${bad}, which the runtime does not read`, 'intake', `memoryRequest: ${bad}`),
    ),
    refuses('memoryRequest: above its own memory:', 'intake', 'memory: 2Gi\nmemoryRequest: 4Gi'),

    ...(
      [
        ['5', 5],
        ['2.50', 2.5],
        ['0.25', 0.25],
      ] as const
    ).map(([v, n]) => reads(`budget: ${v}`, 'implement', `budget: ${v}`, { budget: n })),
    reads('budget: on claude', 'implement', 'harness: claude\nbudget: 3', { budget: 3 }),
    ...['0', '0.00'].map((zero) => refuses(`budget: ${zero}`, 'implement', `budget: ${zero}`)),
    ...['-1', '-2.50', 'five', 'lots', '1e3', '.5', '2.', 'Infinity', 'NaN', '5 5'].map((bad) =>
      refuses(`budget: ${bad}`, 'implement', `budget: ${bad}`),
    ),
    refuses('budget: $5, a unit', 'implement', 'budget: $5'),
    refuses('budget: 2.50 USD, a unit', 'implement', 'budget: 2.50 USD'),
    refuses('budget: blank', 'implement', 'budget:'),
    refuses('budget: only spaces', 'implement', 'budget:   '),

    ...['claude', 'codex'].map((h) => reads(`harness: ${h}`, 'x', `harness: ${h}`, { harness: h })),
    refuses('harness: a word that is none', 'review', 'harness: banana'),
    refuses("harness: check, the run's own", 'review', 'harness: check'),
    refuses('harness: in another case', 'review', 'harness: Codex'),
    refuses('harness: the retired one', 'review', 'harness: claude-detached'),

    ...(
      [
        ['implement', 'effort: extreme', 'extreme'],
        ['review', 'harness: codex\neffort: ultra', 'ultra'],
        ['review', 'harness: codex\neffort: minimal', 'minimal'],
        ['x', 'harness: claude\neffort: max', 'max'],
      ] as const
    ).map(([name, lines, effort]) => reads(`effort: ${lines.replace(/\n/g, ', ')}, as written`, name, lines, { effort })),

    ...(
      [
        ['200k', 200_000],
        ['150000', 150_000],
        ['100K', 100_000],
        ['1M', 1_000_000],
        ['1000k', 1_000_000],
        ['123456', 123_456],
        ['50k', 50_000],
        ['200', 200],
      ] as const
    ).map(([written, tokens]) => reads(`context: ${written}`, 'implement', `context: ${written}`, { context: tokens })),
    reads('context: on claude', 'x', 'harness: claude\ncontext: 2M', { context: 2_000_000 }),
    reads('context: on codex', 'x', 'harness: codex\ncontext: 200k', { context: 200_000 }),
    ...['lots', '200 k', '1.5M', '200,000', '0', '-1', '200kb', '0k'].map((bad) =>
      refuses(`context: ${bad}`, 'implement', `context: ${bad}`),
    ),
    refuses('context: blank', 'implement', 'context:'),

    ...['yolo', 'read-only', 'auto', 'manual'].map((mode) =>
      reads(`permissionMode: ${mode}, as written`, 'x', `permissionMode: ${mode}`, { permissionMode: mode }),
    ),
    reads('permissionMode: on claude', 'x', 'harness: claude\npermissionMode: bypassPermissions', { permissionMode: 'bypassPermissions' }),
    ...['yolo', 'read-only', 'bypassPermissions', 'danger-full-access'].map((sandbox) =>
      reads(`sandbox: ${sandbox} on codex, as written`, 'review', `harness: codex\nsandbox: ${sandbox}`, { sandbox }),
    ),
    ...(['', 'harness: claude\n'] as const).flatMap((line) =>
      CODEX_SANDBOXES.map((sandbox) =>
        refuses(`sandbox: ${sandbox} on claude${line ? '' : ', the default harness'}`, 'implement', `${line}sandbox: ${sandbox}`),
      ),
    ),

    reads('gate: true', 'plan', 'gate: true', { gate: true }),
    refuses('gate: false', 'plan', 'gate: false'),
    ...['yes', 'True', 'plan', '1'].map((word) => refuses(`gate: ${word}`, 'plan', `gate: ${word}`)),
    reads('gate: { role: signer }', 'plan', 'gate: { role: signer }', { gate: true, gateRole: 'signer' }),
    refuses('gate: a role with no name', 'plan', "gate: { role: '' }"),
    refuses('gate: a role beside another key', 'plan', 'gate: { role: signer, paths: src }'),
    reads('gate: files as lists', 'plan', 'gate: { files: { paths: [docs/**, a.md], changes: [modified, removed] } }', {
      gate: true,
      gateFiles: { paths: ['docs/**', 'a.md'], changes: ['modified', 'removed'] },
    }),
    reads(
      'gate: files as one text each, beside a role',
      'plan',
      'gate: { role: signer, files: { paths: "docs/** a.md", changes: "added" } }',
      {
        gate: true,
        gateRole: 'signer',
        gateFiles: { paths: ['docs/**', 'a.md'], changes: ['added'] },
      },
    ),
    reads('gate: files of an empty text, which asks about none', 'plan', 'gate: { files: { paths: "", changes: "" } }', {
      gate: true,
      gateFiles: { paths: [], changes: [] },
    }),
    reads(
      'gate: files added that need a yes, as one text',
      'plan',
      'gate: { files: { paths: [a], changes: [modified], added: "b/** c" } }',
      {
        gate: true,
        gateFiles: { paths: ['a'], changes: ['modified'], added: ['b/**', 'c'] },
      },
    ),
    refuses('gate: files added that are a number', 'plan', 'gate: { files: { paths: [a], changes: [modified], added: 3 } }'),
    refuses('gate: an empty map', 'plan', 'gate: {}'),
    refuses('gate: files with an unknown key', 'plan', 'gate: { files: { paths: [a], changes: [added], globs: [b] } }'),
    refuses('gate: files with an unknown change', 'plan', 'gate: { files: { paths: [a], changes: [renamed] } }'),
    refuses('gate: files with no changes', 'plan', 'gate: { files: { paths: [a] } }'),
    refuses('gate: files that are no map', 'plan', 'gate: { files: docs }'),
    refuses('gate: blank', 'plan', 'gate:'),
    refuses('gate: twice', 'plan', 'gate: true\ngate: true'),

    ...['base', 'main', 'worktree'].map((word) => refuses(`workspace: ${word}`, 'ship', `after: review\nworkspace: ${word}`)),

    reads('place: folder', 'write', 'place: folder', { place: 'folder' }),
    reads('place: git', 'write', 'place: git', { place: 'git' }),
    reads("place: folder, a check run in the step's folder", 'review', 'place: folder\ncheck: test -s note.md', { place: 'folder' }),
    reads('place: folder, a resume in the folder it continues', 'review', 'place: folder\nresume: write', { place: 'folder' }),
    ...['Folder', 'folders', 'cloud'].map((word) => refuses(`place: ${word}`, 'write', `place: ${word}`)),
    {
      row: 'REFUSED: place: none in the frontmatter',
      run: () => parseWorkflow('write', '---\nkind: step\ncheck: npm test\n---\nDo it.\n'),
    },
    {
      row: 'REFUSED: place: none, a bare body',
      run: () => parseWorkflow('write', '---\nkind: step\n---\nDo it.\n'),
    },
    {
      row: 'REFUSED: place: none, which an agent cannot give',
      run: () =>
        parseWorkflow(
          'write',
          '---\nkind: step\nagent: writer\n---\n',
          undefined,
          new Map([['writer', parseAgent('writer', '---\nharness: claude\n---\nYou write.\n')]]),
        ),
    },
    {
      row: 'REFUSED: place: none, which a hired agent cannot give',
      run: () =>
        parseWorkflow(
          'write',
          '---\nkind: step\n---\nWrite.\n',
          undefined,
          new Map([['writer', parseAgent('writer', '---\nharness: claude\n---\nYou write.\n')]]),
          undefined,
          {
            agent: 'writer',
            factory: 'f',
            step: 'write',
          },
        ),
    },
    {
      row: 'REFUSED: place: none, beside a step that says one — for the missing line',
      run: () =>
        parseFolder([
          ['write', '---\nkind: step\nplace: folder\n---\nWrite.\n'],
          ['review', '---\nkind: step\nafter: write\n---\nReview.\n'],
        ]),
    },
    {
      row: 'REFUSED: place: on an agent, which is wiring',
      run: () => parseAgent('writer', '---\nplace: folder\n---\nYou write.\n'),
    },

    reads('slot: none', 'supervise', 'slot: none', { slot: 'none' }),
    ...['None', 'false', '0', 'off', 'one', 'true'].map((word) => refuses(`slot: ${word}`, 'supervise', `slot: ${word}`)),
    refuses('slot: blank', 'supervise', 'slot:'),
    refuses('slot: twice', 'supervise', 'slot: none\nslot: none'),

    reads('remote: true', 'implement', 'remote: true', { remote: true }),
    reads('remote: false, kept', 'implement', 'remote: false', { remote: false }),
    reads('remote: on codex, the engine judges at start', 'review', 'harness: codex\nremote: true', { remote: true }),
    ...['yes', 'no', 'on', 'True', '1', 'claude'].map((word) => refuses(`remote: ${word}`, 'implement', `remote: ${word}`)),
    refuses('remote: blank', 'implement', 'remote:'),
    refuses('remote: twice', 'implement', 'remote: true\nremote: false'),

    reads('tracing: false', 'implement', 'tracing: false', { tracing: false }),
    reads('tracing: true, kept', 'implement', 'tracing: true', { tracing: true }),
    refuses('tracing: maybe', 'implement', 'tracing: maybe'),
    refuses('tracing: twice', 'implement', 'tracing: true\ntracing: false'),
    refuses('tracing: false on codex, which has none', 'review', 'harness: codex\ntracing: false'),
    reads('codeMode: true', 'implement', 'codeMode: true', { codeMode: true }),
    reads('codeMode: false, kept', 'implement', 'codeMode: false', { codeMode: false }),
    ...['yes', 'on', 'True'].map((word) => refuses(`codeMode: ${word}`, 'implement', `codeMode: ${word}`)),
    refuses('codeMode: twice', 'implement', 'codeMode: true\ncodeMode: false'),

    reads('denials: fail, on a claude job', 'review', 'denials: fail', { denials: 'fail' }),
    ...['true', 'stop', 'Fail', 'record'].map((word) => refuses(`denials: ${word}`, 'review', `denials: ${word}`)),
    refuses('denials: blank', 'review', 'denials:'),
    refuses('denials: twice', 'review', 'denials: fail\ndenials: fail'),
    refuses('denials: on codex', 'review', 'harness: codex\ndenials: fail'),

    reads('reads: inbox', 'review', 'reads: inbox', { reads: ['inbox'] }),
    reads('reads: costs', 'review', 'reads: costs', { reads: ['costs'] }),
    reads('reads: both', 'review', 'reads: inbox, costs', { reads: ['inbox', 'costs'] }),
    reads('reads: on claude', 'review', 'harness: claude\nreads: inbox', { reads: ['inbox'] }),
    {
      row: 'reads: a filing mounts only the names that mount a folder',
      run: () => {
        assert.deepEqual(readsMounts({ harness: 'claude', reads: ['costs'] }, '/s/inbox'), [], '`costs` is said in the brief');
        assert.equal(FILED_AS.mounts(fm('review', 'reads: inbox, costs')), 'reads: inbox');
        assert.equal(FILED_AS.mounts(fm('review', 'reads: costs')), undefined, '`costs` gives no mount');
        assert.equal(FILED_AS.mounts(fm('review', 'writable: web\nreads: costs')), 'writable: web');
      },
    },
    ...['runs', '/home/me/.agent-workflows/inbox', 'cost'].map((name) => refuses(`reads: ${name}`, 'review', `reads: ${name}`)),
    ...['inbox', 'costs'].map((name) => refuses(`reads: ${name} twice`, 'review', `reads: ${name}, ${name}`)),
    refuses('reads: no name', 'review', 'reads: ", ,"'),
    refuses('reads: on a remote agent', 'review', 'harness: a2a:peer\nreads: inbox'),
  ]);
});

describe('the list entries of `tools:`, `disallowedTools:` and `allowedTools:`: one name or rule an entry, trimmed', () => {
  table([
    reads('tools: an MCP tool', 'look', 'tools: mcp__playwright__browser_take_screenshot', {
      tools: ['mcp__playwright__browser_take_screenshot'],
    }),
    ...['tools: [Read, Grep]', 'tools:\n  - Read\n  - Grep', 'tools: "Read, Grep"'].map((lines) =>
      reads(`tools: YAML, ${JSON.stringify(lines)}`, 'review', lines, { tools: ['Read', 'Grep'] }),
    ),
    reads("tools: quotes are YAML's", 'review', 'tools: "Read"', { tools: ['Read'] }),
    reads('tools: on claude', 'review', 'harness: claude\ntools: Read', { tools: ['Read'] }),
    refuses('tools: blank', 'review', 'tools:'),
    refuses('tools: only a comma', 'review', 'tools: ","'),
    refuses('tools: only commas', 'review', 'tools: " , ,"'),
    refuses('tools: no commas', 'review', 'tools: Read Grep Glob'),
    refuses('tools: a comma inside an entry', 'review', 'tools: Read, Bash(git diff, git log)'),
    {
      row: 'REFUSED: tools: an item of a YAML list holding a comma',
      run: () => fm('review', 'tools: [Read, "Bash(a, b)"]'),
    },
    refuses('tools: a rule', 'review', 'tools: Read, Bash(npm test)'),
    refuses('tools: a rule with no space', 'review', 'tools: Read, Bash(git:*)'),
    refuses('tools: on codex', 'review', 'harness: codex\ntools: Read, Grep, Glob'),
    refuses('tools: on codex, the harness after it', 'review', 'tools: Read\nharness: codex\nsandbox: read-only'),

    reads(
      'disallowedTools: a space inside a rule stays, a trailing comma adds none',
      'review',
      'tools: Read, Bash\ndisallowedTools: Bash(npm run build) ,  Bash(npm run e2e), SendMessage,',
      {
        disallowedTools: ['Bash(npm run build)', 'Bash(npm run e2e)', 'SendMessage'],
      },
    ),
    reads(
      'disallowedTools: an MCP tool and a path',
      'review',
      'disallowedTools: mcp__playwright__browser_run_code_unsafe, Read(//home/**)',
      {
        disallowedTools: ['mcp__playwright__browser_run_code_unsafe', 'Read(//home/**)'],
      },
    ),
    ...[`'`, `"`].flatMap((q) => {
      const rule = `Bash(git commit -m ${q}wip${q})`;
      return [
        reads(`disallowedTools: a quoted rule (${q}), then another`, 'review', `disallowedTools: ${rule}, SendMessage`, {
          disallowedTools: [rule, 'SendMessage'],
        }),
        reads(`disallowedTools: another, then a quoted rule (${q})`, 'review', `disallowedTools: SendMessage, ${rule}`, {
          disallowedTools: ['SendMessage', rule],
        }),
      ];
    }),
    reads('disallowedTools: on claude', 'review', 'harness: claude\ndisallowedTools: SendMessage', { disallowedTools: ['SendMessage'] }),
    reads('disallowedTools: a YAML list', 'review', 'disallowedTools: [SendMessage, CronCreate]', {
      disallowedTools: ['SendMessage', 'CronCreate'],
    }),
    reads('disallowedTools: quoted', 'review', 'disallowedTools: "SendMessage"', { disallowedTools: ['SendMessage'] }),
    reads('disallowedTools: on codex, the runtime judges at start', 'review', 'harness: codex\ndisallowedTools: Bash(npm run build)', {
      disallowedTools: ['Bash(npm run build)'],
    }),
    reads('disallowedTools: on codex beside a sandbox', 'review', 'disallowedTools: SendMessage\nharness: codex\nsandbox: read-only', {
      disallowedTools: ['SendMessage'],
    }),
    refuses('disallowedTools: blank', 'review', 'disallowedTools:'),
    refuses('disallowedTools: only a comma', 'review', 'disallowedTools: ","'),
    refuses('disallowedTools: only commas', 'review', 'disallowedTools: " , ,"'),
    refuses('disallowedTools: a comma inside the parentheses', 'review', 'disallowedTools: Bash(git push, git reset)'),
    refuses('disallowedTools: a comma in quotes inside them', 'review', "disallowedTools: Bash(git commit -m 'a, b'), SendMessage"),
    refuses('disallowedTools: a space outside them', 'review', 'disallowedTools: SendMessage CronCreate'),
    refuses('disallowedTools: unclosed', 'review', 'disallowedTools: Bash(npm run build'),
    refuses('disallowedTools: a space before them', 'review', 'disallowedTools: Bash (npm run build)'),

    reads(
      'allowedTools: a space inside a rule stays, a trailing comma adds none',
      'write',
      'permissionMode: dontAsk\nallowedTools: Edit(**) ,  Bash(npm test), Read,',
      {
        allowedTools: ['Edit(**)', 'Bash(npm test)', 'Read'],
      },
    ),
    reads('allowedTools: on claude', 'write', 'harness: claude\nallowedTools: Edit(**)', { allowedTools: ['Edit(**)'] }),
    reads('allowedTools: beside the deny list', 'write', 'allowedTools: Edit(**)\ndisallowedTools: SendMessage', {
      allowedTools: ['Edit(**)'],
      disallowedTools: ['SendMessage'],
    }),
    reads('allowedTools: a YAML list', 'write', 'allowedTools: [Write, Edit]', { allowedTools: ['Write', 'Edit'] }),
    reads('allowedTools: on codex', 'write', 'harness: codex\nallowedTools: Edit(**)', { allowedTools: ['Edit(**)'] }),
    reads('allowedTools: on codex beside a sandbox', 'write', 'allowedTools: Edit(**)\nharness: codex\nsandbox: workspace-write', {
      allowedTools: ['Edit(**)'],
    }),
    refuses('allowedTools: blank', 'write', 'allowedTools:'),
    refuses('allowedTools: only a comma', 'write', 'allowedTools: ","'),
    refuses('allowedTools: a comma inside an entry', 'write', 'allowedTools: Bash(npm test, npm run build)'),
    refuses('allowedTools: a space outside', 'write', 'allowedTools: Write Edit'),
    refuses('allowedTools: unclosed', 'write', 'allowedTools: Write(**'),

    refuses('allowedTools: a Write rule, never matched', 'write', 'allowedTools: Write(**)'),
    refuses('allowedTools: a NotebookEdit rule, anywhere in the list', 'write', 'allowedTools: Edit(**), NotebookEdit(notes/**)'),
    refuses('allowedTools: a Write rule on claude', 'write', 'harness: claude\nallowedTools: Write(src/**)'),
    refuses('disallowedTools: a Write rule, never matched', 'write', 'disallowedTools: Write(**)'),
    refuses('disallowedTools: a NotebookEdit rule, anywhere in the list', 'write', 'disallowedTools: SendMessage, NotebookEdit(notes/**)'),
    reads('allowedTools: the Edit rule', 'write', 'allowedTools: Edit(**)', { allowedTools: ['Edit(**)'] }),
    reads('disallowedTools: the Edit rule', 'write', 'disallowedTools: Edit(../**)', { disallowedTools: ['Edit(../**)'] }),
    reads('allowedTools: Write bare, no path to miss', 'write', 'allowedTools: Write', { allowedTools: ['Write'] }),
    reads('disallowedTools: Write bare, the tool itself', 'write', 'disallowedTools: Write', { disallowedTools: ['Write'] }),
  ]);
});

describe('the former names a file may still say: read under the names they have now, never written, and refused beside them', () => {
  const writer = (text: string) => new Map([['writer', parseAgent('writer', text)]]);
  table([
    {
      row: 'disallow and allow: read as the new names, field for field',
      run: () => {
        const old = fm('write', 'disallow: Bash(git push *), SendMessage\nallow: Edit(**), Bash(npm test)');
        assert.deepEqual(old, fm('write', 'disallowedTools: Bash(git push *), SendMessage\nallowedTools: Edit(**), Bash(npm test)'));
        assert.equal(Object.hasOwn(old, 'allow') || Object.hasOwn(old, 'disallow'), false);
        assert.deepEqual(
          fm('review', 'disallow:\n  - SendMessage\n  - CronCreate').disallowedTools,
          ['SendMessage', 'CronCreate'],
          'a YAML list',
        );
      },
    },
    {
      row: "disallow and allow: an agent's file reads them the same way",
      run: () =>
        assert.deepEqual(parseAgent('writer', '---\ndescription: Writes\nallow: Edit(**)\n---\nWrite.\n').keys, {
          allowedTools: 'Edit(**)',
        }),
    },
    {
      row: 'disallow and allow: written back under the new names, in the harness block',
      run: () => {
        const text = renderStep(fm('write', 'disallow: Bash(git push *), SendMessage\nallow: Edit(**), Bash(npm test)'));
        assert.match(text, /^claude:\n {2}fence:\n {4}disallowedTools: Bash\(git push \*\), SendMessage$/m);
        assert.match(text, /^ {4}allowedTools: Edit\(\*\*\), Bash\(npm test\)$/m);
        assert.doesNotMatch(text, /^ *(dis)?allow:/m);
        assert.doesNotMatch(text, /^(dis)?allowedTools:/m, 'and no fence key at the top level');
      },
    },
    {
      row: "allow: a step's own over its agent's on the new name",
      run: () => {
        const [step] = parseFolder(
          [['write', '---\nkind: step\nplace: git\nagent: writer\nallow: Edit(notes/**)\n---\n']],
          undefined,
          writer('---\nallowedTools: Edit(**)\ndisallowedTools: SendMessage\n---\nWrite.\n'),
        );
        assert.deepEqual([step.allowedTools, step.disallowedTools], [['Edit(notes/**)'], ['SendMessage']]);
        assert.deepEqual(step.agent?.keys, ['kind', 'place', 'allowedTools'], 'owned under the new name');
        assert.equal(step.agent?.given.disallowedTools, 'SendMessage');
        assert.equal(Object.hasOwn(step.agent?.given ?? {}, 'allowedTools'), false, 'what the step sets is not given to it');
      },
    },
    {
      row: 'REFUSED: renderStep handed disallow',
      run: () =>
        renderStep({ name: 'write', kind: 'step' as const, after: [], body: 'Write.', disallow: ['SendMessage'] } as unknown as StepDraft),
    },
    {
      row: 'REFUSED: renderAgent handed allow',
      run: () => renderAgent({ name: 'writer', body: 'Write.', keys: { allow: 'Edit(**)' } } as never),
    },
    {
      row: 'renderStep handed allow: null, nothing to write',
      run: () => renderStep({ name: 'write', kind: 'step' as const, after: [], body: 'Write.', allow: null } as unknown as StepDraft),
    },
    refuses('allow beside allowedTools', 'write', 'allow: Edit(**)\nallowedTools: Read'),
    refuses('disallowedTools beside disallow, whichever first', 'write', 'disallowedTools: SendMessage\ndisallow: Bash'),
    {
      row: 'REFUSED: allow beside allowedTools in an agent, even with one value',
      run: () => parseAgent('writer', '---\nallow: Edit(**)\nallowedTools: Edit(**)\n---\nWrite.\n'),
    },
    refuses('allow twice', 'write', 'allow: Edit(**)\nallow: Read'),
    refuses('allow: blank', 'write', 'allow:'),
    refuses('disallow: blank', 'write', 'disallow:'),
    refuses('allow: a Write rule', 'write', 'allow: Write(**)'),
    refuses('disallow: a NotebookEdit rule', 'write', 'disallow: NotebookEdit(notes/**)'),
    refuses('allow: a comma inside an entry', 'write', 'allow: Bash(npm test, npm run build)'),
    {
      row: 'asNamed: a frozen step under the former names reads under the new ones',
      run: () => {
        const now = fm('write', 'disallowedTools: SendMessage\nallowedTools: Edit(**)');
        assert.equal(asNamed(now), now, 'nothing to rename, nothing copied');
        const frozen = {
          name: 'write',
          kind: 'step' as const,
          after: [],
          body: 'Write.',
          disallow: ['SendMessage'],
          allow: ['Edit(**)'],
        } as unknown as StepSpec;
        assert.deepEqual(asNamed(frozen), {
          name: 'write',
          kind: 'step' as const,
          after: [],
          body: 'Write.',
          disallowedTools: ['SendMessage'],
          allowedTools: ['Edit(**)'],
        });
        const resolved = {
          name: 'write',
          kind: 'step' as const,
          after: [],
          body: 'Write.',
          allow: ['Edit(**)'],
          disallow: ['SendMessage'],
          agent: { name: 'writer', keys: ['allow'], body: '', given: { disallow: 'SendMessage' } },
        } as unknown as StepSpec;
        assert.deepEqual(asNamed(resolved), {
          name: 'write',
          kind: 'step' as const,
          after: [],
          body: 'Write.',
          allowedTools: ['Edit(**)'],
          disallowedTools: ['SendMessage'],
          agent: { name: 'writer', keys: ['allowedTools'], body: '', given: { disallowedTools: 'SendMessage' } },
        });
        const both = {
          name: 'write',
          kind: 'step' as const,
          after: [],
          body: 'Write.',
          allow: ['Read'],
          allowedTools: ['Edit(**)'],
        } as unknown as StepSpec;
        assert.deepEqual(
          asNamed(both),
          { name: 'write', kind: 'step' as const, after: [], body: 'Write.', allowedTools: ['Edit(**)'] },
          "the new name's value",
        );
      },
    },
    ...['yolo', ...CLAUDE_PERMISSION_MODES.filter((m) => m !== 'bypassPermissions'), ...CODEX_SANDBOXES].flatMap((mode) =>
      [`harness: codex\npermissionMode: ${mode}`, `permissionMode: ${mode}\nharness: codex`].map((lines) =>
        reads(
          `codex permissionMode: ${mode} as sandbox, ${lines.startsWith('harness') ? 'harness first' : 'harness after'}`,
          'review',
          lines,
          {
            sandbox: mode,
            permissionMode: undefined,
          },
        ),
      ),
    ),
    reads("codex permissionMode: bypassPermissions as Codex's widest", 'review', 'harness: codex\npermissionMode: bypassPermissions', {
      sandbox: 'danger-full-access',
    }),
    ...(
      [
        ['read-only', 'read-only'],
        ['workspace-write', 'read-only'],
        ['bypassPermissions', 'danger-full-access'],
      ] as const
    ).map(([old, now]) =>
      refuses(`codex permissionMode: ${old} beside sandbox: ${now}`, 'review', `harness: codex\npermissionMode: ${old}\nsandbox: ${now}`),
    ),
    {
      row: 'workspace: folder, read as place: folder and never written',
      run: () => {
        const former = fm('write', 'workspace: folder');
        assert.equal(former.place, 'folder');
        assert.equal(renderStep(former), '---\nkind: step\nplace: folder\n---\nDo the work.\n');
        const attached = parseWorkflow(
          'write',
          '---\nkind: step\nagent: writer\nworkspace: folder\n---\nWrite.\n',
          undefined,
          new Map([['writer', { name: 'writer', keys: {}, body: 'You write.', read: () => undefined }]]),
        );
        assert.deepEqual(attached.agent?.keys, ['kind', 'place'], "the step's own keys say `place`");
        const team = parseFolder([
          ['write', '---\nkind: step\nworkspace: folder\npermissionMode: dontAsk\n---\nWrite.\n'],
          ['review', '---\nkind: step\nafter: write\nworkspace: folder\n---\nReview.\n'],
        ]);
        assert.equal(isFolderTeam(team), true, 'a team spelled the former way is still a folder team');
      },
    },
    ...['folder', 'git'].map((place) => refuses(`workspace: folder beside place: ${place}`, 'write', `workspace: folder\nplace: ${place}`)),
    {
      row: "systemPrompt: an agent's, read as harnessPrompt",
      run: () => {
        const agent = parseAgent('builder', '---\nsystemPrompt: own\n---\nYou build.\n');
        assert.deepEqual(agent.keys, parseAgent('builder', `---\nharnessPrompt: ${harnessPromptNamed('own')}\n---\nYou build.\n`).keys);
      },
    },
  ]);
});

/**
 * The keys every-key row sets, each as a file writes it: all but those read on a step of their own, the routing keys among them, whose
 * round trip `src/route/route.test.ts` holds, `checkFailurePolicy:`, a map written as a block, whose round trip
 * `src/check/check-policy.test.ts` holds, `checks:`, a list of maps, held by `src/check/checks-plan.test.ts`, `env:`, a
 * map, held by `src/workflow/step-env.test.ts`, and `run:`, which makes a
 * command node that takes few of the other keys (`src/command-node/command-node.test.ts`).
 */
const EVERY: Record<
  Exclude<
    NodeKey,
    | 'workspace'
    | 'view'
    | 'gateView'
    | 'slot'
    | 'triggerRule'
    | 'agent'
    | 'skills'
    | 'mcp'
    | 'sandbox'
    | 'routes'
    | 'route'
    | 'workflow'
    | 'brief'
    | 'forEach'
    | 'card'
    | 'relabel'
    | 'waitsFor'
    | 'checkFailurePolicy'
    | 'checks'
    | 'env'
    | 'run'
  >,
  string
> = {
  kind: 'step',
  after: 'implement',
  resume: 'implement',
  consumes: 'change',
  place: 'folder',
  writable: 'web, docs',
  reads: 'inbox',
  harness: 'claude',
  model: 'opus',
  effort: 'xhigh',
  context: '200000',
  codeMode: 'true',
  tracing: 'false',
  permissionMode: 'dontAsk',
  tools: 'Read, Grep,Glob , Bash',
  disallowedTools: 'Bash(npm run build), SendMessage',
  allowedTools: 'Edit(**),Bash(npm test)',
  denials: 'fail',
  remote: 'true',
  deadlineSeconds: '900',
  memory: '4Gi',
  memoryRequest: '1Gi',
  budget: '2.50',
  check: `'npm test && node -e "console.log(1 ? 2 : 3)"'`,
  checkMemory: '256Mi',
  retries: '0',
  gate: 'true',
  produces: 'verdict',
  output: 'review.schema.json',
  tally: 'findings',
  loop: 'implement',
  rounds: '2',
};

describe('`renderStep`: the parser run backwards, in one canonical form, and refusing what a file cannot hold', () => {
  const roundTrip = (name: string, text: string, read?: (file: string) => string | undefined) => {
    const step = parseWorkflow(name, text, read);
    const rendered = renderStep(step);
    assert.deepEqual(parseWorkflow(name, rendered, read), step, 'and it reads back as the step');
    return rendered;
  };
  table([
    ...(
      [
        ['150000', '150k'],
        ['200K', '200k'],
        ['1M', '1000k'],
        ['123456', '123456'],
      ] as const
    ).map(([written, rendered]) => ({
      row: `context: ${written} is written ${rendered}`,
      run: () =>
        assert.match(
          roundTrip('implement', `---\nkind: step\nplace: git\ncontext: ${written}\n---\nDo it.\n`),
          new RegExp(`^context: ${rendered}$`, 'm'),
        ),
    })),
    {
      row: "every key: one line a key, in NODE_KEYS order, the fence in the harness's block",
      run: () => {
        const text = `---\n${Object.entries(EVERY)
          .reverse()
          .map(([k, v]) => `${k}: ${v}`)
          .join('\n')}\n---\n\nDo the work.\n\nAll of it.\n\n`;
        const step = parseWorkflow('review', text, readLooping);
        for (const key of Object.keys(EVERY) as Array<keyof StepSpec>) assert.notEqual(step[key], undefined, key);
        assert.equal(
          roundTrip('review', text, readLooping),
          [
            '---',
            'kind: step',
            'after: implement',
            'resume: implement',
            'consumes: change',
            'place: folder',
            'writable: web, docs',
            'reads: inbox',
            'harness: claude',
            'model: opus',
            'effort: xhigh',
            'context: 200k',
            'codeMode: true',
            'tracing: false',
            'claude:',
            '  fence:',
            '    permissionMode: dontAsk',
            '    tools: Read, Grep, Glob, Bash',
            '    disallowedTools: Bash(npm run build), SendMessage',
            '    allowedTools: Edit(**), Bash(npm test)',
            'denials: fail',
            'remote: true',
            'deadlineSeconds: 900',
            'memory: 4Gi',
            'memoryRequest: 1Gi',
            'budget: 2.5',
            `check: 'npm test && node -e "console.log(1 ? 2 : 3)"'`,
            'checkMemory: 256Mi',
            'retries: 0',
            'gate: true',
            'produces: verdict',
            'output: review.schema.json',
            'tally: findings',
            'loop: implement',
            'rounds: 2',
            '---',
            'Do the work.',
            '',
            'All of it.',
            '',
          ].join('\n'),
        );
        assert.match(renderStep({ ...step, remote: false }), /^remote: false$/m, 'remote: false is written');
      },
    },
    {
      row: 'triggerRule:, after after, before place',
      run: () =>
        assert.equal(
          roundTrip('gather', '---\nkind: step\nplace: git\ntriggerRule: all_done_min_one_success\nafter: north, east\n---\nGather.\n'),
          ['---', 'kind: step', 'after: north, east', 'triggerRule: all_done_min_one_success', 'place: git', '---', 'Gather.', ''].join(
            '\n',
          ),
        ),
    },
    {
      row: 'slot: none, after place, before harness',
      run: () =>
        assert.equal(
          roundTrip('supervise', '---\nkind: step\nplace: git\nharness: claude\nslot: none\n---\nWatch the runs.\n'),
          ['---', 'kind: step', 'place: git', 'slot: none', 'harness: claude', '---', 'Watch the runs.', ''].join('\n'),
        ),
    },
    {
      row: "sandbox: in codex's block",
      run: () =>
        assert.equal(
          roundTrip('review', '---\nkind: step\nplace: git\nsandbox: read-only\neffort: high\nharness: codex\n---\nReview it.\n'),
          [
            '---',
            'kind: step',
            'place: git',
            'harness: codex',
            'effort: high',
            'codex:',
            '  fence:',
            '    sandbox: read-only',
            '---',
            'Review it.',
            '',
          ].join('\n'),
        ),
    },
    {
      row: "a sandbox read from the former line, under Codex's name",
      run: () =>
        assert.equal(
          renderStep(
            parseWorkflow('review', '---\nkind: step\nplace: git\nharness: codex\npermissionMode: bypassPermissions\n---\nReview it.\n'),
          ),
          [
            '---',
            'kind: step',
            'place: git',
            'harness: codex',
            'codex:',
            '  fence:',
            '    sandbox: danger-full-access',
            '---',
            'Review it.',
            '',
          ].join('\n'),
        ),
    },
    {
      row: 'denials: after the harness block, before remote',
      run: () =>
        assert.equal(
          roundTrip('review', '---\nkind: step\nplace: git\ndenials: fail\nallowedTools: Edit(**)\n---\nDo the work.\n'),
          [
            '---',
            'kind: step',
            'place: git',
            'claude:',
            '  fence:',
            '    allowedTools: Edit(**)',
            'denials: fail',
            '---',
            'Do the work.',
            '',
          ].join('\n'),
        ),
    },
    {
      row: 'reads: as written',
      run: () => assert.match(roundTrip('review', '---\nkind: step\nplace: git\nreads: inbox\n---\nDo it.\n'), /^reads: inbox$/m),
    },
    {
      row: "the sandbox and a claude step's mode, each in its own block",
      run: () => {
        for (const text of [
          renderStep({ name: 'review', body: 'Review it.', harness: 'codex', sandbox: 'read-only' } as StepDraft),
          renderAgent({ name: 'reviewer', keys: { harness: 'codex', sandbox: 'read-only' }, body: 'You review.' }),
        ]) {
          assert.match(text, /^codex:\n {2}fence:\n {4}sandbox: read-only$/m);
          assert.doesNotMatch(text, /^(sandbox|permissionMode):/m, 'and no fence key at the top level');
        }
        const claude = renderStep({ name: 'implement', body: 'Do it.', permissionMode: 'dontAsk' } as StepDraft);
        assert.match(claude, /^claude:\n {2}fence:\n {4}permissionMode: dontAsk$/m);
        assert.doesNotMatch(claude, /^(sandbox|permissionMode):/m);
      },
    },
    ...(['read-only', 'bypassPermissions', 'dontAsk'] as const).map((word) => ({
      row: `REFUSED: a codex draft sending permissionMode: ${word}`,
      run: () => renderStep({ name: 'review', body: 'Review it.', harness: 'codex', permissionMode: word } as StepDraft),
    })),
    ...(['read-only', 'dontAsk'] as const).map((word) => ({
      row: `REFUSED: a codex agent draft sending permissionMode: ${word}`,
      run: () => renderAgent({ name: 'reviewer', keys: { harness: 'codex', permissionMode: word }, body: 'You review.' }),
    })),
    {
      row: 'a step that sets nothing is its body; undefined, null and an empty list are no line',
      run: () => {
        const bare: StepDraft = { name: 'implement', kind: 'step' as const, after: [], body: 'Implement it.' };
        assert.equal(renderStep(bare), '---\nkind: step\n---\nImplement it.\n');
        assert.equal(
          renderStep({
            ...bare,
            harness: undefined,
            consumes: [],
            disallowedTools: [],
            allowedTools: [],
            model: null,
          } as unknown as StepDraft),
          '---\nkind: step\n---\nImplement it.\n',
        );
        assert.deepEqual(
          parseWorkflow('implement', renderStep({ ...bare, place: 'git' })),
          parseWorkflow('implement', '---\nkind: step\nplace: git\n---\nImplement it.'),
        );
      },
    },
    {
      row: "a draft names its output by file; a loop's rounds are the default",
      run: () => {
        const text = renderStep({
          name: 'review',
          kind: 'step' as const,
          after: ['implement'],
          body: 'Review it.',
          place: 'git',
          output: { file: 'review.schema.json' },
          loop: 'implement',
        });
        assert.equal(text, '---\nkind: step\nafter: implement\nplace: git\noutput: review.schema.json\nloop: implement\n---\nReview it.\n');
        const step = parseWorkflow('review', text, readLooping);
        assert.deepEqual([step.output?.schema, step.rounds], [LOOPING, DEFAULT_ROUNDS]);
      },
    },
    {
      row: 'a body that opens on --- keeps an empty frontmatter before it',
      run: () => {
        const rule: StepDraft = { name: 'implement', kind: 'step' as const, after: [], body: '---\nThe brief, below a rule.' };
        assert.equal(renderStep(rule), '---\nkind: step\n---\n---\nThe brief, below a rule.\n');
        assert.equal(
          parseWorkflow('implement', renderStep({ ...rule, place: 'git' })).body,
          '---\nThe brief, below a rule.',
          'nor is one needed after keys',
        );
        assert.equal(splitFrontmatter('implement', renderStep(rule)).body, '---\nThe brief, below a rule.');
      },
    },
    {
      row: 'a long shell check: a literal block, byte for byte',
      run: () => {
        const check =
          '{ if [ -n "${WF_BASE_REF:-}" ]; then git diff --quiet "$WF_BASE_REF" -- docs/ || echo "docs: changed"; fi; } && npm test # the suite of what changed';
        const text = renderStep(
          parseWorkflow(
            'implement',
            renderStep({ name: 'implement', kind: 'step' as const, after: [], place: 'git', check, body: 'Do it.' }),
          ),
        );
        assert.ok(text.startsWith(`---\nkind: step\nplace: git\ncheck: |-\n  ${check}\n---\n`), text);
        assert.equal(parseWorkflow('implement', text).check, check);
        assert.equal(renderStep(parseWorkflow('implement', text)), text, 'and renders to the same text again');
      },
    },
    {
      row: 'a line break in a value is a block, never a key of its own',
      run: () => {
        const written = renderStep({
          name: 'review',
          kind: 'step' as const,
          after: ['implement'],
          place: 'git',
          body: 'Review it.',
          check: 'npm test\nharness: codex',
        });
        assert.match(written, /^check: \|-\n {2}npm test\n {2}harness: codex\n/m);
        assert.deepEqual(
          [parseWorkflow('review', written).check, parseWorkflow('review', written).harness],
          ['npm test\nharness: codex', undefined],
        );
      },
    },
    {
      row: "over an agent: its own denies alone, which add to its agent's",
      run: () => {
        const agents = new Map([
          ['implementer', parseAgent('implementer', '---\ndisallowedTools: Bash(git push), Bash(git push:*)\n---\nWork.\n')],
        ]);
        const parsed = (text: string) => parseWorkflow('implement', text, undefined, agents);
        const own = parsed(
          '---\nkind: step\nagent: implementer\nplace: git\ndisallowedTools: Bash(npm run build), Bash(git push)\n---\nDo it.\n',
        );
        assert.match(renderStep(own), /^claude:\n {2}fence:\n {4}disallowedTools: Bash\(npm run build\)$/m);
        assert.doesNotMatch(renderStep(own), /^disallowedTools:/m);
        assert.deepEqual(parsed(renderStep(own)).disallowedTools, own.disallowedTools);
        const repeated = parsed(
          '---\nkind: step\nagent: implementer\nplace: git\ndisallowedTools: Bash(git push:*), Bash(git push)\n---\nDo it.\n',
        );
        assert.doesNotMatch(renderStep(repeated), /disallowedTools/, 'a line that only repeats its agent is no line');
        assert.deepEqual(parsed(renderStep(repeated)).disallowedTools, ['Bash(git push)', 'Bash(git push:*)']);
      },
    },
    ...(
      [
        ['afer', { afer: ['implement'] }],
        ['guide', { guide: 'CLAUDE.md' }],
        ['maxAttempts', { maxAttempts: 2 }],
        ['colour', { colour: 'red' }],
      ] as const
    ).map(([key, more]) => ({
      row: `REFUSED: a key no step has, in the parser's words — ${key}`,
      run: () =>
        renderStep({
          name: 'review',
          kind: 'step' as const,
          after: ['implement'],
          place: 'git',
          body: 'Review it.',
          ...more,
        } as unknown as StepDraft),
    })),
    {
      row: 'a key set to nothing is not set',
      run: () =>
        renderStep({ name: 'review', kind: 'step' as const, after: [], body: 'x', colour: undefined, shade: null } as unknown as StepDraft),
    },
    {
      row: 'REFUSED: a key sent as an object',
      run: () =>
        renderStep({ name: 'review', kind: 'step' as const, after: [], body: 'x', model: { name: 'opus' } } as unknown as StepDraft),
    },
    {
      row: "REFUSED: a comma in a step's name in after",
      run: () => renderStep({ name: 'review', kind: 'step' as const, after: ['implement, docs'], body: 'x' }),
    },
    {
      row: "REFUSED: a comma in a step's name in consumes",
      run: () => renderStep({ name: 'review', kind: 'step' as const, after: [], body: 'x', consumes: ['a,b'] }),
    },
    ...(
      [
        [{ tools: [] }, 'claude:\n  fence:\n    tools:'],
        [{ model: '' }, 'model:'],
        [{ deadlineSeconds: '5m' }, 'deadlineSeconds: 5m'],
        [{ gate: false }, 'gate: false'],
        [{ harness: 'banana' }, 'harness: banana'],
        [{ disallowedTools: ['Bash(git push, git reset)'] }, 'claude:\n  fence:\n    disallowedTools: Bash(git push, git reset)'],
        [{ output: {} }, 'output:'],
      ] as const
    ).map(([more, lines]) => ({
      row: `REFUSED: written as given for the parser to refuse — ${lines.split('\n').at(-1)}`,
      run: () => {
        const text = renderStep({
          name: 'review',
          kind: 'step' as const,
          after: ['implement'],
          place: 'git',
          body: 'Review it.',
          ...more,
        } as unknown as StepDraft);
        assert.ok(text.includes(`\n${lines}\n`), text);
        return parseWorkflow('review', text);
      },
    })),
  ]);
});

describe("the frontmatter's syntax: closed, `key: value` a line, comments and blank lines no keys, a Windows file read as any", () => {
  table([
    {
      row: 'REFUSED: frontmatter that never closes',
      run: () => parseWorkflow('review', '---\nkind: step\nplace: git\nharness: codex\nafter: implement\nReview it.'),
    },
    {
      row: 'a file saved on Windows, with a byte order mark, keeps its keys',
      run: () => {
        const crlf = parseWorkflow(
          'review',
          '﻿---\r\nkind: step\r\nplace: git\r\nharness: codex\r\nafter: implement\r\n---\r\nReview it.\r\n',
        );
        assert.deepEqual([crlf.harness, crlf.after], ['codex', ['implement']]);
      },
    },
    { row: 'an empty frontmatter is still frontmatter', run: () => assert.equal(splitFrontmatter('x', '---\n---\nbody').body, 'body') },
    {
      row: 'REFUSED: an empty block before a body that opens on ---',
      run: () => parseWorkflow('implement', '---\n---\n---\nThe brief, below a rule.\n'),
    },
    { row: 'REFUSED: a line that is not key: value', run: () => fm('review', 'afer implement') },
    { row: 'REFUSED: a line with no key', run: () => fm('review', ': codex') },
    reads('blank lines and # comments are not keys', 'review', '# a second opinion\nharness: codex\n\nafter: implement', {
      harness: 'codex',
      after: ['implement'],
    }),
  ]);
});
