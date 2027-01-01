/** A template or an add-on as an earlier version shipped it, read from git's history: a clone without history refuses here, saying so. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { TEMPLATES } from './template.ts';

/** The repository's root, which holds the history. */
const ROOT = path.join(TEMPLATES, '..', '..');

/** `git <args>` in the repository's root: its output. */
const git = (...args: string[]) => {
  const ran = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (ran.status !== 0)
    throw new Error(
      `git ${args.join(' ')} failed: ${ran.stderr.trim()}; this test reads an earlier version from git's history, so it needs a clone with all of it (fetch-depth: 0)`,
    );
  return ran.stdout;
};

/**
 * The shipped sdlc in a folder made one this Nemia reads: its manifest without the `radius:` block, which a template may no longer write.
 * What is asked of an old sdlc here is what its upgrade does, never that block. An add-on, or an sdlc before the block, is left as it is.
 * @param folder The template's folder, its `nemia.yaml` in it.
 */
export function withoutRadius(folder: string) {
  const manifest = path.join(folder, 'nemia.yaml');
  const text = fs.readFileSync(manifest, 'utf8');
  fs.writeFileSync(manifest, text.replace(/^ {2}radius:\n(?: {4}.*\n)+/m, ''));
  return folder;
}

/**
 * A scratch copy of a template as the newest commit that recorded the version had it.
 * @param template Its name in `released.json`: `sdlc`, or `add-ons/<name>`.
 * @param version The version, or the start of one: `17.`.
 */
export function shippedAt(template: string, version: string) {
  const commits = git('log', '--format=%H', '--', 'packages/templates/released.json').split('\n').filter(Boolean);
  const found = commits.find((commit) => {
    const recorded = JSON.parse(git('show', `${commit}:packages/templates/released.json`)) as Record<string, { version?: string }>;
    return recorded[template]?.version?.startsWith(version) === true;
  });
  assert.ok(found, `no commit of this history records ${template} ${version}: a clone without its history cannot run this test`);
  const folder = scratch('nemia-shipped-');
  const archive = spawnSync('git', ['archive', found, `packages/templates/${template}`], { cwd: ROOT, maxBuffer: 256 * 1024 * 1024 });
  assert.equal(archive.status, 0, String(archive.stderr));
  const untar = spawnSync('tar', ['-x', '-C', folder, '--strip-components=2'], { input: archive.stdout });
  assert.equal(untar.status, 0, String(untar.stderr));
  return withoutRadius(path.join(folder, template));
}
