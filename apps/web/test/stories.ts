/**
 * The rules the board's stories are held to, as pure functions over file lists and sources, which `stories.test.ts` runs on fixtures
 * and on the tree against the baseline, `test/baseline/`: a component or page body with no story beside it (`storyless`), a story
 * given no args (`argless`), a title outside the board's categories (`offCategory`), an import of a second component system
 * (`secondSystem`), a control drawn by hand (`handDrawn`), a form drawn by hand (`ownForms`), a
 * form's field taken past the look (`strayFields`), a story whose axe only warns
 * (`a11yTodos`), a play that reads a part visible the moment it is found (`seenOnceFound`), and where the map of destinations
 * (`destinations.ts`) falls short of what the board takes (`mapGaps`). And what a story is for (`apps/web/CLAUDE.md`, *The ladder*): a
 * story file beside a feature that only composes parts (`composed`), a file that holds more stories than a part's states come to
 * (`crowdedStories`), and a story named by our own team (`teamNamed`).
 * Paths are from the workspace root.
 */
import path from 'node:path';
import {
  SyntaxKind,
  isAsExpression,
  isAwaitExpression,
  isCallExpression,
  isConditionalExpression,
  isExportAssignment,
  isExportDeclaration,
  isIdentifier,
  isImportDeclaration,
  isJsxAttribute,
  isJsxElement,
  isJsxExpression,
  isJsxOpeningElement,
  isJsxSelfClosingElement,
  isJsxSpreadAttribute,
  isJsxText,
  isNamedExports,
  isNamedImports,
  isNamespaceImport,
  isObjectLiteralExpression,
  isParenthesizedExpression,
  isPropertyAccessExpression,
  isPropertyAssignment,
  isSatisfiesExpression,
  isStringLiteral,
  isStringLiteralLikeNode,
  isVariableDeclaration,
  isVariableStatement,
} from 'tsrs/ast';
import type { Expression, JsxOpeningElement, JsxSelfClosingElement, Node, ObjectLiteralExpression, SourceFile } from 'tsrs/ast';
import { sanitize, storyNameFromExport } from 'storybook/internal/csf';
import { parsed } from 'test-kit/compiler';
import { owesAStory, rungOf } from '../.storybook/ladder.ts';
import type { MapGaps } from '../contracts/destinations.contract.ts';
import type { Crowded, TeamNamesIn } from '../contracts/story-ladder.contract.ts';
import type * as Classes from '../src/lib/classes.ts';

/** The categories a story's title opens with: the look, the frame, the store's level, a factory's, a run's, and a page body. */
const CATEGORIES = ['Look/', 'Frame/', 'Store/', 'Factory/', 'Run/', 'Pages/'] as const;

/** The story file beside the component `file`. */
const storyOf = (file: string) => file.replace(/\.tsx$/, '.stories.tsx');

/**
 * Every file among `files` that owes a story (`owesAStory`) and has no `<Part>.stories.tsx` beside it.
 * @param files Every file of the board, by its path from the workspace root.
 * @param composing Those of `files` that only compose parts and hold no state (`composesOnly`, `composes.ts`).
 */
export const storyless = (files: readonly string[], composing: readonly string[]) => {
  const all = new Set(files);
  return files.filter((file) => owesAStory(rungOf(file), composing.includes(file)) && !all.has(storyOf(file))) satisfies string[];
};

/**
 * Every story file among `files` beside a feature that owes none, since it only composes parts and holds no state.
 * @param files Every file of the board, by its path from the workspace root.
 * @param composing Those of `files` that only compose parts and hold no state (`composesOnly`, `composes.ts`).
 */
export const composed = (files: readonly string[], composing: readonly string[]) => {
  const all = new Set(files);
  return files
    .filter((file) => rungOf(file) === 'feature' && !owesAStory('feature', composing.includes(file)) && all.has(storyOf(file)))
    .map(storyOf) satisfies string[];
};

