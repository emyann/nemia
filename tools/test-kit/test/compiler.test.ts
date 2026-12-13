/**
 * The compiler entry, proven on planted input: a file's tree in each kind, a program's checker, a tsconfig, and that the tsrs child
 * started by a process ends with it, killed by each signal Vitest or the machine may send.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { isIdentifier, SyntaxKind } from 'tsrs/ast';
import type { Node } from 'tsrs/ast';
import { JsxEmit, ModuleKind } from 'tsrs/sync';
import { ScriptTarget } from 'tsrs/ast';
import { configOf, parsed, programOf, transpiled } from 'test-kit/compiler';
import { runningIn, scratch } from 'test-kit/scratch';
import { namesOf } from 'test-kit/words';

const ENTRY = path.join(import.meta.dirname, '..', 'compiler.ts');

test('a file is read as TSX where its name ends in x, and its tree stays readable after the parse', () => {
  const kinds = (source: Node) => {
    const found: SyntaxKind[] = [];
    source.forEachChild(function visit(node) {
      found.push(node.kind);
      node.forEachChild(visit);
    });
    return found;
  };
  const text = 'const a = <p>x</p>;';
  const jsx = parsed('a.tsx', text);
  assert.ok(kinds(jsx).includes(SyntaxKind.JsxElement), 'a.tsx holds a JSX element');
  assert.equal(kinds(parsed('a.ts', text)).includes(SyntaxKind.JsxElement), false, 'a.ts holds none');
  assert.ok(namesOf(jsx).has('a'), 'the tree is read after the lease is given back');
  assert.equal(namesOf(parsed('a.ts', 'const first = 1;')).has('first'), true);
  assert.equal(namesOf(parsed('a.ts', 'const second = 1;')).has('first'), false, 'the same name read again holds its new text');
});

test("a module's JavaScript is transpiled from TSX", () => {
  const text = "import type { A } from './a';\nexport const x = <p>{1}</p>;\n";
  const out = transpiled('a.tsx', text, {
    jsx: JsxEmit.ReactJSX,
    module: ModuleKind.ESNext,
    target: ScriptTarget.ES2022,
    verbatimModuleSyntax: true,
  });
  assert.match(out, /react\/jsx-runtime/);
  assert.equal(out.includes('import type'), false);
  assert.equal(out.includes('<p>'), false);
});

test('a program answers through its checker', () => {
  const root = scratch('compiler-program-');
  const file = path.join(root, 'a.ts');
  fs.writeFileSync(file, "export const mode: 'on' | 'off' = 'on';\n");
  const { program, checker } = programOf([file], { noEmit: true, strict: true });
  const source = program.getSourceFile(file);
  assert.ok(source);
  let name: Node | undefined;
  source.forEachChild(function visit(node) {
    if (isIdentifier(node) && node.text === 'mode') name = node;
    node.forEachChild(visit);
  });
  assert.ok(name);
  assert.equal(checker.typeToString(checker.getTypeAtLocation(name)), '"off" | "on"');
});

test('a tsconfig with a comment is read with its files and options', () => {
  const root = scratch('compiler-config-');
  fs.mkdirSync(path.join(root, 'src'));
  fs.writeFileSync(path.join(root, 'src', 'a.ts'), 'export const a = 1;\n');
  fs.writeFileSync(path.join(root, 'tsconfig.json'), '{ // a comment\n  "include": ["src"],\n  "compilerOptions": { "strict": true }\n}\n');
  const config = configOf(path.join(root, 'tsconfig.json'));
  assert.deepEqual(
    config.fileNames.map((f) => path.relative(root, f)),
    ['src/a.ts'],
  );
  assert.equal(config.options.strict, true);
  assert.deepEqual(config.errors, []);
});

const SCRIPT = [
  'const { parsed } = await import(process.argv[1]);',
  "console.log('loaded');",
  "process.stdin.once('data', () => { parsed('a.ts', 'const a = 1;'); console.log('parsed'); });",
  'setInterval(() => {}, 1000);',
].join('\n');

const lines = (child: ReturnType<typeof spawn>) => {
  const seen: string[] = [];
  child.stdout?.on('data', (chunk: Buffer) => seen.push(...String(chunk).split('\n').filter(Boolean)));
  return seen;
};

const until = async (ready: () => boolean) => {
  for (let tries = 0; tries < 400 && !ready(); tries++) await new Promise((resolve) => setTimeout(resolve, 50));
  assert.ok(ready(), 'the condition did not come in 20 s');
};

for (const signal of ['SIGTERM', 'SIGKILL'] as const)
  test(`no tsrs child is left when the process that started it is stopped by ${signal}, and none starts before it is asked`, async () => {
    const root = scratch('compiler-child-');
    const child = spawn(process.execPath, ['--input-type=module', '-e', SCRIPT, ENTRY], { cwd: root, stdio: ['pipe', 'pipe', 'inherit'] });
    const seen = lines(child);
    const exited = new Promise((resolve) => child.once('exit', resolve));
    await until(() => seen.includes('loaded'));
    assert.deepEqual(
      runningIn([root]).filter((p) => p.args.includes('--api')),
      [],
      'no child before the first call',
    );
    child.stdin?.write('go\n');
    await until(() => seen.includes('parsed'));
    assert.equal(runningIn([root]).filter((p) => p.args.includes('--api')).length, 1, 'one child after it');
    child.kill(signal);
    await exited;
    await until(() => runningIn([root]).filter((p) => p.args.includes('--api')).length === 0);
  });
