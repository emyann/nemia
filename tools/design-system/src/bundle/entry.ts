/**
 * The bundle's entry, generated from the checkout: the kit's door, what its cards take past it (`PAST_DOOR`, `kit-map.json`) and the
 * look's door and the shared parts' (`ui/parts`), a named export for each story file of the board whose folder holds a component of the
 * file's own name, `NemiaRoot` over the stories' own stage (`.storybook/stage.tsx`), the board's icons as `Icons`, the shared packages'
 * namespaces (each the names the stories import from it), and `__m`, every module of the board and of the kit a story reaches, by its key
 * (`keyOf`).
 */
import fs from 'node:fs';
import path from 'node:path';
import * as esbuild from 'esbuild';
import { KIT_MAP } from '../kit/cards.ts';
import { REPO, SRC, STORYBOOK, UI_SRC, WORK, writeIn } from '../paths.ts';
import type { BoardStory } from '../stories/stories.ts';
import { esbuildBase, pageGlobals, SHARED } from './page.ts';
import { keyOf, kitSources, seams, sharedNamesOf } from './seams.ts';

/**
 * What a story file of the board gives the bundle: the file, whether the bundle exports a component of its name, from which file of the
 * repository, and whether that file is a door of parts (the look's, or the shared parts').
 */
export type BoardPart = BoardStory & { readonly component: boolean; readonly from: string | null; readonly door: boolean };

/** The look's door, which exports its parts. */
const LOOK_DOOR = path.join(SRC, 'components', 'look', 'index.ts');

/** The door of the parts more than one surface draws. */
const PARTS_DOOR = path.join(UI_SRC, 'parts', 'index.ts');

/** The kit's door. */
const KIT_DOOR = path.join(UI_SRC, 'ds', 'index.ts');

/**
 * Every module of the board a story reaches, and every file a story is bundled with that imports a shared package, found by bundling
 * every story file once with the seams collecting them.
 */
const reached = async (stories: readonly BoardStory[], inert: string) => {
  const seen = new Set<string>();
  const sharers = new Set<string>();
  const contents = stories.map((story, i) => `import * as s${i} from ${JSON.stringify(story.file)}; console.log(s${i});`).join('\n');
  await esbuild.build({
    ...esbuildBase,
    minify: false,
    stdin: { contents, resolveDir: SRC, loader: 'js' },
    format: 'esm',
    plugins: [pageGlobals, seams({ inert, seen, sharers })],
  });
  return { modules: [...seen].toSorted(), sharers };
};

/** The module beside a story file that exports the file's own name, if the stories reach it. */
const namedFor = (story: BoardStory, modules: readonly string[]) => {
  const declared = new RegExp(`export (?:async )?(?:function|const|class) ${story.base}\\b|export \\{[^}]*\\b${story.base}\\b[^}]*\\}`);
  const beside = ['.tsx', '.ts']
    .map((ext) => path.join(path.dirname(story.file), `${story.base}${ext}`))
    .find((file) => fs.existsSync(file));
  return beside && modules.includes(beside) && declared.test(fs.readFileSync(beside, 'utf8')) ? beside : null;
};

/** Whether `door`, the text of a door of parts, exports a part of `name`. */
const inDoor = (name: string, door: string) =>
  new RegExp(`^export \\{[^}]*(?<![A-Za-z] )\\b${name}\\b(?=[,} ])[^}]*\\} from`, 'm').test(door.replace(/\btype \w+,?/g, ''));

/**
 * Each story file with the component the bundle exports for it.
 * @param stories the board's story files.
 * @param modules the board's modules the stories reach.
 */
const boardPartsOf = (stories: readonly BoardStory[], modules: readonly string[]) => {
  const doors = [LOOK_DOOR, PARTS_DOOR].map((file) => ({ file, text: fs.readFileSync(file, 'utf8') }));
  return stories.map((story) => {
    const door = doors.find(({ file, text }) => path.dirname(file) === path.dirname(story.file) && inDoor(story.base, text));
    const from = door?.file ?? namedFor(story, modules);
    return { ...story, component: from !== null, from: from && path.relative(REPO, from), door: door !== undefined } satisfies BoardPart;
  });
};

/**
 * The names a door re-exports by value, under the name it gives each.
 * @param door the door's text.
 */
export const doorNames = (door: string) =>
  [...door.matchAll(/^export \{([^}]*)\}/gm)].flatMap(([, list = '']) =>
    list
      .split(',')
      .map((part) => part.trim())
      .filter((part) => part && !/^type\s/.test(part))
      .map((part) => part.split(/\s+as\s+/).at(-1) ?? ''),
  );

