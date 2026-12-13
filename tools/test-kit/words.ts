/**
 * The names a piece of TypeScript has, read by tsrs's parser: what a doc or a comment may cite in backticks. The guards' comments
 * test and the docs' names test read the code through it, so a name one counts the other counts too.
 */
import { isIdentifier, isJsxText, isPrivateIdentifier, isStringLiteralLikeNode, isTemplateLiteralToken } from 'tsrs/ast';
import type { Node, SourceFile } from 'tsrs/ast';

/**
 * Every name `source` has, added to `into`: its identifiers, private and JSX names included (`#` dropped), and for each string, template
 * part and JSX text its whole text, every word of it, and each part of a hyphened word.
 * @param source The syntax tree to read.
 * @param into The set the names are added to.
 */
export const namesOf = (source: SourceFile, into: Set<string> = new Set()) => {
  const visit = (node: Node) => {
    if (isIdentifier(node) || isPrivateIdentifier(node)) into.add(node.text.replace(/^#/, ''));
    else if (isStringLiteralLikeNode(node) || isTemplateLiteralToken(node) || isJsxText(node)) {
      into.add(node.text);
      for (const word of node.text.match(/[A-Za-z_$][\w$-]*/g) ?? []) for (const part of [word, ...word.split('-')]) into.add(part);
    }
    node.forEachChild(visit);
  };
  visit(source);
  return into;
};
