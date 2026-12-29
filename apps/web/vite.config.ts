import { defineConfig } from 'vite';
import { relative } from 'node:path';
import babel from '@rolldown/plugin-babel';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import type { Logger, LoggerEvent } from 'babel-plugin-react-compiler';
import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import { precompressed } from './precompressed.ts';
import { englishOnly, OBJECTS_SOURCE, undescribed } from './trimmed.ts';

/**
 * Where `/api` goes: the api `HKB_API_URL` names, for `vite` and `vite preview` alike (`npm run e2e` starts one on a free port); else,
 * for `vite`, the viewer `npm run dev` starts beside the daemon (`--no-tick`, 8788), and for `vite preview` the daemon itself (8787), each
 * at 127.0.0.1 as the api listens (apps/api/src/port.ts), since localhost can resolve to ::1 first.
 */
const named = process.env.HKB_API_URL;
const viewer = named ?? 'http://127.0.0.1:8788';
const daemon = named ?? 'http://127.0.0.1:8787';

/** Warns, one line each, of every component or hook the React Compiler leaves uncompiled: it still works, unmemoized. */
const logger: Logger = {
  logEvent(filename, event) {
    const why = skipped(event);
    if (!why) return;
    console.warn(`React Compiler skipped ${filename ? relative(import.meta.dirname, filename) : '?'}:${why.line ?? '?'}: ${why.reason}`);
  },
};

/**
 * The line and reason of a compiler event that leaves a function uncompiled, or `undefined` for any other event. The line is the
 * offending expression's where the compiler gives its location, and the function's where it gives none or a symbol in its place.
 */
function skipped(event: LoggerEvent) {
  switch (event.kind) {
    case 'PipelineError':
      return { line: event.fnLoc?.start.line, reason: event.data };
    case 'CompileSkip':
      return { line: (event.loc ?? event.fnLoc)?.start.line, reason: event.reason };
    case 'CompileError': {
      const at = event.detail.primaryLocation();
      return { line: (typeof at === 'object' && at ? at : event.fnLoc)?.start.line, reason: event.detail.reason };
    }
    default:
      return undefined;
  }
}

/**
 * Drops, from each `@font-face` whose `src` names a woff2 file, the woff alternative: every browser the board runs in reads woff2, so
 * the stock `@fontsource` stylesheets ship each face once. A face with no woff2 keeps what it names.
 */
const woff2Only = {
  postcssPlugin: 'woff2-only',
  AtRule: {
    'font-face'(rule: { walkDecls: (prop: string, each: (decl: { value: string }) => void) => void }) {
      rule.walkDecls('src', (decl) => {
        const sources = decl.value.split(/,(?![^(]*\))/).map((source) => source.trim());
        if (!sources.some((source) => /format\(["']?woff2["']?\)/.test(source))) return;
        decl.value = sources.filter((source) => !/format\(["']?woff["']?\)/.test(source)).join(', ');
      });
    },
  },
};

/**
 * The scripts the first load is written in: the installed packages in one, whose name a release that changes the board alone leaves as it
 * was, so a browser that holds it reads it from there; and the board's own code in the other, without which each module two pages share
 * would be a small script of its own.
 */
const FIRST_LOAD = [
  { name: 'packages', test: /[\\/]node_modules[\\/]/, tags: ['$initial' as const] },
  { name: 'board', tags: ['$initial' as const] },
];

export default defineConfig({
  plugins: [
    tanstackRouter({
      target: 'react',
      autoCodeSplitting: true,
      codeSplittingOptions: { defaultBehavior: [['component'], ['pendingComponent'], ['errorComponent'], ['notFoundComponent']] },
    }),
    babel({ presets: [reactCompilerPreset({ logger })], overrides: [{ include: OBJECTS_SOURCE, plugins: [undescribed] }] }),
    englishOnly(),
    react(),
    tailwindcss(),
    precompressed(),
  ],
  build: { rolldownOptions: { output: { codeSplitting: { groups: FIRST_LOAD } } } },
  resolve: { tsconfigPaths: true },
  css: { postcss: { plugins: [woff2Only] } },
  server: {
    proxy: { '/api': viewer },
  },
  preview: {
    proxy: { '/api': daemon },
  },
});
