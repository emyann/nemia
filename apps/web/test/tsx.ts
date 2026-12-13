/**
 * Lets a node test import the board's components. Node runs a test's TypeScript as it is, and not a component's JSX: the hooks here
 * hand it the app's `.tsx` compiled by tsrs, the compiler the app is typechecked with, and resolve an import as vite does —
 * no extension, `@/` for `src/`, and a folder's `index` for the folder, so a component imported through a door (`@/components/look`)
 * loads. A test imports this file first, and each component after it, by `await import(…)`.
 */
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ScriptTarget } from 'tsrs/ast';
import { JsxEmit, ModuleKind } from 'tsrs/sync';
import { transpiled } from 'test-kit/compiler';

const SRC = path.resolve(import.meta.dirname, '..', 'src');

registerHooks({
  resolve(specifier, context, nextResolve) {
    const named = specifier.startsWith('@/') ? pathToFileURL(path.join(SRC, specifier.slice(2))).href : specifier;
    if ((named.startsWith('.') || named.startsWith('file:')) && !path.extname(named)) {
      for (const tail of ['.ts', '.tsx', '/index.ts', '/index.tsx']) {
        try {
          return nextResolve(named + tail, context);
        } catch {}
      }
    }
    return nextResolve(named, context);
  },
  load(url, context, nextLoad) {
    if (!url.endsWith('.tsx')) return nextLoad(url, context);
    const fileName = fileURLToPath(url);
    const source = transpiled(fileName, fs.readFileSync(fileName, 'utf8'), {
      jsx: JsxEmit.ReactJSX,
      module: ModuleKind.ESNext,
      target: ScriptTarget.ES2022,
      verbatimModuleSyntax: true,
    });
    return { format: 'module', source, shortCircuit: true };
  },
});
