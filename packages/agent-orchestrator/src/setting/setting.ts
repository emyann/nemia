/**
 * A setting, the one kind of value a workflow's files and a template's own files read: a name, a type (a string, a number or a boolean),
 * a default and what it is for, declared next to the file that reads it (a workflow's page, `settings:`; a template's manifest,
 * `spec.settings`), held by the factory with one value for every run in it, and written into a text with one spelling,
 * `${{ settings.<name> }}`. A text may choose between written texts by a boolean setting: inline, `${{ case(settings.<name>, '<then>',
 * '<otherwise>') }}`, or as a block of whole lines, `${{ if settings.<name> }}`, `${{ else }}` and `${{ end }}`, parsed into the same
 * `case` (no nesting, a boolean only). `factory.repository` is no setting but a fact of the load (`FACT_REPOSITORY`): true where the
 * workflow is loaded for a repository, read in the same three forms, written where a workflow is loaded and left as written where a
 * template is rendered. A shell's `$VAR` and `${VAR}` are no expression, and stay as they are. Pure.
 */
import type { Expression, ExpressionWritten } from '../../contracts/expression-written.contract.ts';
import type { SettingChange } from '../../contracts/setting-change.contract.ts';
import type { SettingAskedOf } from '../../contracts/setting-asked.contract.ts';
import type { SettingRefusal, SettingValue, SettingValueOf } from '../../contracts/setting-value.contract.ts';

export type { Expression };

/** One value a setting takes, as JSON Schema writes an annotated choice: the value itself, and what it means to a person. */
export type SettingListed = { readonly const: string; readonly description: string };

/**
 * A setting as a page or a manifest declares it: its type, what it is for, the value taken when the factory holds none, the values it
 * takes, for a string that takes only some (`oneOf`, absent where it takes any), and the group (a heading) it is read under, where its
 * template names one.
 */
export type SettingDeclaration = {
  type: 'string' | 'number' | 'boolean';
  description: string;
  default?: SettingValue;
  oneOf?: readonly SettingListed[];
  group?: string;
};

/** What a load knows of itself, written where a workflow's text reads `factory.repository`: whether it works on a repository. */
export type LoadFacts = { readonly repository: boolean };

/** The settings a page or a manifest declares, by name. */
export type SettingsDeclared = Readonly<Record<string, SettingDeclaration>>;

/** The values a factory holds, by name. */
export type SettingsHeld = Readonly<Record<string, SettingValue>>;

/** The code of a refusal of a setting read, and the key it is about. */
type SettingCode = {
  readonly reason: 'FieldValueNotFound' | 'FieldValueInvalid' | 'FieldValueNotSupported' | 'FieldValueRequired';
  readonly field: string;
};

/** A refusal of a text's expression: the words that say what to do next and, where it can, its code and the setting it is about. */
export class SettingError extends Error {
  readonly reason: SettingCode['reason'] | undefined;
  readonly field: string | undefined;

  constructor(message: string, code?: SettingCode) {
    super(message);
    this.reason = code?.reason;
    this.field = code?.field;
  }
}

/**
 * The value a setting's expression reads (`contracts/setting-value.contract.ts`): the factory's value where it is of the declared type and
 * listed where the declaration lists any, else the declaration's default; refused where nothing declares it, where the value is of
 * another type or none of those listed, and where there is neither.
 * @param declared The setting's declaration, or undefined where nothing declares it.
 * @param held The factory's value, or undefined where it holds none.
 * @public
 */
export const settingValue: SettingValueOf = (declared, held) => {
  if (declared === undefined) return { kind: 'refused', reason: 'undeclared' };
  if (held !== undefined) {
    if (typeof held !== declared.type) return { kind: 'refused', reason: 'mistyped' };
    if (declared.oneOf !== undefined && !declared.oneOf.some((choice) => choice.const === held))
      return { kind: 'refused', reason: 'unlisted' };
    return { kind: 'value', value: held };
  }
  if (declared.default === undefined) return { kind: 'refused', reason: 'unset' };
  return { kind: 'value', value: declared.default };
};

