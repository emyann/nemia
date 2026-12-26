/**
 * A refusal of a write as a page holds it: the api's words, its ways out, and how the page makes the refused call again with what a person
 * picks of them. The page that asked is the one that still holds the call.
 */
import { type Again, againValues, type RefusalRemedy } from 'objects';
import { WriteRefusal } from './api/read.ts';

/** What a person picked of a refused call: the argument by its command's key, its value, and the item of a list it takes the place of. */
export type Picked = { readonly key: string; readonly value: string | number; readonly was: string | null };

/** How a page makes a refused call again. */
export type Remake = {
  /** The command the call is, by its name in the commands table. */
  readonly command: string;
  /** The arguments the page can change, by the command's keys. */
  readonly keys: readonly string[];
  /** Makes it again with what was picked, everything else as it was. */
  readonly make: (picked: readonly Picked[]) => void;
};

/** A refusal as a page holds it: the api's words, its ways out, and the call made again, where the page can. */
export type Refusal = {
  readonly message: string;
  readonly remedies: readonly RefusalRemedy[];
  readonly remake?: Remake;
};

/**
 * What `error` refused, as a page shows it.
 * @param error What the write was rejected with.
 * @param remake How the page makes the call again; none where it cannot, and a way out that asks for it is then typed.
 */
export const refusalOf = (error: unknown, remake?: Remake) =>
  ({
    message: error instanceof Error ? error.message : String(error),
    remedies: error instanceof WriteRefusal ? error.remedies : [],
    ...(remake === undefined ? {} : { remake }),
  }) satisfies Refusal;

/**
 * Whether `remake` makes the call `again` asks for: the same command, each argument to pick one it can change.
 * @param remake How the page makes its call again; undefined where it cannot.
 * @param again What changes in the refused call.
 */
export const remakes = (remake: Remake | undefined, again: Again) =>
  remake?.command === again.command && Object.entries(again.args).every(([key, given]) => 'value' in given || remake.keys.includes(key));

/**
 * What was picked for the argument `key`, as text; undefined where nothing was.
 * @param picked What a person picked.
 * @param key The argument, by its command's key.
 */
export const pickOf = (picked: readonly Picked[], key: string) => {
  const one = picked.find((each) => each.key === key);
  return one === undefined ? undefined : String(one.value);
};

/**
 * The list `given` held of the argument `key`, with what was picked laid over it: in the place of the item refused, else added.
 * @param given What the refused call gave.
 * @param picked What a person picked.
 * @param key The argument, by its command's key.
 */
export const listPicked = (given: readonly string[], picked: readonly Picked[], key: string) =>
  picked
    .filter((one) => one.key === key)
    .reduce<string[]>((all, { value, was }) => [...againValues({ many: true, given: all, was, value: String(value) })], [...given]);
