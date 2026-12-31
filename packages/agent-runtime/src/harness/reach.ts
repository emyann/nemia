/**
 * What a harness's fence words reach (`FenceReach`) and which characters its permission rules cannot carry in a path, read off its
 * declaration (`declaration.ts`), and whether a rule is one a task is filed with (`fileableRule`): pure, so a caller that only judges words
 * asks without loading a runner.
 */
import { own } from '../core/own.ts';
import { HARNESS_DECLARATIONS } from './declaration.ts';

export type { FenceReach } from './declaration.ts';

/**
 * What harness `harness`'s fence words reach (`FenceReach`), or `undefined` for a harness whose declaration carries no fence
 * reach: a command, an A2A agent, or a name the runtime does not know.
 * @param harness The harness's name.
 */
export const fenceReach = (harness: string) => own(HARNESS_DECLARATIONS, harness)?.reach?.();

/**
 * One permission rule as Claude Code writes one: a tool's name, and what it may or may not run in parentheses —
 * `SendMessage`, `Bash(npm run build)`. A space or a comma outside the parentheses separates two rules on
 * the harness's side, so an entry that has one is not one rule; nor is one with a parenthesis inside its own.
 */
const RULE = /^[A-Za-z][^\s,()]*(?:\([^()]+\))?$/;

/**
 * Whether `rule` is one permission rule a task may be filed with, in its allow or deny list: for a caller that keeps rules
 * Claude Code gave it.
 * @param rule The rule, as a settings file spells it.
 */
export const fileableRule = (rule: string) => RULE.test(rule);

/**
 * The first character of `path` that a permission rule of harness `harness` cannot carry, so that a rule naming the path would end, or
 * name another folder, or widen to one beside it; `undefined` for a path every rule carries, and on a harness whose fence takes no rule
 * naming a path: Codex, a command, an A2A agent, or a name the runtime does not know.
 * @param harness The harness's name.
 * @param path The path a rule would name.
 */
export const unruledIn = (harness: string, path: string) => own(HARNESS_DECLARATIONS, harness)?.unruled?.exec(path)?.[0];