/**
 * What a change of a setting does (`contracts/setting-change.contract.ts`): the value it sets, the held value it takes off, or why it is
 * refused; a value is never converted, and a held one nothing declares can be taken off alone.
 * @param declared The setting's declaration, or undefined where nothing in the factory declares it.
 * @param asked The value asked, or null to take the held one off.
 * @param held Whether the factory holds a value of it.
 */
export const settingChange: SettingChange = (declared, asked, held) => {
  if (declared === undefined) return asked === null && held ? { kind: 'cleared' } : { kind: 'refused', reason: 'undeclared' };
  if (asked === null) return declared.default === undefined ? { kind: 'refused', reason: 'unset' } : { kind: 'cleared' };
  if (typeof asked !== declared.type) return { kind: 'refused', reason: 'mistyped' };
  if (declared.oneOf !== undefined && !declared.oneOf.some((choice) => choice.const === asked))
    return { kind: 'refused', reason: 'unlisted' };
  return { kind: 'set', value: asked };
};

/**
 * What a write of a whole factory asks of a setting (`contracts/setting-asked.contract.ts`): nothing where it leaves the value as it is,
 * else the value to set, null to take the held one off.
 * @param held The value the factory holds, or undefined where it holds none.
 * @param written The value the write gives, or undefined where it leaves the setting out.
 */
export const settingAsked: SettingAskedOf = (held, written) => {
  if (held === written) return { kind: 'kept' };
  return { kind: 'asked', value: written ?? null };
};

/**
 * What one expression is written as given its setting's value (`undefined` where nothing declares it): a plain one as the value, a
 * `case` as its first text where the boolean is true and its second where it is false. Refused: an undeclared setting, and a `case`
 * over one that is no boolean.
 * @param expression The expression the parser found.
 * @param value The setting's value, or `undefined` where there is none.
 * @public
 */
export const expressionWritten: ExpressionWritten = (expression, value) => {
  if (value === undefined) return { kind: 'refused', reason: 'undeclared' };
  if (expression.kind === 'plain') {
    if (typeof value === 'string') return { kind: 'written', text: value };
    return { kind: 'written', text: typeof value === 'boolean' ? (value ? 'true' : 'false') : `${value}` };
  }
  if (typeof value !== 'boolean') return { kind: 'refused', reason: 'not-boolean' };
  return { kind: 'written', text: value ? expression.then : expression.otherwise };
};

/** The name a load's fact about its repository is written by. */
export const FACT_REPOSITORY = 'factory.repository';

const INLINE =
  /\$\{\{\s*(?:(settings\.[A-Za-z_][A-Za-z0-9_]*|factory\.repository)|case\(\s*(settings\.[A-Za-z_][A-Za-z0-9_]*|factory\.repository)\s*,\s*'([^']*)'\s*,\s*'([^']*)'\s*\))\s*\}\}/g;

const IF_LINE = /^[ \t]*\$\{\{\s*if\s+(settings\.[A-Za-z_][A-Za-z0-9_]*|factory\.repository)\s*\}\}[ \t]*$/;
const ELSE_LINE = /^[ \t]*\$\{\{\s*else\s*\}\}[ \t]*$/;
const END_LINE = /^[ \t]*\$\{\{\s*end\s*\}\}[ \t]*$/;
const BLOCK_WORD = /\$\{\{\s*(?:if\b|else\s*\}\}|end\s*\}\})/;

/** A text that is one setting's expression and nothing else. */
const ONE_SETTING = /^\s*\$\{\{\s*settings\.(\w+)\s*\}\}\s*$/;

/**
 * The name of the setting a text is wholly the expression of (`${{ settings.<name> }}`); undefined where it is anything else.
 * @param text The text as written, its expression not filled.
 */
export const oneSettingOf = (text: string) => ONE_SETTING.exec(text)?.[1];

/** The name an expression's reference `ref` stands for: a setting's, without its `settings.`, or the fact's own. */
const nameOf = (ref: string) => ref.replace(/^settings\./, '');

/** The expression a match of `INLINE` is. */
const expressionOf = (match: RegExpMatchArray) =>
  match[1] === undefined
    ? ({ kind: 'case', name: nameOf(match[2] ?? ''), then: match[3] ?? '', otherwise: match[4] ?? '' } satisfies Expression)
    : ({ kind: 'plain', name: nameOf(match[1]) } satisfies Expression);

