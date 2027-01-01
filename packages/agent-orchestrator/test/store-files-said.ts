/**
 * The names the code joins to the store's root, read off its sources, so that what stays in files (`STORE_FILES`) is held to the code and
 * not to a list kept by hand: `filesUnsaid` names each one the document would leave out, with the file that joins it. A name is the first
 * after the root in a `path.join` or a `path.resolve`: a literal, a constant in capitals or a template made of them. The root is what the
 * code calls it: `home`, `root`, what `wfRoot` or `storeRoot` answers, or `StoreRoot` yielded. Not seen: a root under another name, and
 * what is joined below the first name.
 */
import fs from 'node:fs';
import path from 'node:path';
import { REPOSITORY_HOLDER } from '../src/skills/read.store.ts';
import { STORE_FILES } from '../src/store-files/index.ts';

const ROOT = path.join(import.meta.dirname, '..', '..', '..');

/** The folders whose code joins names to the store's root, from the repository's root. */
const SOURCES = ['packages/agent-orchestrator/src', 'packages/agent-orchestrator/place', 'apps/api/src', 'apps/cli/src'];

/** The names joined to a `home` or a `root` that is another folder, and which. */
export const NOT_THE_STORE: Readonly<Record<string, string>> = {
  '.cache': "a person's home",
  '.config': "a person's home",
  '.local': "a person's home",
  [REPOSITORY_HOLDER]: "a factory's home",
  '.mcp.json': "a plugin's root",
  '{PLUGIN_MARKETPLACE_FILE}': "a plugin's root",
  '.worktreeinclude': "a repository's root",
  agents: 'a root of workflows',
  skills: 'a root of workflows, or a home',
  given: "a run's folder",
  bin: "a release's folder",
};

/** A source: its path from the repository's root, and its text. */
export type Source = { readonly file: string; readonly text: string };

/** The sources of the folders that join names to the store's root, their tests left out. */
export const sourcesRead = () =>
  SOURCES.flatMap((folder) =>
    fs
      .readdirSync(path.join(ROOT, folder), { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.ts') && !file.includes('.test.'))
      .map(
        (file) => ({ file: path.posix.join(folder, file), text: fs.readFileSync(path.join(ROOT, folder, file), 'utf8') }) satisfies Source,
      ),
  );

/** A constant in capitals that holds a text: its name, and the text in quotes or in backticks. */
const CONSTANT = /^(?:export )?const ([A-Z][A-Z0-9_]*) = (?:'([^']+)'|`([^`]+)`);/gm;

/** A join whose first part is the store's root as the code calls it: the name after it, as a literal, a constant or a template. */
const JOINED =
  /path\.(?:join|resolve)\(\s*(?:(?:\w+\.|\w+ \?\? )*(?:home|root)|(?:wfRoot|storeRoot)\([^()]*\)|yield\* StoreRoot|path\.resolve\((?:home|root)\)),\s*(?:'([^']+)'|([A-Z][A-Z0-9_]*)\b|`([^`]+)`)/g;

/** A name joined to the store's root, and the file that joins it. */
type Joined = { readonly name: string; readonly file: string };

/**
 * The names `sources` join to the store's root. A constant is read as the text it holds, a harness's own name as `<harness>`, and one
 * that holds no text stays as `{NAME}`. A hidden name made in part as the code runs is the file a write makes before it is renamed.
 * @param sources The sources read.
 */
export const joinedNames = (sources: readonly Source[]) => {
  const held = new Map<string, string>([['DEFAULT_HARNESS', '<harness>']]);
  for (const { text } of sources)
    for (const [, name = '', quoted, template] of text.matchAll(CONSTANT)) if (!held.has(name)) held.set(name, quoted ?? template ?? '');
  const once = (text: string) => text.replace(/\$\{([A-Z][A-Z0-9_]*)\}/g, (_, name: string) => held.get(name) ?? `{${name}}`);
  const filled = (text: string) => once(once(text));
  return sources.flatMap(({ file, text }) =>
    [...text.matchAll(JOINED)]
      .map(([, literal, constant, template]) => literal ?? filled(constant === undefined ? (template ?? '') : `\${${constant}}`))
      .filter((name) => !(name.startsWith('.') && name.includes('${')))
      .map((name) => ({ name: name.split('/')[0] ?? name, file }) satisfies Joined),
  );
};

/**
 * The names of `joined` that no path of `STORE_FILES` is or is under, each with the file that joins it: what the document would leave
 * unsaid.
 * @param joined The names the code joins to the store's root.
 */
export const filesUnsaid = (joined: readonly Joined[]) => {
  const said = new Set(Object.keys(STORE_FILES).map((at) => at.split('/')[0]));
  return [
    ...new Set(
      joined.filter(({ name }) => !said.has(name) && NOT_THE_STORE[name] === undefined).map(({ name, file }) => `${name}, in ${file}`),
    ),
  ];
};