/** One story of a module: its export's name, whether it or its meta gives args, and whether its axe only warns. */
type StoryFact = { name: string; args: boolean; todo: boolean };

/** A story module as the rules read it: its meta's title, none where it has none, and each story it exports. */
export type StoryModule = { title: string | null; stories: StoryFact[] };

/** The object literal `node` is, under any `satisfies`, `as` or parentheses, or undefined for anything else. */
const objectOf = (node: Expression | undefined) => {
  let at = node;
  while (at && (isSatisfiesExpression(at) || isAsExpression(at) || isParenthesizedExpression(at))) at = at.expression;
  return (at && isObjectLiteralExpression(at) ? at : undefined) satisfies ObjectLiteralExpression | undefined;
};

/** The property `name` of `object`, written as a key with a value. */
const propertyOf = (object: ObjectLiteralExpression | undefined, name: string) => {
  for (const one of object?.properties ?? [])
    if (isPropertyAssignment(one) && (isIdentifier(one.name) || isStringLiteral(one.name)) && one.name.text === name)
      return one.initializer satisfies Expression | undefined;
  return undefined satisfies Expression | undefined;
};

/** Whether `object` sets its a11y test to the word that only warns, under `parameters`. */
const todoIn = (object: ObjectLiteralExpression | undefined) => {
  const test = propertyOf(objectOf(propertyOf(objectOf(propertyOf(object, 'parameters')), 'a11y')), 'test');
  return test !== undefined && isStringLiteral(test) && test.text === 'todo';
};

/**
 * The meta and the stories of a story module's source: the default export's title, args and axe, and each exported `const`.
 * @param source The story module's text.
 */
export const storyModuleOf = (source: string) => {
  const file = parsed('story.tsx', source);
  const consts = new Map<string, ObjectLiteralExpression | undefined>();
  const exported: string[] = [];
  let meta: ObjectLiteralExpression | undefined;
  let metaName: string | undefined;
  for (const statement of file.statements) {
    if (isVariableStatement(statement)) {
      const isExported = statement.modifiers?.some((m) => m.kind === SyntaxKind.ExportKeyword) ?? false;
      for (const declaration of statement.declarationList.declarations) {
        if (!isIdentifier(declaration.name)) continue;
        consts.set(declaration.name.text, objectOf(declaration.initializer));
        if (isExported) exported.push(declaration.name.text);
      }
    } else if (isExportAssignment(statement)) {
      if (isIdentifier(statement.expression)) metaName = statement.expression.text;
      else meta = objectOf(statement.expression);
    }
  }
  if (metaName !== undefined) meta = consts.get(metaName);
  const title = propertyOf(meta, 'title');
  const metaArgs = propertyOf(meta, 'args') !== undefined;
  const metaTodo = todoIn(meta);
  return {
    title: title && isStringLiteralLikeNode(title) ? title.text : null,
    stories: exported.map((name) => {
      const story = consts.get(name);
      return { name, args: metaArgs || propertyOf(story, 'args') !== undefined, todo: metaTodo || todoIn(story) };
    }),
  } satisfies StoryModule;
};

/**
 * Each story of `module` given no args, by its file and name (`<file>#<Story>`).
 * @param file The story file, from the workspace root.
 * @param module What `storyModuleOf` read of it.
 */
export const argless = (file: string, module: StoryModule) =>
  module.stories.filter((story) => !story.args).map((story) => `${file}#${story.name}`) satisfies string[];

/**
 * Whether `module`'s title opens with none of `CATEGORIES`, or it has none.
 * @param module What `storyModuleOf` read of a story file.
 */
export const offCategory = (module: StoryModule) =>
  module.title === null || !CATEGORIES.some((category) => module.title?.startsWith(category));

/**
 * Each story of `module` whose axe only warns, by its file and name (`<file>#<Story>`).
 * @param file The story file, from the workspace root.
 * @param module What `storyModuleOf` read of it.
 */
