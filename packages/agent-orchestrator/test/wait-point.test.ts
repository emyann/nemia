/**
 * A gate, a hold and a release are read and completed through the wait point (src/wait-point/), and no other way: over the orchestrator's
 * src, tests left out, read through the compiler's checker, a file outside OWN is refused for any of three things, each proven by a
 * fixture that only it refuses, and an OWN entry its files are clean without is refused too:
 *
 * - fields: a read of the run's approvals, hold or released (a property access, an element access by a literal, a destructuring),
 *   matched by the symbol's declaration on the run's model, so a stream option's hold or a Wait's released is not one;
 * - completions: a call of the Run door's holds.lift, holds.stands or released.put, matched by the symbol's declaration on the run
 *   store (RunStore, src/record/record.ts);
 * - gate-asks: a call of asks.write or asks.takeBack handed an object literal whose of is 'gate'.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  isBindingElement,
  isCallExpression,
  isElementAccessExpression,
  isIdentifier,
  isObjectBindingPattern,
  isObjectLiteralExpression,
  isPropertyAccessExpression,
  isPropertyAssignment,
  isStringLiteralLikeNode,
} from 'tsrs/ast';
import type { Node, SourceFile } from 'tsrs/ast';
import { ModuleKind, ModuleResolutionKind } from 'tsrs/sync';
import type { Checker, Program, Symbol } from 'tsrs/sync';
import { configOf, programOf } from 'test-kit/compiler';
import { scratch } from 'test-kit/scratch';

const ROOT = path.join(import.meta.dirname, '..', '..', '..');
const SRC = 'packages/agent-orchestrator/src';

/** The folders that own the wait: the wait point itself, and the run's record, which the Run door composes it from. */
const OWN = [SRC + '/wait-point/', SRC + '/record/'];

const FIELDS = ['approvals', 'hold', 'released'];
const COMPLETIONS: Readonly<Record<string, readonly string[]>> = { holds: ['lift', 'stands'], released: ['put'] };
const ASKS = ['write', 'takeBack'];
const MODEL = [SRC + '/record/record.model.ts'];
const STORE = [SRC + '/record/record.ts'];

type Rule = 'fields' | 'completions' | 'gate-asks';
const RULES: readonly Rule[] = ['fields', 'completions', 'gate-asks'];

type Site = { file: string; line: number; rule: Rule };
type Read = { program: Program; checker: Checker; sources: readonly SourceFile[]; base: string };

/** One program over texts written under a scratch folder, resolved among themselves, the es5 library alone. */
function programFrom(texts: ReadonlyMap<string, string>) {
  const base = scratch('wf-wait-point-');
  const roots = [...texts].map(([file, text]) => {
    const at = path.join(base, file);
    fs.mkdirSync(path.dirname(at), { recursive: true });
    fs.writeFileSync(at, text);
    return at;
  });
  const { program, checker } = programOf(roots, {
    lib: ['lib.es5.d.ts'],
    types: [],
    noEmit: true,
    allowImportingTsExtensions: true,
    module: ModuleKind.ESNext,
    moduleResolution: ModuleResolutionKind.Bundler,
  });
  return { program, sources: roots.map((root) => program.getSourceFile(root)!), base, checker } satisfies Read;
}

/** The program over the orchestrator's real src, as its tsconfig reads it, tests left out. */
function realProgram() {
  const config = configOf(path.join(ROOT, 'packages/agent-orchestrator/tsconfig.json'));
  assert.deepEqual(config.errors, [], 'the package reads its tsconfig');
  const { program, checker } = programOf(config.fileNames, config.options);
  try {
    assert.deepEqual(program.getProgramDiagnostics(), [], 'the program over the real src builds');
    assert.deepEqual(program.getGlobalDiagnostics(), [], 'the real src finds its libraries');
  } catch (error) {
    program.dispose();
    throw error;
  }
  const sources = config.fileNames
    .filter((file) => file.startsWith(path.join(ROOT, SRC) + '/'))
    .map((file) => program.getSourceFile(file)!);
  return { program, checker, sources, base: ROOT } satisfies Read;
}

/** The path of file from the read's base, as the fixtures spell it. */
const rel = (read: Read, file: string) => path.relative(read.base, file).split(path.sep).join('/');