/** A block of whole lines read from a text: where it stands (its first character, and the one after its last line) and the `case` it is. */
type Block = { start: number; end: number; expression: Extract<Expression, { kind: 'case' }> };

const blockMistake = (what: string) =>
  new SettingError(
    `${what}: a block is \${{ if settings.<name> }}, then \${{ else }} (optional) and \${{ end }}, each alone on its line, over a boolean setting and not nested. Write it so, or choose the text with \${{ case(settings.<name>, '<then>', '<otherwise>') }}.`,
  );

type OpenBlock = { start: number; name: string; thenFrom: number; elseAt?: number; elseFrom?: number };

/** The block `open` closed by the end line at `at` in `text`, as a `case`. */
const blockClosed = (open: OpenBlock, text: string, at: number, next: number) => {
  const expression = {
    kind: 'case',
    name: open.name,
    then: text.slice(open.thenFrom, open.elseAt ?? at),
    otherwise: open.elseFrom === undefined ? '' : text.slice(open.elseFrom, at),
  } satisfies Expression;
  return { start: open.start, end: Math.min(next, text.length), expression } satisfies Block;
};

/** The block an if line over `name` at `at` opens, where none is `open` yet; the text of its then starts at `next`. */
const blockOpened = (open: OpenBlock | undefined, name: string, at: number, next: number) => {
  if (open) throw blockMistake('an if inside an if');
  return { start: at, name, thenFrom: next } satisfies OpenBlock;
};

/** Marks the else line at `at` of the block `open`, whose else text starts at `next`. */
function blockElsed(open: OpenBlock | undefined, at: number, next: number) {
  if (!open || open.elseAt !== undefined) throw blockMistake('an else with no if before it, or a second else');
  open.elseAt = at;
  open.elseFrom = next;
}

/**
 * The blocks of whole lines `text` holds, in order. Refused: a block word not alone on its line, one that opens inside a block, and one
 * never closed.
 */
function blocksOf(text: string) {
  const blocks: Block[] = [];
  let open: OpenBlock | undefined;
  let at = 0;
  for (const line of text.split('\n')) {
    const next = at + line.length + 1;
    const own = line.replace(/\r$/, '');
    const ifs = IF_LINE.exec(own);
    if (ifs) open = blockOpened(open, nameOf(ifs[1] ?? ''), at, next);
    else if (ELSE_LINE.test(own)) blockElsed(open, at, next);
    else if (END_LINE.test(own)) {
      if (!open) throw blockMistake('an end with no if');
      blocks.push(blockClosed(open, text, at, next));
      open = undefined;
    } else if (BLOCK_WORD.test(own)) throw blockMistake('an if, else or end that is not alone on its line');
    at = next;
  }
  if (open) throw blockMistake(`an if over ${open.name} that is never closed`);
  return blocks;
}

/**
 * Each setting's expression in `text` with the offset it stands at, in order: the blocks of whole lines (each a `case`) and the inline
 * ones,
 * those inside a block's texts too. `factory.repository` is no setting and is not among them.
 * @param text The text looked in.
 */
export const expressionsIn = (text: string) =>
  [
    ...blocksOf(text).map((block) => ({ name: block.expression.name, index: block.start, expression: block.expression as Expression })),
    ...[...text.matchAll(INLINE)].map((match) => {
      const expression = expressionOf(match);
      return { name: expression.name, index: match.index, expression };
    }),
  ]
    .filter(({ name }) => name !== FACT_REPOSITORY)
    .sort((a, b) => a.index - b.index);

/**
 * `text` with each expression in it replaced by what `write` gives it: a block first, as its chosen passage, then each inline expression
 * of what is left.
 * @param text The text whose expressions are replaced.
 * @param write What an expression is replaced by, given the expression the parser found; undefined leaves it as written.
 */
function writeExpressions(text: string, write: (expression: Expression) => string | undefined) {
  let out = text;
  for (const block of blocksOf(text).reverse()) {
    const written = write(block.expression);
    if (written !== undefined) out = out.slice(0, block.start) + written + out.slice(block.end);
  }
  return out.replace(INLINE, (...match: string[]) => write(expressionOf(match as unknown as RegExpMatchArray)) ?? (match[0] as string));
}

