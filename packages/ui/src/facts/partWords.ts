/** The words the parts of a view say of their own, whatever the step. */

/**
 * The words of a series of questions (`Questions`): that a question takes several answers, which option its asker picks and which was
 * chosen, who answered, and the two ways out a surface supplies on every question, as the Agent SDK's question tool supplies "Other"
 * itself: no agent writes them.
 */
export const SERIES = {
  takesAny: 'Choose any',
  pick: 'Its pick',
  chosen: 'chosen',
  answered: 'Answered',
  approved: 'Approved',
  withNote: (note: string) => `, with the note “${note}”`,
  addWords: 'Add your words',
  words: (title: string) => `Your own words on ${title}`,
  ways: { else: 'Something else', none: 'None of these' },
  wayWords: { else: 'Say it in your words', none: 'Why none fits (optional)' },
  beside: 'Your words (optional)',
} as const;

/** What opens the whole of something cut: its face, and its name to a screen reader. */
export const READ_ALL = { face: 'All of it', named: (title: string) => `All of it, ${title}` } as const;
