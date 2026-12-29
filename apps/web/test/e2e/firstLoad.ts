/**
 * What the board's built scripts must not hold, read by words: what Home does not draw, in the scripts of its first load, and what
 * `trimmed.ts` leaves out of the build, in any. Pure: `pages/008-home-files.ts` hands it the built scripts and the sources.
 */

/**
 * What a page or a press loads and Home does not draw, each by a few words its code holds: a part joined to the entry has no chunk of its
 * own to be named by, so its words are looked for in the scripts themselves.
 */
const LOADED_LATER = {
  'a step of a run': 'data-step-part',
  "the receipts' sheets": 'No step of it has a check.',
  "the start form's fields": 'What to do',
  "the start of a run's bar": 'The default factory starts runs from Workflows.',
  "the new card's form": 'No factory: chosen at start',
  "the new workflow's form": 'Plain folders',
  'the gauges': 'Reading the wall…',
  'the page that asks for a token': 'Nemia asks every browser for a token.',
  "the library's blocks": 'nemia.blocks.layout',
  Markdown: 'text-[1.15em]',
  'the chart library': 'recharts',
  "the command line's flags": '[--include',
} as const;

/** What the build leaves out, each by words of it and the file, from the repository's root, that writes them. */
export const LEFT_OUT = [
  {
    what: "a served field's description",
    words: 'Opaque, moved by every change of what is served of the run',
    source: 'packages/objects/src/run.ts',
  },
  {
    what: 'a description given through `describedNumber`',
    words: 'How many items remain after this page',
    source: 'packages/objects/src/meta.ts',
  },
  {
    what: 'a description given through a name of its file alone',
    words: 'Its tries whose check had not ended.',
    source: 'packages/objects/src/stats-views.ts',
  },
  {
    what: "React Aria's strings in another language",
    words: 'Fermer',
    source: 'node_modules/react-aria/dist/private/intl/toast/fr-FR.mjs',
  },
] as const;

/** A built script: its file's name and its text. */
type Script = { name: string; text: string };

/**
 * Why the scripts hold what they must not, or undefined where they do not. Words found nowhere are a reason too, those of a part in no
 * script and those left out in no source, since they watch nothing.
 * @param scripts The scripts the board was built into.
 * @param first The names of those Home's `index.html` asks for.
 * @param sourceOf The text of a source file, by its path from the repository's root.
 */
export function wronglyHeld(scripts: readonly Script[], first: ReadonlySet<string>, sourceOf: (file: string) => string) {
  const holding = (words: string) => scripts.filter(({ text }) => text.includes(words)).map(({ name }) => name);
  for (const [what, words] of Object.entries(LOADED_LATER)) {
    const held = holding(words);
    if (!held.length)
      return `no script of the board holds "${words}", by which ${what} is known: update LOADED_LATER in test/e2e/firstLoad.ts`;
    const early = held.filter((name) => first.has(name));
    if (early.length)
      return `Home's first load holds ${what} (${early.join(', ')}): load it where it opens (\`loadedLater\`), and see what reaches it with \`node tools/store-measure/entry.ts\``;
  }
  for (const { what, words, source } of LEFT_OUT) {
    if (!sourceOf(source).includes(words))
      return `${source} no longer writes "${words}", by which ${what} is known: update LEFT_OUT in test/e2e/firstLoad.ts`;
    const held = holding(words);
    if (held.length) return `the board's scripts hold ${what} (${held.join(', ')}): trimmed.ts leaves it out, so see vite.config.ts`;
  }
  return undefined;
}