/**
 * `text` with each expression in it written with the value `held` gives, or the default `declared` holds (`settingValue`,
 * `expressionWritten`). Refused, each saying what to do: a setting nothing declares (declare it under `where`), a value of another type
 * than its declaration's or none of those it lists (`nemia edit factories/<factory>`), a setting with neither a value nor a default, and
 * a `case` or block over a setting that is no boolean. `factory.repository` is written from `facts`, never from a declaration or a held
 * value.
 * @param text The text to write.
 * @param declared The settings the text's reader declares, by name.
 * @param held The values the factory holds, by name; none where it holds none.
 * @param where Where a setting is declared for this text, as a refusal names it: the page's `settings:`, or the manifest's `spec.settings`.
 * @param facts What the load knows, where the text is a workflow's being loaded: whether it works on a repository. Undefined where the text
 * is only rendered, which leaves `factory.repository` written as it is.
 */
export function settingsWritten(
  text: string,
  declared: SettingsDeclared,
  held: SettingsHeld | undefined,
  where: string,
  facts?: LoadFacts,
) {
  return writeExpressions(text, (expression) => {
    const { name } = expression;
    if (name === FACT_REPOSITORY) {
      if (facts === undefined) return undefined;
      const fact = expressionWritten(expression, facts.repository);
      return fact.kind === 'written' ? fact.text : undefined;
    }
    const own = Object.hasOwn(declared, name) ? declared[name] : undefined;
    const given = held !== undefined && Object.hasOwn(held, name) ? held[name] : undefined;
    const read = settingValue(own, given);
    if (read.kind === 'refused')
      throw new SettingError(readRefusal(read.reason, name, where, own, given), {
        reason: READ_REASONS[read.reason],
        field: `settings.${name}`,
      });
    const written = expressionWritten(expression, read.value);
    if (written.kind === 'written') return written.text;
    throw new SettingError(
      `a case or block over ${name} needs a boolean, and ${where} declares ${name} as a ${own?.type}: declare it as a boolean, or write \${{ settings.${name} }}.`,
      { reason: 'FieldValueInvalid', field: `settings.${name}` },
    );
  });
}

/** The code each refusal of a setting read carries. */
const READ_REASONS = {
  undeclared: 'FieldValueNotFound',
  mistyped: 'FieldValueInvalid',
  unlisted: 'FieldValueNotSupported',
  unset: 'FieldValueRequired',
} as const satisfies Record<SettingRefusal, SettingCode['reason']>;

/**
 * The values a declaration lists, as words a refusal says: `Direction, Everything or Exceptions`.
 * @param oneOf The values listed.
 */
export const listedWords = (oneOf: readonly SettingListed[]) => {
  const values = oneOf.map((choice) => choice.const);
  return values.length < 2 ? values.join('') : `${values.slice(0, -1).join(', ')} or ${values.at(-1)}`;
};

/** What to do about a setting `name` that `reason` says cannot be read, declared `where` as `own`, and held by the factory as `given`. */
const readRefusal = (reason: SettingRefusal, name: string, where: string, own: SettingDeclaration | undefined, given: unknown) => {
  if (reason === 'undeclared')
    return `\${{ settings.${name} }} reads a setting that ${where} does not declare: declare ${name} there (its type, its description and a default), or remove the expression.`;
  if (reason === 'mistyped')
    return `the factory holds ${name} as ${JSON.stringify(given)}, and ${where} declares it as a ${own?.type}: set it to a ${own?.type} with \`nemia edit factories/<factory>\` (under spec.settings), or remove it.`;
  if (reason === 'unlisted')
    return `the factory holds ${name} as ${JSON.stringify(given)}, and ${where} lists the values it takes: set it to ${listedWords(own?.oneOf ?? [])} with \`nemia edit factories/<factory>\` (under spec.settings), or remove it.`;
  return `${name} has no default in ${where} and the factory holds no value for it: give it a default there, or set it with \`nemia edit factories/<factory>\` (under spec.settings).`;
};

/** Whether `choice` is a listed value written whole: the value and what it means, both said. */
const isListed = (choice: unknown): choice is SettingListed => {
  const one = choice !== null && typeof choice === 'object' ? (choice as Record<string, unknown>) : {};
  return [one.const, one.description].every((word) => typeof word === 'string' && word.trim() !== '');
};

