/**
 * The seam between the board's code and the page a canvas mounts it on: React, ReactDOM and the JSX runtime resolve to the page's
 * React 18 globals, with the two hooks of React 19 the board calls (`useEffectEvent`, `use` over a context), a context drawn as its
 * own provider (`<Context value>`), which React 18 takes for its consumer, and a ref handed to a function component as a prop, which
 * React 18 drops; and the esbuild options every bundle of the producer shares.
 */
import type { BuildOptions, Plugin } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { REPO, SRC, WEB } from '../paths.ts';

/**
 * The packages whose one instance lives in the page's bundle, each under a namespace of `window.Nemia` holding the names the stories
 * import from it: a story reaches that one.
 */
export const SHARED: Readonly<Record<string, string>> = {
  'react-aria-components': 'Aria',
  '@tanstack/react-router': 'Router',
  '@tanstack/react-query': 'Query',
  '@internationalized/date': 'Dates',
  '@xyflow/react': 'Flow',
  objects: 'Objects',
};

const JSX_SHIM = `
const R = window.React;
const held = new WeakMap();
const holderOf = (type) => {
  let holder = held.get(type);
  if (!holder) {
    holder = (props) => { const { __ref, ...rest } = props; return type({ ...rest, ref: __ref }); };
    holder.displayName = type.displayName || type.name;
    held.set(type, holder);
  }
  return holder;
};
const plain = (type) => typeof type === "function" && !(type.prototype && type.prototype.isReactComponent);
const jsx = (type, props, key) => {
  const { children, ...rest } = props || {};
  if (key !== undefined) rest.key = key;
  let drawn = type && type.$$typeof === Symbol.for("react.context") && "value" in rest ? type.Provider : type;
  if (rest.ref !== undefined && plain(type)) { rest.__ref = rest.ref; delete rest.ref; drawn = holderOf(type); }
  if (children === undefined) return R.createElement(drawn, rest);
  return Array.isArray(children) ? R.createElement(drawn, rest, ...children) : R.createElement(drawn, rest, children);
};
module.exports = { jsx, jsxs: jsx, jsxDEV: jsx, Fragment: R.Fragment };
`;

const REACT_SHIM = `
const R = window.React;
const useEffectEvent = (fn) => {
  const ref = R.useRef(fn);
  R.useInsertionEffect(() => { ref.current = fn; });
  return R.useCallback((...given) => ref.current(...given), []);
};
const use = (what) => {
  if (what && what.$$typeof === Symbol.for("react.context")) return R.useContext(what);
  throw new Error("use() of a promise is not shimmed on React 18: read the promise through a query instead");
};
module.exports = { ...R, useEffectEvent: R.useEffectEvent || useEffectEvent, use: R.use || use, default: R };
`;

/** React, ReactDOM and the JSX runtime, resolved to the page's globals. */
export const pageGlobals: Plugin = {
  name: 'page-globals',
  setup(build) {
    build.onResolve({ filter: /^(react|react-dom|react-dom\/client|react\/jsx-runtime|react\/jsx-dev-runtime)$/ }, (asked) => ({
      path: asked.path,
      namespace: 'page-global',
    }));
    build.onLoad({ filter: /.*/, namespace: 'page-global' }, (asked) => {
      if (asked.path === 'react') return { contents: REACT_SHIM, loader: 'js' };
      if (asked.path.startsWith('react-dom')) return { contents: 'module.exports = window.ReactDOM;', loader: 'js' };
      return { contents: JSX_SHIM, loader: 'js' };
    });
  },
};

/** A locale's strings file of React Aria or React Stately, under its `intl/` folder: `ar-AE.mjs`, `dnd/ru-RU.mjs`. */
const LOCALE_STRINGS = /\/intl\/(?:[^/]+\/)?[a-z]{2}-[A-Z]{2}\.mjs$/;

/**
 * React Aria's and React Stately's own words in English alone: the strings of every other locale resolve to the `en-US` file beside
 * them, so each dictionary still answers every locale, in English. The board is drawn in English, and the thirty-three other locales
 * are a third of a megabyte of the script that no card reads.
 */
