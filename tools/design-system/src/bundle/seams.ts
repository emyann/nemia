/**
 * The seam between a story and the page's bundle. A story's import of a module of the board (`apps/web/src`) or of the kit (`ui/ds`)
 * resolves to that module's one instance in the bundle (`window.Nemia.__m[<path>]`), never to a second copy: a context, a query key or a
 * store read through two copies would not meet. The shared packages resolve to their namespaces of `window.Nemia`, the kit's package name
 * to the bundle itself, and what a story takes from Storybook, Vitest and MSW to inert stand-ins, exported by the names the stories
 * import, since a bundled import is bound by name.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { Plugin, PluginBuild } from 'esbuild';
import { SRC, STORYBOOK, UI_SRC } from '../paths.ts';
import { STORY, storyFiles } from '../stories/stories.ts';
import { SHARED, literal } from './page.ts';

/** What a story takes from outside the board that no card runs: Storybook, Vitest and MSW. */
const OUTSIDE = /^(@storybook\/|storybook($|\/)|msw($|-|\/)|vitest($|\/)|@vitest\/)/;

/** The names a story imports from outside the board that are always stood in for. */
const ALWAYS = ['fn', 'expect', 'within', 'waitFor', 'userEvent', 'screen', 'http', 'HttpResponse', 'delay'];

/**
 * Each name `text` imports by value from a package `OUTSIDE` matches.
 * @param text a source file's text.
 */
const outsideNames = (text: string) =>
  [...text.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g)]
    .filter(([, , from]) => OUTSIDE.test(from ?? ''))
    .flatMap(([, list]) =>
      (list ?? '')
        .split(',')
        .map((part) => part.trim())
        .filter((part) => part && !/^type\s/.test(part))
        .map((part) => part.split(/\s+as\s+/)[0] ?? ''),
    )
    .filter((name) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name));

/** Every TypeScript file under `dir`. */
const sourcesUnder = (dir: string) =>
  fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name))
    .map((entry) => path.join(entry.parentPath, entry.name));

/**
 * The kit's story files and their helpers.
 * @param kit the folder holding the kit's `stories/`.
 */
export const kitSources = (kit: string) => sourcesUnder(path.join(kit, 'stories'));

/** Every source a story is bundled with: the board's stories, its Storybook's files and the kit's stories. */
const sourcesOfStories = (kit: string) => [...storyFiles(path.join(SRC, 'components')), ...sourcesUnder(STORYBOOK), ...kitSources(kit)];

/** An import of one of the shared packages, by its exact name. */
const SHARED_IMPORT = new RegExp(`^(${Object.keys(SHARED).map(literal).join('|')})$`);

