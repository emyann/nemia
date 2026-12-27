/**
 * The board's one highlighter: shiki's fine-grained build, loaded on first use, with the few languages the board shows (a session's calls
 * and a file the reader opens), in a light and a dark theme. The code block of a transcript and the file reader both take it.
 */
import type { HighlighterCore } from 'shiki/core';
import type { SourceLanguage } from '../../contracts/file-form.contract.ts';

/** Past this many characters a text is shown as it is: a long tool result or file is read, not admired. */
export const HIGHLIGHT_LIMIT = 20_000;

const LIGHT = 'github-light-high-contrast';
const DARK = 'one-dark-pro';

/**
 * The grammar that draws a language. TypeScript is drawn by the tsx grammar, which reads it too, and HTML by the xml grammar (tags and
 * attributes, no script or style inside them), so the board carries neither of the two large grammars that ship with them, which would
 * pass the Design System artifact's cap.
 * @param language The language a text is written in.
 */
export const grammarOf = (language: string) => (language === 'typescript' ? 'tsx' : language === 'html' ? 'xml' : language);

let highlighter: Promise<HighlighterCore> | undefined;

/** The highlighter, loaded once. */
export const highlighterOf = () =>
  (highlighter ??= Promise.all([import('shiki/core'), import('shiki/engine/javascript')]).then(
    ([{ createHighlighterCore }, { createJavaScriptRegexEngine }]) =>
      createHighlighterCore({
        themes: [import('shiki/themes/github-light-high-contrast.mjs'), import('shiki/themes/one-dark-pro.mjs')],
        langs: [
          import('shiki/langs/json.mjs'),
          import('shiki/langs/bash.mjs'),
          import('shiki/langs/diff.mjs'),
          import('shiki/langs/tsx.mjs'),
          import('shiki/langs/markdown.mjs'),
          import('shiki/langs/css.mjs'),
          import('shiki/langs/xml.mjs'),
          import('shiki/langs/yaml.mjs'),
        ],
        engine: createJavaScriptRegexEngine(),
      }),
  ));

/**
 * A theme's grey for a comment, replaced by the board's muted ink: neither theme's grey reads at 4.5 to 1 on the reader's ground. The
 * grey is read from the theme, so the board names no colour of its own.
 */
const mutedOf = (shiki: HighlighterCore, theme: string) => {
  const comment = shiki
    .getTheme(theme)
    .settings.find(({ scope }) => [scope ?? []].flat().some((one) => one.split(',').includes('comment')));
  const grey = comment?.settings.foreground?.toLowerCase();
  return grey === undefined ? {} : { [grey]: 'var(--md-sys-color-on-surface-variant)' };
};

/** A token of a highlighted line: its text and the style that colours it in each theme (`--shiki-light`, `--shiki-dark`). */
export type SourceToken = { content: string; style: Record<string, string> };

/**
 * The lines of `text` as tokens, each carrying both themes' colours, for a reader that draws its own rows. Rejects where the highlighter
 * cannot load; the caller keeps the plain lines.
 * @param text The text to highlight, whole.
 * @param language The language it is written in, any but plain text.
 */
export async function sourceTokens(text: string, language: Exclude<SourceLanguage, 'text'>) {
  const shiki = await highlighterOf();
  const { tokens } = shiki.codeToTokens(text, {
    lang: grammarOf(language),
    themes: { light: LIGHT, dark: DARK },
    defaultColor: false,
    colorReplacements: { [LIGHT]: mutedOf(shiki, LIGHT), [DARK]: mutedOf(shiki, DARK) },
  });
  return tokens.map((line) => line.map((token) => ({ content: token.content, style: { ...token.htmlStyle } }) satisfies SourceToken));
}