export const a11yTodos = (file: string, module: StoryModule) =>
  module.stories.filter((story) => story.todo).map((story) => `${file}#${story.name}`) satisfies string[];

/** The most stories a file holds before each is taken for a data example until shown to be a state: a story a state, size or variant. */
const MOST_STORIES = 10;

/**
 * `stories` where they are more than `most`, each to be told from the others by a state; none where they are not.
 * @param stories The stories of one file, in its order.
 * @param most The most a file may hold.
 */
export const crowded: Crowded = (stories, most) => (stories.length > most ? stories : []);

/**
 * Each story of `module` where it holds more than `MOST_STORIES`, by its file and name (`<file>#<Story>`).
 * @param file The story file, from the workspace root.
 * @param module What `storyModuleOf` read of it.
 */
export const crowdedStories = (file: string, module: StoryModule) =>
  crowded(
    module.stories.map((story) => `${file}#${story.name}`),
    MOST_STORIES,
  );

/**
 * The names among `names` that stand whole in `story`, between its ends and its dashes.
 * @param story A story's name in kebab case, as its address spells it (`build-m`).
 * @param names A team's names: its workflows, steps and agents.
 */
export const teamNamesIn: TeamNamesIn = (story, names) => names.filter((name) => ('-' + story + '-').includes('-' + name + '-'));

/**
 * Each story of `module` named by one of `names`, by its file and name (`<file>#<Story>`): the board draws any team's workflows.
 * @param file The story file, from the workspace root.
 * @param module What `storyModuleOf` read of it.
 * @param names A team's names: its workflows, steps and agents.
 */
export const teamNamed = (file: string, module: StoryModule, names: readonly string[]) =>
  module.stories
    .filter((story) => teamNamesIn(sanitize(storyNameFromExport(story.name)), names).length > 0)
    .map((story) => `${file}#${story.name}`) satisfies string[];

/** The board's source folder, from the workspace root. */
const SRC = 'apps/web/src';

/** Whether `file` may draw with React Aria and shadcn's parts: shadcn's own `ui/`, the vendored `ai-elements/`, the look. */
const ofAnotherSystem = (file: string) => /^apps\/web\/src\/components\/(ui|ai-elements|look)\//.test(file);

/** One name a file takes from a second component system: the module by its canonical spelling, and the name it exports. */
type Taken = { module: string; name: string };

/**
 * The module `spec` names, spelled as the map keys it: `@/components/ui/<part>` for a file of shadcn's `ui/`,
 * `@/lib/classes` for the shared class strings, `react-aria-components` (or one of its subpaths) as written; null for any other.
 */
const canonicalOf = (file: string, spec: string) => {
  if (spec === 'react-aria-components' || spec.startsWith('react-aria-components/')) return spec satisfies string | null;
  const at = spec.startsWith('@/')
    ? path.posix.join(SRC, spec.slice(2))
    : spec.startsWith('.')
      ? path.posix.join(path.posix.dirname(file), spec)
      : null;
  if (at === null) return null satisfies string | null;
  const bare = at.replace(/\.tsx?$/, '').replace(/\/index$/, '');
  if (bare === `${SRC}/lib/classes`) return '@/lib/classes' as const satisfies string | null;
  if (bare.startsWith(`${SRC}/components/ui/`)) return `@/${bare.slice(SRC.length + 1)}` satisfies string | null;
  return null satisfies string | null;
};

/**
 * Each module `source` imports, by its specifier, with the names it takes from it: a named import by the name the module exports (an
 * alias read as the name it renames), a default as `default`, and a namespace, a bare or a dynamic import as `*`. `import type` and
 * `export … from` count as imports.
 */