/** An import or a re-export with a `from`: its clause and the module it names. */
const FROM = /\b(?:import|export)\s+((?:(?!\b(?:import|export)\b)[^'";])*?)\s*from\s*['"]([^'"]+)['"]/g;

/**
 * Each shared package `text` takes by value, with the name it takes; refused where it takes one whole (a namespace, a default, a
 * re-export of everything), since the namespace of `window.Nemia` it reads holds only the names the stories import.
 * @param text a source file's text.
 * @param file its path, named in a refusal.
 */
export const sharedNamesIn = (text: string, file: string) =>
  [...text.matchAll(FROM)]
    .filter(([, clause = '', from = '']) => SHARED_IMPORT.test(from) && !/^type\s/.test(clause.trim()))
    .flatMap(([, clause = '', from = '']) => {
      const listed = /^\{([^}]*)\}$/.exec(clause.trim());
      if (!listed)
        throw new Error(
          `${file} takes ${from} as \`${clause.trim()}\`: import each name it uses (\`import { … } from '${from}'\`), so the bundle's namespace holds it`,
        );
      return (listed[1] ?? '')
        .split(',')
        .map((part) => part.trim())
        .filter((part) => part && !/^type\s/.test(part))
        .map((part) => [from, part.split(/\s+as\s+/)[0] ?? ''] as const);
    });

/**
 * The names the stories import from each shared package, sorted, an empty list for a package none imports.
 * @param files the files that may import one: those the board's stories reach, and the kit's.
 */
export const sharedNamesOf = (files: Iterable<string>) => {
  const taken = new Map(Object.keys(SHARED).map((name) => [name, new Set<string>()]));
  for (const file of files) for (const [from, name] of sharedNamesIn(fs.readFileSync(file, 'utf8'), file)) taken.get(from)?.add(name);
  return new Map([...taken].map(([name, names]) => [name, [...names].toSorted()]));
};

/**
 * The inert module every outside import resolves to: a stand-in that answers every property and call with itself, exported under each
 * name a story imports, `fn` a spy-like stand-in that runs the implementation it is given.
 * @param kit the folder holding the kit's `stories/`.
 */
export const inertModule = (kit: string) => {
  const names = new Set([...ALWAYS, ...sourcesOfStories(kit).flatMap((file) => outsideNames(fs.readFileSync(file, 'utf8')))]);
  return [
    'const mock = (impl) => { const f = (...a) => (impl ? impl(...a) : undefined); return new Proxy(f, { get: (t, k) => (k in t ? t[k] : typeof k === "symbol" || k === "then" ? undefined : () => mock(impl)) }); };',
    'const inert = new Proxy(function () {}, { get: (t, k) => (typeof k === "symbol" || k === "then" ? undefined : inert), apply: () => inert, construct: () => inert });',
    'export default inert;',
    ...[...names].filter((name) => name !== 'fn').map((name) => `export const ${name} = inert;`),
    'export const fn = mock;',
  ].join('\n');
};

/** Whether `file` is a module of the kit's package. */
const inUi = (file: string) => file.startsWith(`${UI_SRC}/`);

/**
 * A module's key in `__m`, its extension dropped: its path under the board's `src`, or the kit's as an import names it, `ui/ds/…`.
 * @param file the module's absolute path.
 */
export const keyOf = (file: string) =>
  (inUi(file) ? `ui/${path.relative(UI_SRC, file)}` : path.relative(SRC, file)).replace(/\.(tsx?|mjs|js)$/, '');

/** What `seams` is told. */
export type SeamOptions = {
  readonly inert: string;
  readonly seen?: Set<string>;
  readonly sharers?: Set<string>;
  readonly kit?: boolean;
  readonly exported?: readonly string[];
  readonly extra?: (virtual: (filter: RegExp, contents: (asked: string) => string, resolveDir?: string) => void) => void;
};

/** Registers a module whose contents `contents` writes for every import `filter` matches. */
const virtualOf = (build: PluginBuild) => (filter: RegExp, contents: (asked: string) => string, resolveDir?: string) => {
  const namespace = `seam-${String(filter)}`;
  build.onResolve({ filter }, (asked) => ({ path: asked.path, namespace }));
  build.onLoad({ filter: /.*/, namespace }, (asked) => ({ contents: contents(asked.path), loader: 'js', resolveDir }));
};

/** Has an import of the board's own modules or the kit's, but a story and a stylesheet, read its one instance in the bundle. */
const boardModules = (build: PluginBuild, seen: Set<string> | undefined) => {
  build.onResolve({ filter: /^(\.|@\/|ui\/)/ }, async (asked) => {
    if (asked.pluginData?.seamed || (asked.namespace !== 'file' && asked.namespace !== '')) return undefined;
    const found = await build.resolve(asked.path, {
      resolveDir: asked.resolveDir,
      kind: asked.kind,
      importer: asked.importer,
      pluginData: { seamed: true },
    });
    const own = found.path.startsWith(`${SRC}/`) || inUi(found.path);
    if (found.errors.length || !own || STORY.test(found.path) || found.path.endsWith('.css')) return undefined;
    seen?.add(found.path);
    return { path: keyOf(found.path), namespace: 'board-module' };
  });
  build.onLoad({ filter: /.*/, namespace: 'board-module' }, (asked) => ({
    contents: `module.exports = window.Nemia.__m[${JSON.stringify(asked.path)}];`,
    loader: 'js',
  }));
};

/**
 * The plugin a story is bundled under.
 * @param options what the stories read: the inert module, the set the board's modules a story reaches are collected in (discovery), the
 * set the files that import a shared package are collected in (discovery),
 * whether the story is the kit's (it reaches the bundle by the kit's package name alone), the bundle's export names, and further
 * virtual modules.
 */
export const seams = (options: SeamOptions) =>
  ({
    name: 'story-seams',
    setup(build) {
      const virtual = virtualOf(build);
      const exported = options.exported ?? [];
      virtual(/^@french-tech-homies\/design-system(\/.*)?$/, (asked) =>
        [
          'const k = window.Nemia;',
          ...exported.map((name) => `export const ${name} = k.${name};`),
          `export default k[${JSON.stringify(asked.split('/').pop())}];`,
        ].join('\n'),
      );
      const sharers = options.sharers;
      if (sharers)
        build.onResolve({ filter: SHARED_IMPORT }, (asked) => {
          sharers.add(asked.importer);
          return undefined;
        });
      for (const [name, space] of Object.entries(SHARED))
        virtual(new RegExp(`^${literal(name)}$`), () => `module.exports = window.Nemia.${space};`);
      virtual(OUTSIDE, () => options.inert);
      options.extra?.(virtual);
      if (!options.kit) boardModules(build, options.seen);
    },
  }) satisfies Plugin;