/** Whether symbol is declared in one of files. */
const declaredIn = (read: Read, symbol: Symbol | undefined, files: readonly string[]) =>
  symbol?.declarations.some((d) => {
    const at = d.resolve();
    return at !== undefined && files.includes(rel(read, at.getSourceFile().fileName));
  }) === true;

/** The literal an object literal gives of, where it gives one. */
function ofOf(node: Node) {
  if (!isObjectLiteralExpression(node)) return undefined;
  for (const p of node.properties)
    if (isPropertyAssignment(p) && isIdentifier(p.name) && p.name.text === 'of' && isStringLiteralLikeNode(p.initializer))
      return p.initializer.text;
  return undefined;
}

/** Whether an argument is a literal of a gate's, or holds one. */
const gateLiteral = (arg: Node) =>
  ofOf(arg) === 'gate' ||
  (isObjectLiteralExpression(arg) && arg.properties.some((p) => isPropertyAssignment(p) && ofOf(p.initializer) === 'gate'));

/** Each site of read that reads or completes a wait under rules, whatever its file. */
function sitesOf(read: Read, rules: readonly Rule[]) {
  const { checker } = read;
  const out: Site[] = [];
  const at = (source: SourceFile, node: Node, rule: Rule) =>
    out.push({ file: rel(read, source.fileName), line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1, rule });
  const fieldOf = (from: Node, name: string) =>
    declaredIn(read, checker.getApparentType(checker.getNonNullableType(checker.getTypeAtLocation(from))).getProperty(name), MODEL);
  for (const source of read.sources) {
    const visit = (node: Node) => {
      if (rules.includes('fields')) {
        if (isPropertyAccessExpression(node) && FIELDS.includes(node.name.text) && fieldOf(node.expression, node.name.text))
          at(source, node, 'fields');
        if (
          isElementAccessExpression(node) &&
          isStringLiteralLikeNode(node.argumentExpression) &&
          FIELDS.includes(node.argumentExpression.text) &&
          fieldOf(node.expression, node.argumentExpression.text)
        )
          at(source, node, 'fields');
        if (isBindingElement(node) && isObjectBindingPattern(node.parent)) {
          const key = node.propertyName ?? node.name;
          if (key && (isIdentifier(key) || isStringLiteralLikeNode(key)) && FIELDS.includes(key.text) && fieldOf(node.parent, key.text))
            at(source, node, 'fields');
        }
      }
      if (isCallExpression(node) && isPropertyAccessExpression(node.expression)) {
        const callee = node.expression;
        const owner = isPropertyAccessExpression(callee.expression) ? callee.expression.name.text : undefined;
        if (rules.includes('completions') && owner && COMPLETIONS[owner]?.includes(callee.name.text)) {
          const method = checker.getApparentType(checker.getTypeAtLocation(callee.expression)).getProperty(callee.name.text);
          if (declaredIn(read, method, STORE)) at(source, node, 'completions');
        }
        if (rules.includes('gate-asks') && owner === 'asks' && ASKS.includes(callee.name.text) && node.arguments.some(gateLiteral))
          at(source, node, 'gate-asks');
      }
      node.forEachChild(visit);
    };
    visit(source);
  }
  return out satisfies Site[];
}

const FIX =
  "read it through the wait point's readers (holdOf, approvalOf, approvalsOf, releasedOf; src/wait-point/wait-point.ts) and complete it through the WaitPoint service (src/wait-point/wait-point.store.ts)";

/** What read breaks of the rule, each a sentence naming the file, the line and the fix, with own the files that may read and complete. */
function breaks(read: Read, own: readonly string[] = OWN, rules: readonly Rule[] = RULES) {
  const sites = (() => {
    try {
      return sitesOf(read, rules);
    } finally {
      read.program.dispose();
    }
  })();
  const out = sites
    .filter((s) => !own.some((o) => s.file.startsWith(o)))
    .map((s) => s.file + ':' + s.line + ' is a ' + s.rule + ' outside the wait point: ' + FIX);
  for (const o of own) if (!sites.some((s) => s.file.startsWith(o))) out.push(o + ' reads or completes no wait: take it off OWN');
  return out satisfies string[];
}

const MODEL_TEXT =
  'export type Run = { id: string; hold?: { at: string }; approvals?: readonly { step: string }[]; released?: { at: string }; other?: number };\n';