const importedNames = (source: string) => {
  const file = parsed('x.tsx', source);
  const found: { spec: string; names: string[] }[] = [];
  const visit = (node: Node) => {
    if (isImportDeclaration(node) && isStringLiteral(node.moduleSpecifier)) {
      const clause = node.importClause;
      const names: string[] = [];
      if (!clause) names.push('*');
      else {
        if (clause.name) names.push('default');
        const bindings = clause.namedBindings;
        if (bindings && isNamespaceImport(bindings)) names.push('*');
        if (bindings && isNamedImports(bindings)) for (const one of bindings.elements) names.push((one.propertyName ?? one.name).text);
      }
      found.push({ spec: node.moduleSpecifier.text, names });
    } else if (isExportDeclaration(node) && node.moduleSpecifier && isStringLiteral(node.moduleSpecifier)) {
      const clause = node.exportClause;
      const names = clause && isNamedExports(clause) ? clause.elements.map((one) => (one.propertyName ?? one.name).text) : ['*'];
      found.push({ spec: node.moduleSpecifier.text, names });
    } else if (
      isCallExpression(node) &&
      node.expression.kind === SyntaxKind.ImportKeyword &&
      node.arguments[0] &&
      isStringLiteralLikeNode(node.arguments[0])
    ) {
      found.push({ spec: node.arguments[0].text, names: ['*'] });
    }
    node.forEachChild(visit);
  };
  visit(file);
  return found satisfies { spec: string; names: string[] }[];
};

/**
 * Each name `file`'s source takes from a second component system: React Aria's components, or a part of shadcn's
 * `components/ui/`, each module by its canonical spelling (`@/components/ui/<part>` however the file spelled it), once each. None for a
 * file outside the board, shadcn's own `ui/`, `ai-elements/` or the look, which may. It reads static and dynamic imports and re-exports
 * alone: a part reached through a barrel of the board's own escapes it, and none exists.
 * @param file The file, from the workspace root.
 * @param source Its text.
 */
export const secondSystem = (file: string, source: string) => {
  if (!file.startsWith(`${SRC}/`) || ofAnotherSystem(file)) return [] satisfies Taken[];
  const keys = new Set<string>();
  const taken: Taken[] = [];
  for (const { spec, names } of importedNames(source)) {
    const module = canonicalOf(file, spec);
    if (module === null || module === '@/lib/classes') continue;
    for (const name of names) {
      if (keys.has(`${module}:${name}`)) continue;
      keys.add(`${module}:${name}`);
      taken.push({ module, name });
    }
  }
  return taken satisfies Taken[];
};

/** The elements a control drawn by hand is: each is the kit's to draw. */
const CONTROL_ELEMENTS = ['button', 'input', 'select', 'textarea'] as const;

/** The class strings of `lib/classes.ts` that draw a control by hand; `FLOOR_BOX`, a canvas's frame, is none. */
const CONTROL_STRINGS: readonly (keyof typeof Classes)[] = ['BUTTON', 'BUTTON_SECONDARY'];

/** The input kinds the kit draws with a part of their own, each keyed apart from the other inputs. */
const INPUT_KINDS = ['checkbox', 'radio'];

/**
 * ` type="<kind>"` where `element` sets its `type` to a literal of `INPUT_KINDS`, else nothing: a spread or another type is a plain
 * input.
 */
const typeOf = (element: JsxOpeningElement | JsxSelfClosingElement) => {
  for (const one of element.attributes.properties) {
    if (!isJsxAttribute(one) || !isIdentifier(one.name) || one.name.text !== 'type') continue;
    const at = one.initializer;
    const value =
      at && isStringLiteral(at)
        ? at.text
        : at && isJsxExpression(at) && at.expression && isStringLiteralLikeNode(at.expression)
          ? at.expression.text
          : null;
    return value !== null && INPUT_KINDS.includes(value) ? ` type="${value}"` : '';
  }
  return '';
};

