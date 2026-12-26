/**
 * The ways out of a refusal, judged, served and said as lines. A refused call is made again by whoever made it, since only they hold what
 * they gave: a remedy says which arguments change (`Again`, remedy.ts), and here is what each then holds (`againValues`, proved by
 * `contracts/again-values.contract.ts`), the line that says it (`againLine`) and the lines of a list of remedies (`fixLines`). A remedy
 * that names a command or an argument the table has not is left out, and the refusal still goes out. Pure.
 */
import type { AgainValues } from '../contracts/again-values.contract.ts';
import { type ActTable, actJudged, actLine, actServed, lineSaying, type Said, saidOf, severalTaken, shownOf } from './act.ts';
import type { Args, CommandWords } from './command.ts';
import type { Act, Again, RefusalFix, RefusalRemedy } from './remedy.ts';

/** A command as it was typed: its name in the table and what its words were read as. */
export type Typed = { readonly command: string; readonly args: Args };

/**
 * What a changed argument holds when the refused command is run again.
 * @param changed The argument: what the refused call gave of it, and what the fix gives.
 */
export const againValues: AgainValues = (changed) => {
  const { many, given, was, value } = changed;
  if (!many) return [value];
  const kept = given.map((one) => (one === was ? value : one));
  return kept.includes(value) ? kept : [...kept, value];
};

/** `again` as an act of its own: what it changes, and each argument the command cannot go without left open. */
const wholeOf = (words: CommandWords, again: Omit<Again, 'line'>) => {
  const required = words.spec.positionals.filter((p) => p.takes === 'required' || p.takes === 'many').map((p) => [p.key, { open: p.key }] as const);
  return { command: again.command, args: { ...Object.fromEntries(required), ...again.args } } satisfies Act as Act;
};

/** What a line says of each argument `typed` gave. */
const saidIn = (typed: Typed) =>
  Object.fromEntries(
    Object.entries(typed.args).flatMap(([key, value]) => {
      const said = value === undefined ? undefined : saidOf(value);
      return said === undefined ? [] : [[key, said] as const];
    }),
  ) satisfies Said as Said;

/**
 * The line that makes a refused call again: the command as it was typed, with the arguments that change laid over what it gave; or, where
 * another command was typed or none is known, the line it is served with.
 * @param table The commands a remedy may name.
 * @param again What changes in the refused call.
 * @param typed The command as it was typed, undefined where nobody typed it.
 */
export function againLine(table: ActTable, again: Again, typed?: Typed) {
  const words = table.find((w) => w.name === again.command);
  if (words === undefined || typed?.command !== again.command) return again.line;
  const given = saidIn(typed);
  const changed = Object.entries(again.args).map(([key, argument]) => {
    const many = severalTaken(words.spec, key);
    const was = again.was?.[key] ?? null;
    const held = (shownOf(argument) ?? []).reduce((all, value) => againValues({ many, given: all, was, value }), given[key] ?? []);
    return [key, held] as const;
  });
  return lineSaying(words, { ...given, ...Object.fromEntries(changed) });
}

/** `again` as it is served, with its line; null where the table does not take it. */
function againServed(table: ActTable, again: Omit<Again, 'line'>) {
  const words = table.find((w) => w.name === again.command);
  if (words === undefined) return null;
  const whole = wholeOf(words, again);
  const line = actJudged(table, whole) === null ? actLine(table, whole) : null;
  return line === null ? null : ({ ...again, line } satisfies Again as Again);
}

/**
 * The ways out of a refusal as they are served, in their order: one with a command or an argument the table does not take is left out
 * whole, as is one that says nothing to do, and the others stay.
 * @param table The commands a remedy may name.
 * @param fixes The ways out as the verb that refuses says them.
 * @param namespace The namespace of the object the refusal is about.
 */
export const refusalRemedies = (table: ActTable, fixes: readonly RefusalFix[], namespace: string) =>
  fixes.flatMap((fix): RefusalRemedy[] => {
    if ('hint' in fix) return [fix];
    const said = fix.acts ?? [];
    const acts = said.flatMap((act) => actServed(table, act, namespace) ?? []);
    const again = fix.again === undefined ? undefined : againServed(table, fix.again);
    if (acts.length < said.length || again === null || (acts.length === 0 && again === undefined)) return [];
    return [{ name: fix.name, acts, ...(again === undefined ? {} : { again }) }];
  });

/** What one remedy says under its name. */
const linesUnder = (table: ActTable, remedy: RefusalRemedy, typed: Typed | undefined) =>
  'hint' in remedy
    ? [remedy.hint, ...(remedy.link === undefined ? [] : [remedy.link])]
    : [...remedy.acts.map(({ line }) => line), ...(remedy.again === undefined ? [] : [againLine(table, remedy.again, typed)])];

/**
 * Remedies as lines a person reads: each under its name, the recommended one first and saying so, its commands ready to run in order.
 * @param table The commands a remedy may name.
 * @param remedies The remedies as they were served.
 * @param typed The command that was refused as it was typed, undefined where nobody typed it.
 */
export const fixLines = (table: ActTable, remedies: readonly RefusalRemedy[], typed?: Typed) =>
  remedies.flatMap((remedy, at) => [
    `  ${remedy.name}${at === 0 ? '  (recommended)' : ''}`,
    ...linesUnder(table, remedy, typed).map((line) => `    ${line}`),
  ]);