/**
 * A line for each door of the board's that exports a name the kit's door exports too, naming those: two `export *` of one name export
 * neither, and the name is the board's until its own part goes.
 */
const boardsOwn = () => {
  const kit = new Set(doorNames(fs.readFileSync(KIT_DOOR, 'utf8')));
  return [LOOK_DOOR, PARTS_DOOR].flatMap((door) => {
    const names = doorNames(fs.readFileSync(door, 'utf8')).filter((name) => kit.has(name));
    return names.length > 0 ? [`export { ${names.join(', ')} } from ${JSON.stringify(door)};`] : [];
  });
};

/** NemiaRoot: the children on the stories' stage, under a router in memory and a query client of their own. */
const ROOT = (stage: string) => `
import { createContext, createElement, useContext, type ReactNode } from 'react';
import { Routed } from ${JSON.stringify(stage)};

const Given = createContext<ReactNode>(null);

function Children() {
  return useContext(Given);
}

/**
 * Wraps content the way the board's stories are drawn: a router of its own over a history kept in memory, React Aria's router provider
 * over it, a query client that waits before no retry, the look's ground with its scan lines, and the scroll marks the board's frame writes.
 * @param children what is drawn.
 * @param at the address the router opens on; default "/".
 * @param marked marks what scrolls while it scrolls; default true.
 */
export function NemiaRoot({ children, at = '/', marked = true }: { children?: ReactNode; at?: string; marked?: boolean }) {
  return createElement(Given.Provider, { value: children }, createElement(Routed, { Story: Children, at, marked }));
}
`;

/**
 * Writes the entry, NemiaRoot's module, the icons' module and a module per shared package into the work folder, and says the entry's
 * path, what each story file gives the bundle and each shared namespace with the names it holds.
 * @param stories the board's story files.
 * @param inert the module the stories' outside imports resolve to.
 * @param icons the lucide icons the board imports.
 * @param kit the folder holding the kit's `stories/`, whose imports of a shared package its namespace holds too.
 */
export const writeEntry = async (stories: readonly BoardStory[], inert: string, icons: readonly string[], kit: string) => {
  const { modules, sharers } = await reached(stories, inert);
  const taken = sharedNamesOf([...sharers, ...kitSources(kit)]);
  const shared = Object.entries(SHARED).map(([name, space]) => {
    const names = taken.get(name) ?? [];
    const file = path.join(WORK, 'shared', `${space}.ts`);
    writeIn(file, names.length ? `export { ${names.join(', ')} } from ${JSON.stringify(name)};\n` : 'export {};\n');
    return { space, from: name, names, file };
  });
  const parts = boardPartsOf(stories, modules);
  const root = path.join(WORK, 'NemiaRoot.tsx');
  const iconsFile = path.join(WORK, 'icons.ts');
  writeIn(root, ROOT(path.join(STORYBOOK, 'stage.tsx')));
  writeIn(iconsFile, `export { ${icons.join(', ')} } from 'lucide-react';\n`);
  const named = parts.filter((part) => part.from !== null && !part.door);
  const lines = [
    `export * from ${JSON.stringify(KIT_DOOR)};`,
    ...Object.entries(KIT_MAP.PAST_DOOR).map(
      ([name, file]) => `export { ${name} } from ${JSON.stringify(path.join(path.dirname(KIT_DOOR), file))};`,
    ),
    `export * from ${JSON.stringify(LOOK_DOOR)};`,
    `export * from ${JSON.stringify(PARTS_DOOR)};`,
    ...boardsOwn(),
    ...named.map((part) => `export { ${part.base} } from ${JSON.stringify(path.join(REPO, part.from ?? ''))};`),
    `export { NemiaRoot } from ${JSON.stringify(root)};`,
    `export * as Icons from ${JSON.stringify(iconsFile)};`,
    ...shared.map(({ space, file }) => `export * as ${space} from ${JSON.stringify(file)};`),
    ...modules.map((file, i) => `import * as m${i} from ${JSON.stringify(file)};`),
    '/** Every module of the board a story reaches, by its path under src: a card takes its imports from here. */',
    'export const __m = {',
    ...modules.map((file, i) => `  ${JSON.stringify(keyOf(file))}: m${i},`),
    '};',
  ];
  const entry = path.join(WORK, 'entry.ts');
  writeIn(entry, `${lines.join('\n')}\n`);
  return { entry, parts, modules, shared };
};
