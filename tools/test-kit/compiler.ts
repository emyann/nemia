/**
 * The compiler's reads for tests, through one tsrs child for the whole process: a file's syntax tree, a program with its checker, a
 * tsconfig, and a module's JavaScript. The child starts on the first call, and ends when its process does: its pipes close with the
 * fork that holds them, which
 * Vitest stops by a signal that runs no exit handler, so nothing here waits for one (`tools/test-kit/test/compiler.test.ts` kills a
 * process that started it, by each signal, and finds no child left). It imports no `vitest`, so a script run by `node` may use it.
 */
import { API, ScriptKind } from 'tsrs/sync';
import type { RawCompilerOptions } from 'tsrs/sync';

let api: API | undefined;

/** The process's one tsrs child, started the first time it is asked for. */
const child = () => (api ??= new API());

/**
 * The syntax tree of `text` as the file `file`, read as TSX where the name ends in `x` and as TypeScript otherwise. The tree is held in
 * this process's memory, so it stays readable after the parse's lease is given back, which is done at once.
 * @param file The name the source is read under; its ending says its kind.
 * @param text The source.
 */
export function parsed(file: string, text: string) {
  const lease = child().createSourceFile(file, text, { scriptKind: file.endsWith('x') ? ScriptKind.TSX : ScriptKind.TS });
  const { sourceFile } = lease;
  lease.dispose();
  return sourceFile;
}

/**
 * A program over `roots` and the checker that answers for it.
 * @param roots The files the program starts from, by absolute path.
 * @param options The compiler options, as a tsconfig's `compilerOptions` read.
 */
export function programOf(roots: string[], options: Parameters<API['createProgram']>[1]) {
  const program = child().createProgram(roots, options);
  return { program, checker: program.getProject().checker };
}

/**
 * A module's JavaScript: `text` compiled alone, as the file `file`, with no type information.
 * @param file The name the source is read under; its ending says its kind.
 * @param text The source.
 * @param options The compiler options, raw, as the enums of `tsrs/sync` and `tsrs/ast` give them.
 */
export const transpiled = (file: string, text: string, options: RawCompilerOptions) =>
  child().transpileModule(text, { fileName: file, compilerOptions: options }).outputText;

/**
 * What a tsconfig on disk says: its files, its options and its errors.
 * @param file The tsconfig's absolute path.
 */
export const configOf = (file: string) => child().parseConfigFile(file);
