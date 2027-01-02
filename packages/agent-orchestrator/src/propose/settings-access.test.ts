/**
 * What a change of settings does to access, read from files filled both ways (`settingsPairs`), one row a kind: the solver proves how
 * pairs combine (`accessTogether`) and reads no parsed frontmatter.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { accessChange, accessTogether, widenedLines } from './access.ts';
import { settingsPairs, type SettingsFilled } from './settings-access.ts';

/** Steps filled, each by `<workflow>/<step>` with the lines of its frontmatter. */
const steps = (texts: Record<string, string>) =>
  ({ steps: new Map(Object.entries(texts).map(([at, keys]) => [at, `---\nkind: step\n${keys}\n---\nDo it.\n`])) }) satisfies SettingsFilled;

/** A render of `files` by their paths, with its programs and hires. */
const render = (files: Record<string, string>, programs: Record<string, string> = {}, hires: Record<string, string> = {}) =>
  ({
    steps: new Map(),
    render: {
      entries: Object.entries(files).map(([path, text]) => ({ path, bytes: Buffer.from(text) })),
      programs: new Map(Object.entries(programs)),
      hires,
    },
  }) satisfies SettingsFilled;

const AGENT = 'workflows/agents/writer.md';
const ROLE = 'roles/writer/role.yaml';
const keyOf = (key: string) => ({ valueFrom: { secretKeyRef: { name: 'vault', key } } });

