/**
 * The count `refusal-commands.test.ts` holds: the refusal messages of the orchestrator and the api that still hold a `nemia`
 * command, by file. A refusal's fix is its remedy, a command the client draws or runs, and its message says only what went wrong.
 * Read off the syntax tree, so a comment is no message: a text counts where it is written inside a refusal built (`new Invalid(…)`
 * and the classes beside it), a call of `refuse`, or a function whose name says it words one (`unattachedRefusal`, `cardRefused`,
 * `refuseUnattached`). A usage line and a help text are none of these.
 *
 * Run as a program it prints today's counts as the baseline's text, for the change that lowers them:
 * `node tools/guards/test/refusal-commands.ts` from the root.
 */
import {
  isArrowFunction,
  isCallExpression,
  isFunctionDeclaration,
  isFunctionExpression,
  isIdentifier,
  isNewExpression,
  isNoSubstitutionTemplateLiteral,
  isStringLiteral,
  isTemplateExpression,
  isVariableDeclaration,
} from 'tsrs/ast';
import type { Node } from 'tsrs/ast';
import { parsed } from 'test-kit/compiler';
import { files, textOf } from 'test-kit/repo';

/** A source whose refusals are held: the orchestrator's and the api's, their tests aside. */
const HELD = /^(?:packages\/agent-orchestrator|apps\/api)\/src\/.+(?<!\.test)\.ts$/;

/** The classes a refusal is thrown as: the five of `refusal.ts`, and each named for what it refuses or cannot read. */
const REFUSAL_CLASS = /^(?:NotFound|AlreadyExists|Conflict|Invalid|Forbidden|Unloaded\w+|Unreadable\w+|\w*Refused|\w+Error)$/;

/** The name of a function that words a refusal, or of the call that throws one. */
const REFUSING = /(?:Refusal|Refused)$|^refuse(?:[A-Z]|$)/;

/** A command typed at `nemia`: the word, then a verb or a placeholder for one. */
const COMMAND = /\bnemia [a-z<$]/;

/** Whether `node` is where a refusal's words are written. */
const refusing = (node: Node) => {
  if (isNewExpression(node)) return isIdentifier(node.expression) && REFUSAL_CLASS.test(node.expression.text);
  if (isCallExpression(node)) return isIdentifier(node.expression) && /^(?:refuse|declaredAs)$/.test(node.expression.text);
  if (isFunctionDeclaration(node)) return node.name !== undefined && REFUSING.test(node.name.text);
  if (!isVariableDeclaration(node) || !isIdentifier(node.name) || !REFUSING.test(node.name.text)) return false;
  const given = node.initializer;
  return given !== undefined && (isArrowFunction(given) || isFunctionExpression(given) || isCallExpression(given));
};

/** Whether `node` is a text, a template whole. */
const isText = (node: Node) => isStringLiteral(node) || isNoSubstitutionTemplateLiteral(node) || isTemplateExpression(node);

/**
 * How many refusal messages of `text` hold a `nemia` command.
 * @param file The source's path, by which it is parsed.
 * @param text The source.
 */
export const commandsIn = (file: string, text: string) => {
  if (!COMMAND.test(text)) return 0;
  const source = parsed(file, text);
  let count = 0;
  const walk = (node: Node, within: boolean) => {
    if (within && isText(node) && COMMAND.test(node.getText(source))) {
      count += 1;
      return;
    }
    const here = within || refusing(node);
    node.forEachChild((child) => walk(child, here));
  };
  walk(source, false);
  return count;
};

/**
 * Today's counts over `sources`: each held source with a message that holds a command, by its path, in order.
 * @param sources Each source's path and its text.
 */
export const counted = (sources: ReadonlyMap<string, string>) =>
  Object.fromEntries(
    [...sources]
      .filter(([file]) => HELD.test(file))
      .map(([file, text]) => [file, commandsIn(file, text)] as const)
      .filter(([, held]) => held > 0)
      .sort(([a], [b]) => a.localeCompare(b)),
  ) satisfies Record<string, number>;

/** The repository's held sources, each with its text. */
export const held = () => new Map(files().flatMap((file) => (HELD.test(file) ? [[file, textOf(file) ?? ''] as const] : [])));

if (import.meta.main) process.stdout.write(`${JSON.stringify(counted(held()), null, 2)}\n`);
