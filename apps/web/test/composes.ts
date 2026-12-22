/**
 * Whether a component of the board only composes parts and holds no state, read from its source: a feature that does owes no story of its
 * own, since what it draws is the parts' stories' to show (`owesAStory`, `.storybook/ladder.ts`). `stories.ts` and
 * `e2e/stories/changed.ts` read it.
 */
import {
  SyntaxKind,
  isBinaryExpression,
  isCallExpression,
  isConditionalExpression,
  isIdentifier,
  isIfStatement,
  isJsxElement,
  isJsxFragment,
  isJsxSelfClosingElement,
  isPropertyAccessExpression,
  isSwitchStatement,
} from 'tsrs/ast';
import type { CallExpression, Node } from 'tsrs/ast';
import { parsed } from 'test-kit/compiler';

/** The hooks that hold no state and read none: an id, a value or a function kept between draws, and the way to another page. */
const STATELESS = ['useId', 'useMemo', 'useCallback', 'useNavigate', 'useRouter'];

/** The operators that choose between their two sides. */
const CHOICES: readonly SyntaxKind[] = [SyntaxKind.AmpersandAmpersandToken, SyntaxKind.BarBarToken, SyntaxKind.QuestionQuestionToken];

/** Whether `node` is JSX or holds any. */
const holdsJsx = (node: Node) => {
  const open = [node];
  for (let at = open.pop(); at; at = open.pop()) {
    if (isJsxElement(at) || isJsxSelfClosingElement(at) || isJsxFragment(at)) return true;
    at.forEachChild((child) => {
      open.push(child);
    });
  }
  return false;
};

/** Whether `call` calls a hook that may hold or read a state: any named `use` or `use…` but those of `STATELESS`. */
const callsAHook = (call: CallExpression) => {
  const called = isPropertyAccessExpression(call.expression) ? call.expression.name : call.expression;
  return isIdentifier(called) && /^use([A-Z]|$)/.test(called.text) && !STATELESS.includes(called.text);
};

/** Whether `node` chooses what is drawn: an `if`, a `switch` that holds JSX, or a choice between two sides one of which does. */
const choosesWhatToDraw = (node: Node) =>
  isIfStatement(node) ||
  (isSwitchStatement(node) && holdsJsx(node)) ||
  (isConditionalExpression(node) && (holdsJsx(node.whenTrue) || holdsJsx(node.whenFalse))) ||
  (isBinaryExpression(node) && CHOICES.includes(node.operatorToken.kind) && (holdsJsx(node.left) || holdsJsx(node.right)));

/**
 * Whether `source` only composes parts and holds no state: it calls no hook but those that hold none, and never chooses what to draw. A
 * chosen word or class is no such choice. It reads the file alone: a choice made through a map of components escapes it, and a state held
 * in a child counts for the child.
 * @param source The component's text.
 */
export const composesOnly = (source: string) => {
  const open: Node[] = [parsed('x.tsx', source)];
  for (let at = open.pop(); at; at = open.pop()) {
    if ((isCallExpression(at) && callsAHook(at)) || choosesWhatToDraw(at)) return false;
    at.forEachChild((child) => {
      open.push(child);
    });
  }
  return true;
};