const STORE_TEXT =
  "import type { Run } from './record.model.ts';\n" +
  'export type RunStore = {\n' +
  '  holds: { lift: (id: string, at: string) => boolean; stands: (id: string) => boolean; put: (id: string) => Run | null };\n' +
  '  released: { put: (id: string) => boolean };\n' +
  '  assignees: { put: (id: string) => boolean; stands: (id: string) => boolean };\n' +
  '  asks: { write: (id: string, ask: { kind: string; of: string }) => boolean; takeBack: (id: string, key: { of: string }) => boolean };\n' +
  '};\n';
const HEAD =
  "import type { Run } from '../record/record.model.ts';\nimport type { RunStore } from '../record/record.ts';\n" +
  'type Door = { [K in keyof RunStore]: { [M in keyof RunStore[K]]: (...a: never[]) => unknown } };\n';
const AT = SRC + '/new/new.verb.ts';

/** A program over the fixture text, at file, beside the run's model and store. */
const one = (text: string, file = AT) =>
  programFrom(
    new Map([
      [SRC + '/record/record.model.ts', MODEL_TEXT],
      [SRC + '/record/record.ts', STORE_TEXT],
      [file, HEAD + text],
    ]),
  );

const FIXTURES: Readonly<Record<Rule, readonly string[]>> = {
  fields: [
    'export const f = (run: Run) => run.hold;\n',
    'export const f = (run: Run | undefined) => run?.hold;\n',
    "export const f = (run: Run) => run['approvals'];\n",
    'export const f = (run: Run) => {\n  const { released } = run;\n  return released;\n};\n',
    "export const f = (run: Pick<Run, 'hold'>) => run.hold;\n",
  ],
  completions: [
    "export const f = (door: RunStore) => door.holds.lift('a', 'b');\n",
    "export const f = (door: RunStore) => door.holds.stands('a');\n",
    "export const f = (door: RunStore) => door.released.put('a');\n",
    "export const f = (door: Door) => door.holds.lift('a', 'b');\n",
  ],
  'gate-asks': [
    "export const f = (door: RunStore) => door.asks.write('a', { kind: 'approve', of: 'gate' });\n",
    "export const f = (door: RunStore) => door.asks.takeBack('a', { of: 'gate' });\n",
  ],
};

/** Texts that look like a read or a completion and are none: each passes. */
const PASSING = [
  'export const f = (o: { hold: { unstreamed: boolean } }) => o.hold.unstreamed;\n',
  'export const f = (w: { released: boolean }) => w.released;\n',
  'export const f = (run: Run) => run.other;\n',
  "export const f = (door: RunStore) => door.assignees.put('a');\n",
  "export const f = (door: RunStore) => door.assignees.stands('a');\n",
  "export const f = (door: RunStore) => door.holds.put('a');\n",
  "export const f = (door: RunStore) => door.asks.write('a', { kind: 'approve', of: 'loop' });\n",
];

test('a fixture of each rule is one site, and refused with its rule alone', () => {
  for (const rule of RULES)
    for (const fixture of FIXTURES[rule]) {
      assert.equal(breaks(one(fixture), []).length, 1, fixture);
      assert.deepEqual(
        breaks(
          one(fixture),
          [],
          RULES.filter((r) => r !== rule),
        ),
        [],
        fixture,
      );
    }
});

test('texts that look like a read or a completion and are none pass', () => {
  for (const text of PASSING) assert.deepEqual(breaks(one(text), []), [], text);
});

test('an owner reads and completes as it likes, and an owner that needs none is refused', () => {
  const owned = SRC + '/wait-point/wait-point.ts';
  assert.deepEqual(breaks(one(FIXTURES.fields[0] ?? '', owned), [SRC + '/wait-point/']), []);
  assert.equal(breaks(one(PASSING[0] ?? '', owned), [SRC + '/wait-point/']).length, 1);
});

test("no file of the orchestrator's src reads or completes a wait but the record and the wait point", () => {
  const read = realProgram();
  const files = read.sources.map((s) => rel(read, s.fileName));
  assert.deepEqual(breaks(read), []);
  for (const o of OWN)
    assert.ok(
      files.some((f) => f.startsWith(o)),
      'the scan reads ' + o + ', and a misrooted scan passes for nothing',
    );
});
