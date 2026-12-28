/**
 * The highlighter's grammars and themes as the script holds them. shiki ships each as JSON escaped inside a string, so a pattern's
 * backslash is written four times: here each is the object it stands for. Markdown's grammar leaves out its rules for a fenced block in a
 * language the script holds no grammar of, which its rule for an unknown language draws the same.
 */
import type { Plugin } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { REPO, UI_SRC } from '../paths.ts';

/** The board's highlighter, whose imports say which grammars the script holds. */
const HIGHLIGHTER = path.join(UI_SRC, 'facts', 'highlight.ts');

/** The folder shiki's grammars are published in. */
const GRAMMARS = path.join(REPO, 'node_modules', '@shikijs', 'langs', 'dist');

/** How shiki opens and closes the data of a grammar or a theme. */
const OPEN = 'JSON.parse(';
const CLOSE = '))';

/** A file that holds no data of its own: it hands on another's, under an alias. */
const HANDS_ON = /^(?:\s|\/\*.*?\*\/|export \{ default \} from '[^']+';?)*$/;

/** A fenced block's rule by its name in the grammar, but the one for an unknown language. */
const FENCE = /^fenced_code_block_(?!unknown$)/;

/** The grammars and rules a rule includes, at any depth. */
const includesOf = (rule: unknown) => {
  const held: string[] = [];
  JSON.stringify(rule, (key, value: unknown) => {
    if (key === 'include' && typeof value === 'string') held.push(value);
    return value;
  });
  return held;
};

/** A grammar without its fenced blocks whose rule includes none of `scopes`, nor what includes such a rule. */
const withoutFences = (grammar: { repository?: Record<string, unknown> }, scopes: ReadonlySet<string>) => {
  const idle = new Set(
    Object.entries(grammar.repository ?? {})
      .filter(([name, rule]) => FENCE.test(name) && !includesOf(rule).some((scope) => scopes.has(scope)))
      .map(([name]) => name),
  );
  const kept = { ...grammar, repository: Object.fromEntries(Object.entries(grammar.repository ?? {}).filter(([name]) => !idle.has(name))) };
  const includesIdle = (rule: unknown) =>
    typeof rule === 'object' && rule !== null && 'include' in rule && typeof rule.include === 'string' && idle.has(rule.include.slice(1));
  return JSON.stringify(kept, (_, value: unknown) => (Array.isArray(value) ? value.filter((rule) => !includesIdle(rule)) : value));
};

/**
 * A file of shiki's grammars or themes with its data written as the object it stands for. A file whose data is written another way is
 * refused, so a release of shiki that changes its form stops the build rather than bring the weight back.
 * @param text the file's text.
 * @param file the file's path, for the refusal.
 * @param scopes the scope of each grammar the script holds.
 */
export const asLiteral = (text: string, file: string, scopes: ReadonlySet<string>) => {
  if (HANDS_ON.test(text)) return text;
  const from = text.indexOf(OPEN);
  const to = text.lastIndexOf(CLOSE);
  const refused = `${file} no longer writes its data as JSON.parse("…"): read its new form in tools/design-system/src/bundle/grammars.ts`;
  if (from < 0 || to < from) throw new Error(refused);
  try {
    const data = JSON.parse(JSON.parse(text.slice(from + OPEN.length, to)) as string) as { repository?: Record<string, unknown> };
    return text.slice(0, from) + (data.repository ? withoutFences(data, scopes) : JSON.stringify(data)) + text.slice(to + 1);
  } catch (cause) {
    throw new Error(refused, { cause });
  }
};

/** The scope of each grammar the highlighter imports. */
const scopesHeld = async () => {
  const names = [...fs.readFileSync(HIGHLIGHTER, 'utf8').matchAll(/import\('shiki\/langs\/([\w-]+)\.mjs'\)/g)].map(([, name]) => name);
  if (!names.length)
    throw new Error(`${HIGHLIGHTER} imports no grammar as import('shiki/langs/<name>.mjs'): read its new form in src/bundle/grammars.ts`);
  const grammars = await Promise.all(
    names.map((name) => import(path.join(GRAMMARS, `${name}.mjs`)) as Promise<{ default: { scopeName: string }[] }>),
  );
  return new Set(grammars.flatMap((grammar) => grammar.default.at(-1)?.scopeName ?? []));
};

/**
 * shiki's grammars and themes, each written as a literal. The Java grammar the XML one brings, for the Java of a JSP page, is named and
 * empty: the XML grammar still finds it, and draws tags and attributes as before.
 */
export const plainGrammars: Plugin = {
  name: 'plain-grammars',
  async setup(build) {
    const scopes = await scopesHeld();
    build.onLoad({ filter: /\/@shikijs\/(?:langs|themes)\/dist\/[^/]+\.mjs$/ }, (asked) => ({
      contents: asked.path.endsWith('/langs/dist/java.mjs')
        ? "export default [{ name: 'java', scopeName: 'source.java', patterns: [], repository: {} }];"
        : asLiteral(fs.readFileSync(asked.path, 'utf8'), asked.path, scopes),
      loader: 'js',
    }));
  },
};
