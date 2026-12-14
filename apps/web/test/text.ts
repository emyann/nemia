/**
 * What the few-words test reads of the board's source (`test/few-words.test.ts`): each text a person reads in a file, where it stands,
 * how long it is, and whether that fits its place (`lengthVerdict`, typed by `contracts/text-length.contract.ts`). A text is a run of
 * a JSX element's own text and string expressions, or a string or template literal that reads as prose. Class strings, paths, keys,
 * aria and data attributes, imports, types and `console` calls are no text.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  isCallExpression,
  isExportDeclaration,
  isIdentifier,
  isImportDeclaration,
  isInterfaceDeclaration,
  isJsxAttribute,
  isJsxElement,
  isJsxExpression,
  isJsxFragment,
  isJsxText,
  isNoSubstitutionTemplateLiteral,
  isParenthesizedExpression,
  isPropertyAccessExpression,
  isPropertyAssignment,
  isStringLiteral,
  isTemplateExpression,
  isTypeAliasDeclaration,
  SyntaxKind,
} from 'tsrs/ast';
import type { Node } from 'tsrs/ast';
import { parsed } from 'test-kit/compiler';
import type { LengthVerdict, TextMeasure, TextPlace } from '../contracts/text-length.contract.ts';
import { ours } from './ours.ts';

/** The board's folder, from the workspace root. */
const BOARD = 'apps/web/';

/** The parts whose children are a label: a button, a text link, a tab and the heading primitives. */
const LABEL_PARTS = new Set(['Button', 'Tab', 'Title', 'Headline', 'Display', 'CutButton', 'CutPress', 'TextLink']);

/** The words that tell a sentence from a class string, a key or a path: a literal with none of them is no prose. */
const FUNCTION_WORDS = new Set(
  (
    'a an the is are was be been to of for with this that these those it its your you our we has have had and or in on at by from ' +
    'until yet one no not when if will can may must as but so then than into out up all any each every more most only still here ' +
    'there who what which how why where while after before about over under per via them their they he she his her me my us'
  ).split(' '),
);

/** A text a person reads, with where it stands. */
type Text = { readonly place: TextPlace; readonly text: string };

/** The named entities of JSX text, and the character each is. */
const ENTITIES: Readonly<Record<string, string>> = { apos: "'", quot: '"', lt: '<', gt: '>', nbsp: ' ', amp: '&' };

/**
 * `text` as a person reads it: its HTML entities, named or numeric, written as the characters they name.
 * @param text A JSX text as the source writes it.
 */
const decoded = (text: string) =>
  text.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (whole, dec?: string, hex?: string, name?: string) => {
    if (dec !== undefined) return String.fromCodePoint(Number(dec));
    if (hex !== undefined) return String.fromCodePoint(parseInt(hex, 16));
    return ENTITIES[name ?? ''] ?? whole;
  });