/**
 * Each control `file`'s source draws by hand, once each: a JSX element of `CONTROL_ELEMENTS` (`<button>`), an input whose literal
 * `type` is a checkbox or a radio keyed by it (`<input type="radio">`), since the kit draws each with its own part, and a class string of
 * `CONTROL_STRINGS` it imports (`@/lib/classes:BUTTON`). None for a file outside the board, shadcn's own `ui/`, `ai-elements/` or the look.
 * It reads JSX tags and static imports alone: a control made by `createElement`, or a tag held in a variable, escapes it, and none
 * exists.
 * @param file The file, from the workspace root.
 * @param source Its text.
 */
export const handDrawn = (file: string, source: string) => {
  if (!file.startsWith(`${SRC}/`) || ofAnotherSystem(file)) return [] satisfies string[];
  const found = new Set<string>();
  const tree = parsed('x.tsx', source);
  const controls: readonly string[] = CONTROL_ELEMENTS;
  const visit = (node: Node) => {
    if ((isJsxOpeningElement(node) || isJsxSelfClosingElement(node)) && isIdentifier(node.tagName) && controls.includes(node.tagName.text))
      found.add(`<${node.tagName.text}${node.tagName.text === 'input' ? typeOf(node) : ''}>`);
    node.forEachChild(visit);
  };
  visit(tree);
  const strings: readonly string[] = CONTROL_STRINGS;
  for (const { spec, names } of importedNames(source))
    if (canonicalOf(file, spec) === '@/lib/classes')
      for (const name of names) if (strings.includes(name)) found.add(`@/lib/classes:${name}`);
  return [...found] satisfies string[];
};

/** The kit's fields a form takes through the look: `FormField`, `SelectField`, `SuggestField`, and `AmountField` of `ui/parts`. */
const KIT_FIELDS = ['TextField', 'NumberField', 'PhoneField', 'Select', 'SelectItem', 'ComboBox', 'ComboBoxItem'];

/** React Aria's own fields, which the look would have to draw a second family of. Its search bar's `ComboBox` is no field of a form. */
const BARE_FIELDS = ['TextField', 'TextArea', 'NumberField', 'Select'];

/**
 * Each field `file`'s source takes past the board's one family, `<module>:<name>`: outside the look, one of the kit's own
 * (`KIT_FIELDS`), from its door or its component's; in the look, one of React Aria's (`BARE_FIELDS`), which the kit's stand on. A
 * component's default export is its part. None for a file outside the board, shadcn's `ui/` or `ai-elements/`. It reads imports alone.
 * @param file The file, from the workspace root.
 * @param source Its text.
 */
export const strayFields = (file: string, source: string) => {
  if (!file.startsWith(`${SRC}/`)) return [] satisfies string[];
  const inLook = file.startsWith(`${SRC}/components/look/`);
  if (!inLook && ofAnotherSystem(file)) return [] satisfies string[];
  return importedNames(source).flatMap(({ spec, names }) => {
    if (inLook)
      return spec === 'react-aria-components' ? names.filter((name) => BARE_FIELDS.includes(name)).map((name) => `${spec}:${name}`) : [];
    const part = spec === 'ui/ds' ? null : /^ui\/ds\/components\/(\w+)$/.exec(spec)?.[1];
    if (part === undefined) return [];
    return names
      .map((name) => (name === 'default' && part !== null ? part : name))
      .filter((name) => KIT_FIELDS.includes(name))
      .map((name) => `${spec}:${name}`);
  }) satisfies string[];
};

/**
 * Whether `source` draws a `<form>` of its own, where the look's `Form` lays out a form of fields and one action: judged in every file of
 * `src` but the look's, which draws it, and the vendored folders'.
 * @param file the file's path from the workspace root.
 * @param source its text.
 */
export const ownForms = (file: string, source: string) => {
  if (!file.startsWith(`${SRC}/`) || ofAnotherSystem(file) || !source.includes('<form')) return false;
  let found = false;
  const visit = (node: Node) => {
    if ((isJsxOpeningElement(node) || isJsxSelfClosingElement(node)) && isIdentifier(node.tagName) && node.tagName.text === 'form')
      found = true;
    node.forEachChild(visit);
  };
  visit(parsed('x.tsx', source));
  return found;
};