export const englishStrings: Plugin = {
  name: 'english-strings',
  setup(build) {
    build.onResolve({ filter: LOCALE_STRINGS }, (asked) =>
      asked.path.endsWith('/en-US.mjs') || !asked.importer.includes(`${path.sep}node_modules${path.sep}`)
        ? undefined
        : { path: path.join(asked.resolveDir, asked.path.replace(/[a-z]{2}-[A-Z]{2}\.mjs$/, 'en-US.mjs')) },
    );
  },
};

/**
 * A description as an Effect schema or endpoint writes one: first in `annotate`, or after an `identifier`, and one literal that substitutes
 * nothing.
 */
const DESCRIBED =
  /(\bannotate(?:Encoded)?\((?:\{\s*(?:identifier: '\w+',\s*)?description:|OpenApi\.Description,)\s*)(?:'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\$]|\\.|\$(?!\{))*`)(?=\s*[,})])/g;

/**
 * A source with each description its schemas and endpoints carry emptied, every other word kept.
 * @param text the source's text.
 */
export const undescribed = (text: string) => text.replace(DESCRIBED, "$1''");

/**
 * Every schema and endpoint without its description, which only the api's OpenAPI document reads: those of `objects` are a fifth of a
 * megabyte of the script that no card reads. A module is told by what it writes, never by where it lies.
 */
export const plainSchemas: Plugin = {
  name: 'plain-schemas',
  setup(build) {
    build.onLoad({ filter: /\.ts$/ }, (asked) => ({ contents: undescribed(fs.readFileSync(asked.path, 'utf8')), loader: 'ts' }));
  },
};

/**
 * The countries whose flags the script holds: those the kit's phone field is drawn on, by its stories' countries and numbers. Any other
 * country draws the globe the kit draws where it has no flag.
 */
const FLAGS = ['FR', 'US'];

/** The kit's phone field with the flags of `FLAGS` alone: the flags of every country are a quarter of a megabyte, for that one field. */
export const drawnFlags: Plugin = {
  name: 'drawn-flags',
  setup(build) {
    build.onResolve({ filter: /^react-phone-number-input\/flags$/ }, (asked) => ({
      path: asked.path,
      namespace: 'drawn-flags',
      pluginData: asked.resolveDir,
    }));
    build.onLoad({ filter: /.*/, namespace: 'drawn-flags' }, (asked) => ({
      contents: `import { ${FLAGS.join(', ')} } from 'country-flag-icons/react/3x2';\nexport default { ${FLAGS.join(', ')} };\n`,
      loader: 'js',
      resolveDir: asked.pluginData,
    }));
  },
};

/**
 * The Java grammar shiki's XML grammar brings for the Java of a JSP page, named and empty: the XML grammar still finds it, tags and
 * attributes are drawn as before, and the script leaves out 27 KB no card reads.
 */
export const noJava: Plugin = {
  name: 'no-java',
  setup(build) {
    build.onLoad({ filter: /\/@shikijs\/langs\/dist\/java\.mjs$/ }, () => ({
      contents: "export default [{ name: 'java', scopeName: 'source.java', patterns: [], repository: {} }];",
      loader: 'js',
    }));
  },
};

/**
 * The options every bundle shares: one minified browser script, the board's `@/` alias, its CSS imports left to the stylesheet, and the
 * file of a font it imports written into it.
 */
export const esbuildBase = {
  bundle: true,
  minify: true,
  platform: 'browser',
  target: 'es2020',
  jsx: 'automatic',
  define: {
    'process.env.NODE_ENV': '"production"',
    'import.meta.env.DEV': 'false',
    'import.meta.env.PROD': 'true',
    'import.meta.env.MODE': '"production"',
  },
  alias: { '@': SRC },
  nodePaths: [path.join(WEB, 'node_modules'), path.join(REPO, 'node_modules')],
  write: false,
  logLevel: 'warning',
  legalComments: 'none',
  loader: { '.css': 'empty', '.woff2': 'dataurl' },
} satisfies BuildOptions;

/** A regular expression's literal for `text`, every character it reads as syntax escaped. */
export const literal = (text: string) => text.replace(/[/.*+?^${}()|[\]\\-]/g, '\\$&');
