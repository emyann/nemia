/**
 * The check of the built site (`built.ts`), which `npm run build` runs on what `astro build` wrote: it is made to refuse on a
 * fixture `dist/` here, since the build that proves it over the real site is the repository's own, run by a round's check and by
 * the landing, never by this file.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { faultsOf, PAGES } from '../built.ts';
import { COUNTER } from '../src/analytics.ts';
import { REPOSITORY } from '../src/landing/copy.ts';
import { scratch } from 'test-kit/scratch';

/** The script that counts a page's visits, as the build writes it. */
const COUNTED = `<script defer src="${COUNTER.src}"></script>`;

/** The map page's link to a file it cites, as the build writes it. */
const LINKED = `<a href="${REPOSITORY}/blob/main/docs/architecture.md"><code>docs/architecture.md</code></a>`;

/** The words three pages are asked for. */
const WORDS: Record<string, string> = { cli: '<h2 id="nemia-start">nemia start</h2>', database: 'effect_sql_migrations', map: LINKED };

/** A built page holding `figures`, each the words of one SVG. */
const page = (figures: string[], text = '') =>
  `<html><head>${COUNTED}</head><body>${text}${figures.map((words) => `<svg viewBox="0 0 10 10"><title>${words}</title></svg>`).join('')}</body></html>`;

/**
 * A fixture `dist/` as the build writes it: every page, the lifecycle on the runtime's, Nemia's machine on hers, a proposal's on its,
 * the models on theirs, a sequence.
 */
const built = (figuresOf: Record<string, string[]> = {}) => {
  const dist = scratch('docs-built-');
  const drawn: Record<string, string[]> = {
    runtime: ['a task waits in input-required'],
    nemia: ['a folder is untrusted'],
    model: ['a task counts its AttemptNumber', 'a step counts its TryNumber'],
    'how-a-run-lives': ['a run files its first step'],
    proposals: ['a write refused midway'],
    ...figuresOf,
  };
  for (const name of PAGES) {
    fs.mkdirSync(path.join(dist, 'docs', name), { recursive: true });
    fs.writeFileSync(path.join(dist, 'docs', name, 'index.html'), page(drawn[name] ?? [], WORDS[name]));
  }
  fs.writeFileSync(path.join(dist, 'index.html'), `${COUNTED}<div data-run data-state="gate"></div>`);
  return dist;
};

test('REFUSED: a page not built, one whose visits are not counted, a figure printing its style, a map with no link to the repository, a machine or a model lost and a machine on two pages', () => {
  assert.deepEqual(faultsOf(built()), [], 'the site as the build writes it');
  const whole = built();
  fs.rmSync(path.join(whole, 'docs', 'how-a-run-lives'), { recursive: true });
  fs.rmSync(path.join(whole, 'docs', 'glossary'), { recursive: true });
  assert.deepEqual(faultsOf(whole), ['these pages are not built: how-a-run-lives, glossary'], 'named in the sidebar’s order');
  assert.deepEqual(faultsOf(built({ runtime: [] })), ['the lifecycle is drawn on no page, not on runtime alone']);
  assert.deepEqual(
    faultsOf(built({ map: ['a task waits in input-required'] })),
    ['the lifecycle is drawn on map, runtime, not on runtime alone'],
    'a second home is refused as a lost one is',
  );
  assert.deepEqual(faultsOf(built({ nemia: ['a folder is trusted'] })), ["Nemia's machine is drawn on no page, not on nemia alone"]);
  assert.deepEqual(faultsOf(built({ 'how-a-run-lives': [] })), ['how a run lives draws no sequence']);
  assert.deepEqual(faultsOf(built({ proposals: [] })), ["a proposal's machine is drawn on no page, not on proposals alone"]);
  assert.deepEqual(faultsOf(built({ model: ['a task counts its AttemptNumber'] })), [
    "the orchestrator's model is drawn on no page, not on model alone",
  ]);
  const homeless = built();
  fs.rmSync(path.join(homeless, 'index.html'));
  assert.equal(faultsOf(homeless).length, 1, 'a site with no home page is named');
  const bare = built();
  fs.writeFileSync(path.join(bare, 'docs', 'database', 'index.html'), page([]));
  assert.equal(faultsOf(bare).length, 1, 'a database page with no tables is named');
  const unlisted = built();
  fs.writeFileSync(path.join(unlisted, 'docs', 'cli', 'index.html'), page([]));
  assert.equal(faultsOf(unlisted).length, 1, 'a commands page with no command is named');
  const unlinked = built();
  fs.writeFileSync(path.join(unlinked, 'docs', 'map', 'index.html'), page([], '<code>docs/architecture.md</code>'));
  assert.equal(faultsOf(unlinked).length, 1, 'a map page whose paths are no links is named');
  const uncounted = built();
  fs.writeFileSync(path.join(uncounted, 'index.html'), '<div data-run data-state="gate"></div>');
  assert.deepEqual(faultsOf(uncounted), ['no visit is counted on the home page: give its head the script of src/analytics.ts']);
  const styled = built();
  fs.writeFileSync(path.join(styled, 'docs', 'map', 'index.html'), `${COUNTED}${LINKED}<figure set:html="<svg/>"></figure>`);
  assert.deepEqual(faultsOf(styled), ["a figure of map prints its style as an attribute: draw it through the site's stylesheet"]);
});
