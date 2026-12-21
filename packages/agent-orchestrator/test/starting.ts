/**
 * The scratch builtin folder the starting add-ons are tested on (`withBuiltins`), never the package's own `add-ons/`: `mill`, the
 * tests' team exported as a template, and two add-ons beside it, `proof`, which inserts a step `proof` into `mill`'s workflow and
 * declares a string setting `proofCommand`, and `rival`, which inserts a step of the same name, so the two clash wherever both are
 * attached. `listing` writes what `mill` lists as its `spec.addOns`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { parse, stringify } from 'yaml';
import { scratch } from 'test-kit/scratch';
import { teamCopy } from './team.ts';

/** The manifest of the add-on `name`, which inserts a step `proof` after `review` of `dev`, filled by an agent of its own. */
const manifest = (name: string) =>
  [
    'apiVersion: nemia.dev/v1alpha1',
    'kind: AddOn',
    'metadata:',
    `  name: ${name}`,
    '  description: Proofs each change.',
    'spec:',
    '  version: 1.0.0',
    '  needs: { template: { name: mill, version: ">=0.1 <2" } }',
    `  hires: { dev/proof: ${name}-agent }`,
    '  settings:',
    '    proofCommand: { type: string, description: What the proof runs., default: "true" }',
    '  insert:',
    '    - { workflow: [dev], node: proof, after: review }',
    '',
  ].join('\n');

/** A file written under `dir`, its folders made. */
const put = (dir: string, file: string, text: string) => {
  fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
  fs.writeFileSync(path.join(dir, file), text);
};

/**
 * A builtin folder holding `mill` (made by `exportMill` into the folder it is given) and, under `add-ons/`, `proof` and `rival`.
 * @param exportMill Writes the tests' team as a template into the folder it is given.
 */
export function millBuiltins(exportMill: (dir: string, from: string) => void) {
  const folder = scratch('wf-starting-builtins-');
  const repo = scratch('wf-starting-repo-');
  fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
  exportMill(path.join(folder, 'mill'), repo);
  for (const name of ['proof', 'rival']) {
    const at = path.join(folder, 'add-ons', name);
    put(at, 'nemia.yaml', manifest(name));
    put(at, 'steps/proof.md', '---\nkind: step\nplace: git\n---\nProof the change.\n');
    put(
      at,
      `agents/${name}-agent/agent.yaml`,
      `apiVersion: nemia.dev/v1alpha1\nkind: Agent\nmetadata:\n  name: ${name}-agent\nspec:\n  role: Proofer\n  description: Proofs a change.\n  harness: claude\n`,
    );
    put(at, `agents/${name}-agent/instructions.md`, 'You proof.\n');
  }
  return folder;
}

/** What `mill` of `builtins` lists as its `spec.addOns`: `entries` as the manifest writes them, none to list nothing. */
export function listing(builtins: string, entries: readonly Record<string, unknown>[] | undefined) {
  const file = path.join(builtins, 'mill', 'nemia.yaml');
  const doc = parse(fs.readFileSync(file, 'utf8'));
  if (entries === undefined) delete doc.spec.addOns;
  else doc.spec.addOns = entries;
  fs.writeFileSync(file, stringify(doc, { lineWidth: 0 }));
  return path.join(builtins, 'mill');
}

/** The manifest of the template `dir`, its spec changed by `change`, which is given the spec as it reads and may edit it. */
export function respecified(dir: string, change: (spec: Record<string, unknown> & { settings?: Record<string, unknown> }) => void) {
  const file = path.join(dir, 'nemia.yaml');
  const doc = parse(fs.readFileSync(file, 'utf8'));
  change(doc.spec);
  fs.writeFileSync(file, stringify(doc, { lineWidth: 0 }));
}

/**
 * `mill` as it was before its second major, in the folder `dir` it was exported into: at 0.9.0, declaring `remote` (a boolean) and
 * `proofCommand`, which `proof` and `rival` declare too.
 * @param dir The template's folder.
 * @param proofCommand Whether it declares `proofCommand`, which a factory that has `proof` or `rival` at it cannot render with.
 */
export function millBefore(dir: string, proofCommand = true) {
  respecified(dir, (spec) => {
    spec.version = '0.9.0';
    spec.settings = {
      ...spec.settings,
      remote: { type: 'boolean', description: 'Whether the proof runs remotely.', default: false },
      ...(proofCommand && { proofCommand: { type: 'string', description: 'What the proof runs.', default: 'true' } }),
    };
  });
}

/**
 * `mill` at the version `version`, in its folder `dir`: `remote` and `proofCommand` no longer declared by it, and the declaration
 * `upgrade` under `spec.upgrade` (none to give none).
 * @param dir The template's folder.
 * @param upgrade What the version declares, as the manifest writes it.
 * @param version The version it is at.
 */
export function millAfter(dir: string, upgrade: Record<string, unknown> | undefined, version = '1.0.0') {
  respecified(dir, (spec) => {
    spec.version = version;
    delete spec.settings?.remote;
    delete spec.settings?.proofCommand;
    if (upgrade === undefined) delete spec.upgrade;
    else spec.upgrade = upgrade;
  });
}

/** What a template's second major declares: its factory's `remote` setting picks `proof` where it was on and `rival` where off. */
export const REMOTE_PICKS = {
  addOns: [
    { name: 'proof', whenSetting: { remote: true } },
    { name: 'rival', whenSetting: { remote: false } },
  ],
  removedSettings: ['remote'],
};
