/**
 * A factory's rules on disk: `RULES.md` in the folder the store keeps for the factory (`rulesFolder`), or in its tree when it was made from
 * a template (`rulesFile`) — read (`readRules`), written (`writeRules`) and cleared (`clearRules`), this file being its one writer. The
 * folder is removed whole with its factory, by `nemia delete factories/<name>`. And what a read of one of the factory's
 * workflow folders is handed
 * (`factoryFills`): its hires for that workflow and its rules, built here for the start, the board's listing and a run's read alike.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileReads } from '../../file-reads/file-reads.store.ts';
import { factoryNameRefusal, fillsOf, workedOn, type Factory } from '../factory.ts';
import { Conflict, Invalid } from '../../refusal/refusal.ts';
import { factoryRulesRefusal, FACTORY_RULES_FILE, rulesFile } from './rules.ts';
import { digestOf } from '../../revisions/revisions.ts';

/**
 * A factory's rules as they read: the words, trimmed, null where there is no file or a blank one; and why the file there cannot be told,
 * null where it can — a link, anything that is no file, a read that fails, a frontmatter block (the words given beside it, to be mended).
 */
export type RulesRead = { words: string | null; error: string | null };

/**
 * The folder the store keeps for the factory `name`, beside its file: `$WF_ROOT/factories/<name>`. Refused: a bad name (`Invalid`).
 * @param home The store's root ($WF_ROOT).
 * @param name The factory's name.
 */
export const rulesFolder = (home: string, name: string) => rulesFolderAt(home, name);

/**
 * The folder the store `home` keeps for the factory `name` (`rulesFolder`). Refused: a bad name (`Invalid`).
 * @param home The store's root.
 * @param name The factory's name.
 */
function rulesFolderAt(home: string, name: string) {
  const bad = factoryNameRefusal(name);
  if (bad) throw new Invalid({ message: bad, details: { kind: 'Factory', name } });
  return path.join(home, 'factories', name);
}

/**
 * The file the rules of `factory` are kept in (`rulesFile`): its tree's, or the store's folder's for its name.
 * @param home The store's root ($WF_ROOT).
 * @param factory The factory: its name, and its tree where it was made from a template.
 */
export const rulesAt = (home: string, factory: Pick<Factory, 'name' | 'tree'>) => rulesFile(factory, rulesFolder(home, factory.name));

/**
 * The file the rules of `factory` are kept in, in the store `home` (`rulesAt`).
 * @param home The store's root.
 * @param factory The factory: its name, and its tree where it was made from a template.
 */
export const rulesAtHome = (home: string, factory: Pick<Factory, 'name' | 'tree'>) => rulesFile(factory, rulesFolderAt(home, factory.name));

/**
 * The rules kept at `file`, read afresh (`RulesRead`). A link is not read: the store keeps its own file, and words read through a link
 * would change with what it points at. Nothing is written, and nothing thrown.
 * @param file The path of the rules' file.
 */
export function readRules(file: string) {
  const stat = fileReads.lstatSync(file, { throwIfNoEntry: false });
  if (!stat) return { words: null, error: null };
  if (stat.isSymbolicLink())
    return { words: null, error: `${file} is a link, and the store keeps its own file: write the rules again to replace it.` };
  if (!stat.isFile()) return { words: null, error: `${file} is not a file: remove it, and write the rules again.` };
  try {
    const text = fileReads.readFileSync(file, 'utf8');
    return { words: text.trim() || null, error: factoryRulesRefusal(file, text) ?? null };
  } catch (err) {
    return { words: null, error: `${file} does not read: ${(err as Error).message}` };
  }
}

/**
 * The rules of `factory` as a session of it is to hold them now: the words, empty where it has none; null where they cannot be told — a
 * file that does not read as rules, or the tree of a factory made from a template not there, which says nothing of its rules.
 * @param home The store's root ($WF_ROOT).
 * @param factory The factory: its name, and its tree where it was made from a template.
 */
export function rulesNow(home: string, factory: Pick<Factory, 'name' | 'tree'>) {
  const file = rulesAt(home, factory);
  const { words, error } = readRules(file);
  if (error !== null) return null;
  if (words === null && factory.tree !== undefined && !fs.existsSync(path.dirname(file))) return null;
  return words ?? '';
}

/**
 * What a factory's rules hold, as one word, or `null` for a factory with no rules — no file, or a blank one. A digest of the words as they
 * read and of why they cannot be told (`readRules`), so mending a rules file that does not read moves it, as editing the words does. It is
 * the fourth kind a run resolves, beside its workflow folder, its agents and its skills (`revisions/pin.verb.ts`).
 * @param home The store's root ($WF_ROOT).
 * @param factory The factory: its name, and its tree where it was made from a template.
 */