/** The names that are the kit's button in the module `spec`; null for any other module. */
const buttonModuleOf = (spec: string) => {
  if (spec === 'ui/ds') return ['Button'];
  if (spec === 'ui/ds/components/Button') return ['default'];
  return null;
};

/**
 * Each name a source binds to the kit's button: an import by the name it binds, and a `routeLink(<one>)` assigned to a name.
 */
const buttonBindings = (tree: SourceFile) => {
  const bound = new Set<string>();
  for (const node of tree.statements) {
    if (!isImportDeclaration(node) || !isStringLiteral(node.moduleSpecifier) || !node.importClause) continue;
    const names = buttonModuleOf(node.moduleSpecifier.text);
    if (!names) continue;
    const clause = node.importClause;
    if (clause.name && names.includes('default')) bound.add(clause.name.text);
    if (clause.namedBindings && isNamedImports(clause.namedBindings))
      for (const one of clause.namedBindings.elements) if (names.includes((one.propertyName ?? one.name).text)) bound.add(one.name.text);
  }
  const visit = (node: Node) => {
    if (
      isVariableDeclaration(node) &&
      isIdentifier(node.name) &&
      node.initializer &&
      isCallExpression(node.initializer) &&
      isIdentifier(node.initializer.expression) &&
      node.initializer.expression.text === 'routeLink' &&
      node.initializer.arguments[0] &&
      isIdentifier(node.initializer.arguments[0])
    ) {
      if (bound.has(node.initializer.arguments[0].text)) bound.add(node.name.text);
    }
    node.forEachChild(visit);
  };
  visit(tree);
  return bound;
};

/** The variants that draw the kit's button filled: its default, and its floating action, which is the page's where it floats. */
const FILLED_VARIANTS = ['filled', 'fab'];

/** Whether `node` stands in the look's `FloatingAction`, which floats a page's one main action (`DESIGN.md`, *The floating layer*). */
const floats = (node: Node) => {
  for (let at = node.parent; at; at = at.parent)
    if (isJsxElement(at) && isIdentifier(at.openingElement.tagName) && at.openingElement.tagName.text === 'FloatingAction') return true;
  return false;
};

/** The variant that draws the kit's button as words alone. */
const TEXT_VARIANTS = ['text'];

/** The literal a variant's value is, each branch of a conditional; null where one is no literal. */
const variantsOf = (value: Expression) => {
  const literals: string[] = [];
  const open = [value];
  for (let at = open.pop(); at; at = open.pop()) {
    if (isStringLiteralLikeNode(at)) literals.push(at.text);
    else if (isParenthesizedExpression(at)) open.push(at.expression);
    else if (isConditionalExpression(at)) open.push(at.whenTrue, at.whenFalse);
    else return null;
  }
  return literals;
};

/** Whether a JSX element holds a word of its own as text: a button of words, not of an icon or a face. */
const hasWords = (node: JsxOpeningElement | JsxSelfClosingElement) =>
  isJsxOpeningElement(node) && isJsxElement(node.parent)
    ? node.parent.children.some((child) => isJsxText(child) && child.text.trim() !== '')
    : false;

/**
 * The form `node`, a button of the kit's, is drawn in where it breaks *Ink and the one action*: `filled` (no variant, the kit's default
 * being filled, or a filled one in either branch, a FAB that floats aside), `text` (a text variant holding words, a text action that is
 * no link), `variant?` (a variant it cannot read, or props spread with none); null for an outlined, tonal or elevated one, and a text one
 * of an icon or a face alone.
 */