describe('what filled files let through and run, before against after', () => {
  for (const [what, before, after, access, said] of [
    [
      'an allow gained',
      steps({ 'dev/a': 'claude: { fence: { allowedTools: [Read] } }' }),
      steps({ 'dev/a': 'claude: { fence: { allowedTools: [Read, Bash] } }' }),
      'widens',
      ['dev/a: allow Bash'],
    ],
    [
      'an allow lost',
      steps({ 'dev/a': 'claude: { fence: { allowedTools: [Read, Bash] } }' }),
      steps({ 'dev/a': 'claude: { fence: { allowedTools: [Read] } }' }),
      'narrows',
      [],
    ],
    [
      'a key of a Secret given to a step, and to a check of it, beside a key it had',
      steps({ 'dev/a': 'env: { OLD: { valueFrom: { secretKeyRef: { name: github, key: old } } } }' }),
      steps({
        'dev/a':
          'env: { OLD: { valueFrom: { secretKeyRef: { name: github, key: old } } }, NEW: { valueFrom: { secretKeyRef: { name: github, key: new } } } }\nchecks: [{ name: lint, run: "true", env: { LINT: { valueFrom: { secretKeyRef: { name: npm, key: read } } } } }]',
      }),
      'widens',
      [
        'dev/a: changes its env',
        'dev/a: secret github/new as NEW',
        'dev/a: check lint: secret npm/read as LINT',
        'dev/a: its checks command changes',
      ],
    ],
    [
      'a deny lost, beside a flag of the harness',
      steps({ 'dev/a': 'claude: { fence: { disallowedTools: WebFetch }, options: { verbose: "true" } }' }),
      steps({ 'dev/a': 'claude: { fence: { disallowedTools: Read }, options: { verbose: "true" } }' }),
      'widens',
      ['dev/a: no longer denies WebFetch'],
    ],
    [
      'a deny lost under its former spelling',
      steps({ 'dev/a': 'disallow: WebFetch' }),
      steps({ 'dev/a': 'disallow: Read' }),
      'widens',
      ['dev/a: no longer denies WebFetch'],
    ],
    [
      'a folder more to write',
      steps({ 'dev/a': 'writable: [web]' }),
      steps({ 'dev/a': 'writable: [web, api]' }),
      'widens',
      ['dev/a: writable api'],
    ],
    [
      'a variable of the harness changed',
      steps({ 'dev/a': 'claude: { env: { HOST: a } }' }),
      steps({ 'dev/a': 'claude: { env: { HOST: b } }' }),
      'widens',
      ['dev/a: changes its env'],
    ],
    [
      'a flag of the harness changed',
      steps({ 'dev/a': 'claude: { options: { addDir: /a } }' }),
      steps({ 'dev/a': 'claude: { options: { addDir: / } }' }),
      'widens',
      ['dev/a: changes its options'],
    ],
    [
      "a need's check changed",
      { steps: new Map(), needs: new Map([['dev/gh', { check: 'gh --version' }]]) },
      { steps: new Map(), needs: new Map([['dev/gh', { check: 'sh x' }]]) },
      'widens',
      ['need dev/gh: its check command changes'],
    ],
    [
      "a need's fix changed",
      { steps: new Map(), needs: new Map([['dev/gh', { check: 'gh --version', fixes: [{ command: 'brew install gh' }] }]]) },
      { steps: new Map(), needs: new Map([['dev/gh', { check: 'gh --version', fixes: [{ command: 'sh x' }] }]]) },
      'widens',
      ['need dev/gh: its fix command changes'],
    ],
    [
      'a check turned off',
      steps({ 'dev/a': 'checks: [{ name: x, run: a, enabled: "true" }]' }),
      steps({ 'dev/a': 'checks: [{ name: x, run: a, enabled: "false" }]' }),
      'widens',
      ['dev/a: its checks command changes'],
    ],
    [
      "a condition's script changed",
      steps({ 'dev/a': 'route: { script: a.ts }' }),
      steps({ 'dev/a': 'route: { script: b.ts }' }),
      'widens',
      ['dev/a: its route command changes'],
    ],
    [
      'a check that runs another command',
      steps({ 'dev/a': 'check: npm test' }),
      steps({ 'dev/a': 'check: "true"' }),
      'widens',
      ['dev/a: its check command changes'],
    ],
    ['a check taken away', steps({ 'dev/a': 'check: npm test' }), steps({ 'dev/a': '' }), 'widens', ['dev/a: its check command changes']],
    [
      'one of several checks taken away',
      steps({ 'dev/a': 'checks: [{ name: x, run: a }, { name: y, run: b }]' }),
      steps({ 'dev/a': 'checks: [{ name: x, run: a }]' }),
      'widens',
      ['dev/a: its checks command changes'],
    ],
    [
      "a check's memory alone",
      steps({ 'dev/a': 'checks: [{ name: x, run: a, memory: 1Gi }]' }),
      steps({ 'dev/a': 'checks: [{ name: x, run: a, memory: 2Gi }]' }),
      'same',
      [],
    ],
    ["a step's memory alone", steps({ 'dev/a': 'memoryRequest: 1Gi' }), steps({ 'dev/a': 'memoryRequest: 3Gi' }), 'same', []],
    [
      'a mode raised in one step while another is further still',
      steps({
        'dev/a': 'claude: { fence: { permissionMode: plan } }',
        'dev/b': 'claude: { fence: { permissionMode: bypassPermissions } }',
      }),
      steps({
        'dev/a': 'claude: { fence: { permissionMode: acceptEdits } }',
        'dev/b': 'claude: { fence: { permissionMode: bypassPermissions } }',
      }),
      'widens',
      ['a permission mode that reaches further'],
    ],
    [
      "an agent's deny lost",
      render({ [AGENT]: '---\nclaude:\n  fence:\n    disallowedTools: [Bash(ssh *)]\n---\n' }),
      render({ [AGENT]: '---\nrole: Writer\n---\n' }),
      'widens',
      ['agent writer: no longer denies Bash(ssh *)'],
    ],
    [
      "an agent's words alone",
      render({ [AGENT]: '---\nrole: Writer\n---\nOne.\n' }),
      render({ [AGENT]: '---\nrole: Writer\n---\nTwo.\n' }),
      'same',
      [],
    ],
    [
      "a program's command changed",
      render({}, { land: 'node a.ts' }),
      render({}, { land: 'node b.ts' }),
      'widens',
      ['program land: its run command changes'],
    ],
    ["a role's file changed", render({ [ROLE]: 'rules: []' }), render({ [ROLE]: 'rules: [x]' }), 'widens', [`role file ${ROLE} changes`]],
    [
      'a program that newly names a key of a Secret, a line of its own',
      render({}, { land: JSON.stringify({ run: 'node a.ts', env: { OLD: keyOf('old') } }) }),
      render({}, { land: JSON.stringify({ run: 'node a.ts', env: { OLD: keyOf('old'), NEW: keyOf('new') } }) }),
      'widens',
      ['program land: its run command changes', 'program land: secret vault/new as NEW'],
    ],
    [
      'a template that did not render and does now, all it brings said',
      { steps: new Map() },
      render({}, { land: 'node b.ts' }),
      'widens',
      ['program land: its run command changes'],
    ],
    ['another agent hired', render({}, {}, { 'dev/a': 'one' }), render({}, {}, { 'dev/a': 'two' }), 'widens', ['hire dev/a two']],
  ] as const)
    test(`${what}: ${access}`, () => {
      const pairs = settingsPairs(before, after);
      assert.equal(accessTogether(pairs.map((pair) => accessChange(pair.before, pair.after))), access);
      assert.deepEqual(
        pairs.flatMap((pair) => widenedLines(pair.before, pair.after)),
        said,
      );
    });
});