/**
 * What is wrong with the values the setting `name` lists (`oneOf`), or undefined where nothing is: only a string lists values, one at
 * least, each once and each with what it means, and its default is one of them.
 * @param name The setting's name.
 * @param own The declaration as written, its type, its default and its list among its keys.
 */
export function listRefusal(name: string, own: Readonly<Record<string, unknown>>) {
  const { type, oneOf, default: given } = own;
  if (oneOf === undefined) return undefined;
  if (type !== 'string') return `${name} lists its values (oneOf) and is a ${String(type)}: make it type: string, or remove oneOf.`;
  if (!Array.isArray(oneOf) || oneOf.length === 0 || !oneOf.every(isListed))
    return `the oneOf of ${name} does not read: list each value it takes as { const: <the value>, description: <what it means> }, one at least, or remove it.`;
  const values = oneOf.map((choice) => choice.const);
  const twice = values.find((value, i) => values.indexOf(value) !== i);
  if (twice !== undefined) return `${name} lists ${twice} twice: keep one of them.`;
  if (given !== undefined && !values.some((value) => value === given))
    return `the default of ${name} is ${JSON.stringify(given)}, which it does not list: make it ${listedWords(oneOf)}, or list it.`;
  return undefined;
}

/** The declaration one `settings:` entry `raw` writes for `name`, or why it does not read, `where` the entries stand. */
function declarationOf(name: string, raw: unknown, where: string) {
  const own = raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : undefined;
  const type = own?.type;
  if (type !== 'string' && type !== 'number' && type !== 'boolean')
    return { error: `${where}: ${name} has type ${JSON.stringify(type)}: write type: string, number or boolean.` };
  if (typeof own?.description !== 'string' || own.description.trim() === '')
    return { error: `${where}: ${name} has no description: say what it is for, \`description: <words>\`.` };
  const kind: SettingDeclaration['type'] = type;
  const given = own.default;
  if (given !== undefined && typeof given !== kind)
    return {
      error: `${where}: the default of ${name} is ${JSON.stringify(given)}, which is no ${type}: write a ${type}, or change its type.`,
    };
  const unlisted = listRefusal(name, own);
  if (unlisted !== undefined) return { error: `${where}: ${unlisted}` };
  const oneOf = own.oneOf as readonly SettingListed[] | undefined;
  const group = own.group;
  if (group !== undefined && (typeof group !== 'string' || group.trim() === ''))
    return { error: `${where}: the group of ${name} is ${JSON.stringify(group)}: write group: <a heading>, or remove it.` };
  return {
    declaration: {
      type: kind,
      description: own.description,
      ...(given === undefined ? {} : { default: given as SettingValue }),
      ...(oneOf === undefined ? {} : { oneOf: oneOf.map((choice) => ({ const: choice.const, description: choice.description })) }),
      ...(group === undefined ? {} : { group }),
    },
  };
}

/**
 * The settings a page's or a manifest's `settings:` value declares, or why it does not read: a map of name to `{ type, description,
 * default?, oneOf?, group? }`, the type one of `string`, `number` and `boolean`, the default of that type.
 * `setting` names the declaration at fault, undefined where the value as a whole is or none is.
 * @param value The `settings:` value as YAML read it; undefined where there is none.
 * @param where Where the declarations stand, as a refusal names it.
 */
export function declarationsOf(value: unknown, where: string) {
  if (value === undefined || value === null) return { declared: {} as SettingsDeclared, error: undefined, setting: undefined };
  if (typeof value !== 'object' || Array.isArray(value))
    return {
      declared: {} as SettingsDeclared,
      error: `${where} is a map of setting names to { type, description, default }: write it so.`,
      setting: undefined,
    };
  const declared: Record<string, SettingDeclaration> = {};
  for (const [name, raw] of Object.entries(value)) {
    const read = declarationOf(name, raw, where);
    if (read.error !== undefined) return { declared: {} as SettingsDeclared, error: read.error, setting: name };
    declared[name] = read.declaration;
  }
  return { declared: declared as SettingsDeclared, error: undefined, setting: undefined };
}