/** The marks no word of a sentence holds: a literal with one is code, a path, a class or a key. */
const CODE_MARK = /[:/[\]={}<>_@#$\\|]/;

/** The word `token` is, with the marks of a sentence taken off its ends. */
const bare = (token: string) => token.replace(/^[("'“]+/, '').replace(/[.,;:!?…)"'”]+$/, '');

/**
 * Whether `text` reads as prose: two words or more, none a code mark holds, and one a function word of English.
 * @param text A literal's text, each substitution written `{}`.
 */
const readsAsProse = (text: string) => {
  const tokens = text.replaceAll('{}', 'x').split(/\s+/).filter(Boolean).map(bare);
  return tokens.length >= 2 && tokens.every((t) => !CODE_MARK.test(t)) && tokens.some((t) => FUNCTION_WORDS.has(t.toLowerCase()));
};

/**
 * The words and the sentences of `text`, and where it stands. A word is a run of non-space characters holding a letter or a digit, a
 * substitution (`{}`) one; a sentence ends at `.`, `!` or `?` before a space or the end, and a last run with no end is one more.
 * @param place Where the text stands.
 * @param text The text, each substitution written `{}`.
 */
export const measureOf = (place: TextPlace, text: string) =>
  ({
    place,
    words: text.split(/\s+/).filter((t) => /[\p{L}\p{N}]/u.test(t) || t.includes('{}')).length,
    sentences: text.split(/[.!?]+(?:\s+|$)/).filter((s) => s.trim() !== '').length,
  }) satisfies TextMeasure;

/**
 * Whether a text fits its place: a label holds three words, a line ten words or two sentences.
 * @param measure The text as `measureOf` counted it.
 */
export const lengthVerdict: LengthVerdict = (measure) => {
  if (measure.words > (measure.place === 'label' ? 3 : 10)) return 'tooManyWords';
  if (measure.place === 'line' && measure.sentences > 2) return 'tooManySentences';
  return 'fits';
};

/** The literal `node` is, written as its text with each substitution `{}`, or none where it is any other expression. */
const literalOf = (node: Node) => {
  if (isStringLiteral(node) || isNoSubstitutionTemplateLiteral(node)) return node.text satisfies string | undefined;
  if (isTemplateExpression(node))
    return (node.head.text + node.templateSpans.map((s) => '{}' + s.literal.text).join('')) satisfies string | undefined;
  return undefined satisfies string | undefined;
};

/** The name of the attribute `node` is. */
const attributeName = (node: Node) => (isJsxAttribute(node) && isIdentifier(node.name) ? node.name.text : '');

/** Whether `node` is a call of `console.<method>`. */
const isConsole = (node: Node) =>
  isCallExpression(node) &&
  isPropertyAccessExpression(node.expression) &&
  isIdentifier(node.expression.expression) &&
  node.expression.expression.text === 'console';

/** What `element` is called, or none for a fragment. */
const tagOf = (element: Node) =>
  (isJsxElement(element) && isIdentifier(element.openingElement.tagName) ? element.openingElement.tagName.text : '') satisfies string;

/**
 * Each text a source file holds, in the order it is read.
 * @param file The file's name, which says the script kind.
 * @param source The file's text.
 */
export const textsOf = (file: string, source: string) => {
  const found: Text[] = [];
  const add = (place: TextPlace, raw: string) => {
    const text = raw.replace(/\s+/g, ' ').trim();
    if (text !== '') found.push({ place, text });
  };
  // oxlint-disable-next-line landmines-types/no-explicit-return-types -- a recursive function's type is kept, the checker cannot infer it
  const visit = (node: Node, place: TextPlace): void => {
    if (isImportDeclaration(node) || isExportDeclaration(node) || isTypeAliasDeclaration(node) || isInterfaceDeclaration(node)) return;
    if (node.kind === SyntaxKind.LiteralType || isConsole(node)) return;
    if (isPropertyAssignment(node)) return visit(node.initializer, place);
    if (isCallExpression(node) && node.expression.kind === SyntaxKind.ImportKeyword) return;
    if (isJsxAttribute(node)) {
      const name = attributeName(node);
      if (/^(aria-|data-)/.test(name) || name === 'className' || name === 'class' || !node.initializer) return;
      return visit(node.initializer, name === 'label' ? 'label' : 'line');
    }
    if (isJsxElement(node) || isJsxFragment(node)) {
      const here = LABEL_PARTS.has(tagOf(node)) ? 'label' : 'line';
      if (isJsxElement(node)) node.openingElement.attributes.forEachChild((a) => visit(a, 'line'));
      let run = '';
      let prose = false;
      const flush = () => {
        if (prose) add(here, run);
        run = '';
        prose = false;
      };
      for (const child of node.children) {
        if (isJsxText(child)) {
          const said = decoded(child.text);
          run += said;
          prose ||= /[\p{L}\p{N}]/u.test(said);
        } else if (isJsxExpression(child)) {
          const inner = child.expression && isParenthesizedExpression(child.expression) ? child.expression.expression : child.expression;
          const literal = inner ? literalOf(inner) : undefined;
          if (literal !== undefined) {
            run += literal;
            prose ||= /[\p{L}\p{N}]/u.test(literal);
          } else {
            run += ' {} ';
            if (inner) visit(inner, here);
          }
        } else {
          flush();
          visit(child, 'line');
        }
      }
      flush();
      return;
    }
    const literal = literalOf(node);
    if (literal !== undefined) {
      if (readsAsProse(literal)) add(place, literal);
      if (isTemplateExpression(node)) node.templateSpans.forEach((s) => visit(s.expression, place));
      return;
    }
    node.forEachChild((child) => visit(child, place));
  };
  visit(parsed(file, source), 'line');
  return found;
};

/** Whether `file`, from a board's root, is a source whose text the test reads. */
const read = (file: string) =>
  /\.tsx?$/.test(file) && !/\.(stories|test|fixture)\.tsx?$/.test(file) && !/^src\/components\/(ui|ai-elements)\//.test(file) && ours(file);

/**
 * Every text of a board's `src` too long for its place, as `<path from the workspace root>#<the text>`, once a file, sorted.
 * @param root The board's folder, the real one or a scratch copy.
 */
export const longTextIn = (root: string) =>
  fs
    .readdirSync(path.join(root, 'src'), { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile())
    .map((e) => path.relative(root, path.join(e.parentPath, e.name)).split(path.sep).join('/'))
    .filter(read)
    .sort()
    .flatMap((file) => {
      const long = textsOf(file, fs.readFileSync(path.join(root, file), 'utf8'))
        .filter(({ place, text }) => lengthVerdict(measureOf(place, text)) !== 'fits')
        .map(({ text }) => text);
      return [...new Set(long)].sort().map((text) => `${BOARD}${file}#${text}`);
    });