export function rulesVersion(home: string, factory: Pick<Factory, 'name' | 'tree'>) {
  const { words, error } = readRules(rulesAt(home, factory));
  if (words === null && error === null) return null;
  return digestOf([FACTORY_RULES_FILE, words, error]);
}

/**
 * What a read of the folder of `workflow` in `factory` is handed (`Fills`), read now: the agents the factory hires into its steps
 * (`fillsOf`), the values of its settings, and its rules where their file reads and is not blank. `error` is why the rules file cannot be
 * told (`readRules`), null
 * where it can or there is none: a start refuses on it, and a read that only loads leaves the rules out. Refused: a name that is no slug
 * (`rulesFolder`, `Invalid`).
 * @param home The store's root ($WF_ROOT).
 * @param factory The factory: its name, its hires, its settings, its volumes (whether it works on a repository; true where not given) and
 * its tree where it was made from a template.
 * @param workflow The name of the workflow whose folder is read, whose hires are handed.
 */
export function factoryFills(
  home: string,
  factory: Pick<Factory, 'name' | 'hires' | 'tree' | 'settings'> & { volumes?: Factory['volumes'] },
  workflow: string,
) {
  const { words, error } = readRules(rulesAt(home, factory));
  const rules = error === null && words !== null ? { rules: words } : {};
  const settings = factory.settings === undefined ? {} : { settings: factory.settings };
  const repository = factory.volumes === undefined || workedOn({ volumes: factory.volumes }).length > 0;
  return { fills: { factory: factory.name, workflow, agents: fillsOf(factory.hires, workflow), repository, ...rules, ...settings }, error };
}

/**
 * `words` written as the rules of `factory`, trimmed, and the file. A link at the file is replaced, never written through. Refused,
 * writing nothing: blank words and a frontmatter block (`Invalid`), and a tree not rendered yet (`Conflict`), which a write would leave
 * unseeded.
 * @param home The store's root ($WF_ROOT).
 * @param factory The factory: its name, and its tree where it was made from a template.
 * @param words The rules' words, written trimmed.
 */
export const writeRules = (home: string, factory: Pick<Factory, 'name' | 'tree'>, words: string) =>
  rulesWritten(rulesAt(home, factory), factory, words);

/**
 * The rules of `factory` written onto `file`, its rules' file in a store (`rulesAtHome`), refused as `writeRules` refuses.
 * @param file The path of the rules' file, its folder made where it is not there.
 * @param factory The factory: its name, said in a refusal, and its tree where it was made from a template.
 * @param words The rules' words, written trimmed.
 */
export function rulesWritten(file: string, factory: Pick<Factory, 'name' | 'tree'>, words: string) {
  const { name } = factory;
  if (!words.trim())
    throw new Invalid({
      message: `the rules of ${name} are blank. Write the words every agent hired into it is to be told, or clear them: nemia factory words ${name} --clear-rules. Nothing was written.`,
      details: { kind: 'Factory', name, causes: [{ reason: 'FieldValueRequired', field: 'rules' }] },
    });
  const refused = factoryRulesRefusal(file, words);
  if (refused !== undefined)
    throw new Invalid({
      message: `${refused} Nothing was written.`,
      details: { kind: 'Factory', name, causes: [{ reason: 'FieldValueInvalid', field: 'rules' }] },
    });
  const folder = path.dirname(file);
  if (factory.tree !== undefined && !fs.statSync(folder, { throwIfNoEntry: false })?.isDirectory())
    throw new Conflict({
      message: `${name} is made from a template, and its tree is not rendered yet, at ${folder}: start the daemon, nemia up, and write its rules once nemia get factories shows it applied. Nothing was written.`,
      details: { kind: 'Factory', name },
    });
  const there = fs.lstatSync(folder, { throwIfNoEntry: false });
  if (there && !there.isDirectory()) fs.rmSync(folder, { force: true });
  fs.mkdirSync(folder, { recursive: true });
  fs.rmSync(file, { recursive: true, force: true });
  fs.writeFileSync(file, words.trim() + '\n');
  return file;
}

/**
 * The rules of `factory` removed, whatever is at their file: whether there was anything.
 * @param home The store's root ($WF_ROOT).
 * @param factory The factory: its name, and its tree where it was made from a template.
 */
export const clearRules = (home: string, factory: Pick<Factory, 'name' | 'tree'>) => rulesCleared(rulesAt(home, factory));

/**
 * The rules at `file`, its rules' file in a store, removed whatever is there: whether there was anything.
 * @param file The path of the rules' file.
 */
export function rulesCleared(file: string) {
  if (!fs.lstatSync(file, { throwIfNoEntry: false })) return false;
  fs.rmSync(file, { recursive: true, force: true });
  return true;
}