const formOf = (node: JsxOpeningElement | JsxSelfClosingElement) => {
  let spread = false;
  for (const one of node.attributes.properties) {
    if (isJsxSpreadAttribute(one)) spread = true;
    if (!isJsxAttribute(one) || !isIdentifier(one.name) || one.name.text !== 'variant') continue;
    const at = one.initializer;
    const value = !at ? null : isStringLiteral(at) ? [at.text] : isJsxExpression(at) && at.expression ? variantsOf(at.expression) : null;
    if (value === null) return 'variant?' as const;
    if (value.every((v) => v === 'fab') && floats(node)) return null;
    if (value.some((v) => FILLED_VARIANTS.includes(v))) return 'filled' as const;
    if (value.some((v) => TEXT_VARIANTS.includes(v)) && hasWords(node)) return 'text' as const;
    return null;
  }
  return spread ? ('variant?' as const) : ('filled' as const);
};

/**
 * Each button of the kit's `file`'s source draws in a form *Ink and the one action* (`DESIGN.md`) refuses, once each, as `<Tag form>`:
 * filled, which is the look's cut button (`CutPress`, `CutButton`) or its `FloatingAction`'s FAB, a text action, which is a link
 * (`TextLink`), and a variant it cannot read. It reads a tag bound by an import of the kit's `Button`, and a name a `routeLink` of one is
 * given. None for a file outside the board, shadcn's own `ui/`, `ai-elements/` or the look, which draw them.
 * @param file The file, from the workspace root.
 * @param source Its text.
 */
export const buttonForms = (file: string, source: string) => {
  if (!file.startsWith(`${SRC}/`) || ofAnotherSystem(file)) return [] satisfies string[];
  const tree = parsed('x.tsx', source);
  const bound = buttonBindings(tree);
  const found = new Set<string>();
  const visit = (node: Node) => {
    if ((isJsxOpeningElement(node) || isJsxSelfClosingElement(node)) && isIdentifier(node.tagName) && bound.has(node.tagName.text)) {
      const form = formOf(node);
      if (form) found.add(`<${node.tagName.text} ${form}>`);
    }
    node.forEachChild(visit);
  };
  visit(tree);
  return [...found] satisfies string[];
};

/**
 * What the map of destinations lacks and holds past its use: each key the board takes that it gives no destination (`unmapped`), and
 * each key it gives a destination that nothing takes (`unused`), once each.
 * @param taken Each key a file of the board takes, once each.
 * @param mapped Each key the map gives a destination, once each.
 */
export const mapGaps: MapGaps = (taken, mapped) => ({
  unmapped: taken.filter((key) => !mapped.includes(key)),
  unused: mapped.filter((key) => !taken.includes(key)),
});

/**
 * The line of each `expect(await <…>.findBy…(…)).toBeVisible()` in `source`, `not` or not: a find answers once the part is in the
 * page, which may be before it shows (a popover entering, a list behind its own read), so a play waits for what it sees,
 * `waitFor(() => expect(<…>.getBy…(…)).toBeVisible())`.
 * @param source A story module's text.
 */
export const seenOnceFound = (source: string) => {
  const tree = parsed('x.tsx', source);
  const lines: number[] = [];
  const found = (node: Expression) =>
    isAwaitExpression(node) &&
    isCallExpression(node.expression) &&
    /^findBy|^findAllBy/.test(
      isPropertyAccessExpression(node.expression.expression)
        ? node.expression.expression.name.text
        : isIdentifier(node.expression.expression)
          ? node.expression.expression.text
          : '',
    );
  const visit = (node: Node) => {
    if (isCallExpression(node) && isPropertyAccessExpression(node.expression) && node.expression.name.text === 'toBeVisible') {
      let on: Expression = node.expression.expression;
      if (isPropertyAccessExpression(on) && on.name.text === 'not') on = on.expression;
      if (
        isCallExpression(on) &&
        isIdentifier(on.expression) &&
        on.expression.text === 'expect' &&
        on.arguments[0] &&
        found(on.arguments[0])
      )
        lines.push(tree.getLineAndCharacterOfPosition(node.getStart()).line + 1);
    }
    node.forEachChild(visit);
  };
  visit(tree);
  return lines satisfies number[];
};
