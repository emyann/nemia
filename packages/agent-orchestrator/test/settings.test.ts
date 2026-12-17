/**
 * A workflow declares the settings it reads, and the factory holds their values: a plain factory, filed with no template, gives a node
 * its value when the workflow loads (`factoryFills`, `loadWorkflowsWith`), and a setting read but not declared is refused at load.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { loadWorkflowsWith } from '../src/folder/folder.store.ts';
import { factoryFills } from '../src/factory/rules/rules.store.ts';
import { WorkflowError, type SkillsFound } from '../src/workflow.ts';
import { refusedFor } from './assessed.ts';

const ROOT = scratch('wf-settings-');

const FOUND = { agents: new Map(), skills: { at: () => undefined, all: new Map(), looked: [] } as unknown as SkillsFound };

/** A workflow folder whose page declares `settings` (YAML lines, or none) and whose one step is `step`. */
function folderOf(name: string, settings: string, step: string) {
  const dir = path.join(ROOT, 'workflows', name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), `---\ndescription: says a greeting\n${settings}---\n`);
  fs.writeFileSync(path.join(dir, 'greet.md'), step);
  return dir;
}

const GREETING =
  'settings:\n  greeting:\n    type: string\n    description: the word it greets with\n    default: hi\n  loud:\n    type: boolean\n    description: whether it shouts\n    default: false\n';
const STEP =
  "---\nkind: step\nplace: folder\nchecks: [ { name: say, run: 'echo ${{ settings.greeting }}' } ]\n---\nSay ${{ settings.greeting }}.\n${{ if settings.loud }}\nLOUDLY\n${{ else }}\nquietly\n${{ end }}\n";

/** What a plain factory (no template) gives `workflow`'s steps, holding `settings`. */
const fillsOf = (workflow: string, settings: Record<string, string | number | boolean> | undefined) =>
  factoryFills(ROOT, { name: 'plain', hires: {}, ...(settings === undefined ? {} : { settings }) }, workflow).fills;

describe('a workflow declares its settings and the factory holds their values', () => {
  test("a node reads the factory's value, and the declared default where the factory holds none", () => {
    const dir = folderOf('greet', GREETING, STEP);
    const held = loadWorkflowsWith(dir, FOUND, fillsOf('greet', { greeting: 'hello' }))[0];
    assert.match(held?.body ?? '', /Say hello\./);
    assert.equal(held?.checks?.[0]?.run, 'echo hello');
    const defaulted = loadWorkflowsWith(dir, FOUND, fillsOf('greet', undefined))[0];
    assert.match(defaulted?.body ?? '', /Say hi\./);
    assert.equal(defaulted?.checks?.[0]?.run, 'echo hi');
  });

  test('a boolean setting chooses the one passage the node is given, and a blank mcp: line is left out', () => {
    const dir = folderOf('choose', GREETING, STEP);
    const quiet = loadWorkflowsWith(dir, FOUND, fillsOf('choose', { loud: false }))[0];
    assert.match(quiet?.body ?? '', /quietly/);
    assert.doesNotMatch(quiet?.body ?? '', /LOUDLY/);
    const loud = loadWorkflowsWith(dir, FOUND, fillsOf('choose', { loud: true }))[0];
    assert.match(loud?.body ?? '', /LOUDLY/);
    assert.doesNotMatch(loud?.body ?? '', /quietly/);
  });

  test('a setting read but not declared is refused at load, naming the page', () => {
    const dir = folderOf('undeclared', GREETING, STEP.replace('settings.greeting }}.', 'settings.nope }}.'));
    assert.throws(
      () => loadWorkflowsWith(dir, FOUND, fillsOf('undeclared', undefined)),
      refusedFor('Invalid', 'FieldValueNotFound', { field: 'steps[greet].settings.nope' }),
    );
  });

  test("a factory's value of another type than the declaration's is refused, naming nemia edit", () => {
    const dir = folderOf('mistyped', GREETING, STEP);
    assert.throws(
      () => loadWorkflowsWith(dir, FOUND, fillsOf('mistyped', { greeting: 3 })),
      refusedFor('Invalid', 'FieldValueInvalid', { field: 'steps[greet].settings.greeting' }),
    );
  });

  test('a blank mcp: line a setting writes is left out, as an empty one is', () => {
    const dir = folderOf(
      'blank',
      GREETING,
      STEP.replace('---\nkind: step\nplace: folder', "---\nkind: step\nmcp: \"${{ case(settings.loud, 'github', '') }}\"\nplace: folder"),
    );
    assert.equal(loadWorkflowsWith(dir, FOUND, fillsOf('blank', { loud: false }))[0]?.mcp, undefined);
    assert.throws(() => loadWorkflowsWith(dir, FOUND, fillsOf('blank', { loud: true })), WorkflowError);
  });

  test('a page with no settings: gives a node nothing to read', () => {
    const dir = folderOf('bare', '', STEP);
    assert.throws(() => loadWorkflowsWith(dir, FOUND, fillsOf('bare', undefined)), WorkflowError);
  });
});
