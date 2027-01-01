/**
 * A step's file written over the one its folder has, the text of what the write does not change left as it was (`stepTextKept`): a render
 * (`renderStep`) has no comment and one spelling of each key, so a file rendered whole would differ from the template it came from in keys
 * nobody changed. Pure.
 */
import { isDeepStrictEqual } from 'node:util';
import {
  blockKept,
  isTextKey,
  MAP_KEYS,
  readFrontmatter,
  renderFrontmatter,
  type FrontmatterPair,
  type FrontmatterValue,
} from '../frontmatter/frontmatter.ts';
import { isHarnessBlock } from '../former/former.ts';
import { tokensOf } from '../keys/index.ts';
import { FRONTMATTER, LIST_KEYS, splitFrontmatter, WorkflowError } from '../step/step.ts';
import { renderStep, type StepDraft } from './step-file.ts';

/** Whether a frontmatter value is a map. */
const isMapped = (value: FrontmatterValue): value is { readonly [key: string]: FrontmatterValue } =>
  typeof value !== 'string' && !Array.isArray(value);

/** A map key's value as `renderStep` writes it, whatever form a file has it in; as it is where the key's reader refuses it. */
function mapRendered(key: string, value: FrontmatterValue) {
  try {
    const drafted = key === 'gate' || key === 'env' || typeof value === 'string' ? value : JSON.stringify(value);
    const { block } = splitFrontmatter(key, renderStep({ name: key, after: [], body: '', [key]: drafted } as unknown as StepDraft));
    return readFrontmatter(key, block ?? '').entries.find((entry) => entry.key === key)?.value ?? value;
  } catch (err) {
    if (err instanceof WorkflowError) return value;
    throw err;
  }
}

/** The value of a step's key in one form, so two spellings a step reads alike compare alike: a list, a context window, a number, a map. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
function inOneForm(key: string, value: FrontmatterValue): FrontmatterValue {
  if (isHarnessBlock(key) && isMapped(value) && value.fence !== undefined && isMapped(value.fence))
    return { ...value, fence: Object.fromEntries(Object.entries(value.fence).map(([name, held]) => [name, inOneForm(name, held)])) };
  if (LIST_KEYS.includes(key) && !isMapped(value))
    return (typeof value === 'string' ? [value] : value.map((item) => (typeof item === 'string' ? item : JSON.stringify(item))))
      .flatMap((items) => items.split(','))
      .map((item) => item.trim())
      .filter(Boolean);
  if (key === 'context' && typeof value === 'string') return String(tokensOf(value) ?? value);
  if (typeof value === 'string' && !isTextKey(key) && value.trim() !== '' && Number.isFinite(Number(value))) return String(Number(value));
  return MAP_KEYS.includes(key) ? mapRendered(key, value) : value;
}

/** The keys of a step's block, each with its value in one form (`inOneForm`). */
const valuesIn = (name: string, block: string) =>
  new Map(readFrontmatter(name, block).entries.map(({ key, value }) => [key, inOneForm(key, value)]));

/** The steps `values` wait on as a step is read: those `after:` lists, and the one `resume:` names. */
const waitedOn = (values: ReadonlyMap<string, FrontmatterValue>) => [
  ...new Set<FrontmatterValue>([values.get('after') ?? [], values.get('resume') ?? []].flat()),
];

/**
 * The block `rendered` with each fence key the file `held` writes at the top level, the former spelling, taken out of its harness's block
 * and said there too, where its value is the one held: the line nobody changed is then kept. One that changed stays in the block, the form
 * a write gives it.
 */
function fenceAsHeld(name: string, held: ReadonlyMap<string, FrontmatterValue>, rendered: string) {
  let lifted = false;
  const pairs = readFrontmatter(name, rendered).entries.flatMap(({ key, value }) => {
    if (!isHarnessBlock(key) || !isMapped(value) || value.fence === undefined || !isMapped(value.fence)) return [[key, value]];
    const { fence, ...rest } = value;
    const same = Object.entries(fence).filter(([own, asked]) => isDeepStrictEqual(held.get(own), inOneForm(own, asked)));
    if (same.length === 0) return [[key, value]];
    lifted = true;
    const left = Object.entries(fence).filter(([own]) => !same.some(([one]) => one === own));
    const block = { ...(left.length > 0 && { fence: Object.fromEntries(left) }), ...rest };
    return [...same, ...(Object.keys(block).length > 0 ? [[key, block]] : [])];
  }) as FrontmatterPair[];
  return lifted ? renderFrontmatter(pairs) : rendered;
}

/**
 * The file a write of a step leaves: each key whose value `rendered` does not change as `onDisk` writes it, its quotes, its comments and
 * its place with it (`blockKept`), and so the body; the rest as `rendered` writes it. A fence key at the top level, the former spelling,
 * stays there unless it changed (`fenceAsHeld`); any other former word, as `workspace: folder`, becomes today's, as `nemia start` says
 * a save writes it (`placeLine`). `rendered` itself where the folder has no such file, or one whose frontmatter does not read. The caller reads the two
 * back and takes this one only where they are the same step.
 * @param name The step's name.
 * @param onDisk The step's file as the folder has it, or undefined where it has none.
 * @param rendered The step's file as `renderStep` writes it whole.
 */
export function stepTextKept(name: string, onDisk: string | undefined, rendered: string) {
  if (onDisk === undefined) return rendered;
  try {
    const [was, now] = [splitFrontmatter(name, onDisk), splitFrontmatter(name, rendered)];
    if (was.block === null || now.block === null) return rendered;
    const held = valuesIn(name, was.block);
    const whole = fenceAsHeld(name, held, now.block);
    const asked = valuesIn(name, whole);
    const block = blockKept(was.block, whole, (key) => {
      if (!asked.has(key)) return false;
      return key === 'after' ? isDeepStrictEqual(waitedOn(held), waitedOn(asked)) : isDeepStrictEqual(held.get(key), asked.get(key));
    });
    if (block === undefined) return rendered;
    const bodyOf = (text: string) =>
      text
        .replace(/^\u{FEFF}/u, '')
        .replace(/\r\n/g, '\n')
        .replace(FRONTMATTER, () => '');
    return `---\n${block}---\n${bodyOf(was.body === now.body ? onDisk : rendered)}`;
  } catch (err) {
    if (err instanceof WorkflowError) return rendered;
    throw err;
  }
}
