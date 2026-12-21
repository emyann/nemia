/**
 * The words a definition item is checked against at sign-off, held here because the shape a closeout is read by loads no more of Effect
 * than Data (`test/refusal.test.ts`) and `objects` loads all of it: each is the one `objects` holds, and `proposal-words.test.ts` says so.
 */

/** When a proposal applies (objects' `APPLY_AT`). */
export const APPLY_AT_WORDS = ['approval', 'run-end'] as const;

/** What an object of a proposal does (objects' `CHANGE_VERBS`). */
export const CHANGE_VERB_WORDS = ['create', 'update', 'delete'] as const;

/** The kinds a proposal carries (objects' `PROPOSABLE_KINDS`). */
export const PROPOSABLE_KIND_WORDS = [
  'Workflow',
  'Agent',
  'Skill',
  'Hire',
  'McpServer',
  'Factory',
  'LibraryAdd',
  'Role',
  'RoleBinding',
] as const;

/** The most a proposal's title may hold (objects' `PROPOSAL_TITLE_MOST`). */
export const TITLE_MOST = 120;

/**
 * Why a title is refused, or undefined where it is taken (objects' `proposalTitleRefusal` at `PROPOSAL_TITLE_MOST`).
 * @param title The title asked.
 */
export const titleRefusal = (title: string) => {
  if (title.trim() === '') return 'a proposal needs a title: send "title" as one line that says what it changes.';
  if (title.includes('\n') || title.includes('\r'))
    return 'a title is one line: take the line breaks out of "title" and put the rest in "body".';
  if (title.length > TITLE_MOST)
    return `a title holds ${TITLE_MOST} characters at most, and this one holds ${title.length}: shorten "title" and put the rest in "body".`;
  return undefined;
};
