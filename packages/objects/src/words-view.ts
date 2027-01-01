/**
 * The closed words of a closeout's view and its gate's, cut from `words.ts` as it is kept: what draws a node, and who wrote the view.
 * Pure.
 */

/**
 * What one node of a closeout's view or its gate's is drawn by (`CloseoutView`, `GateView`, run-tries.ts): a stack of nodes, the part a
 * field's widget picks (`defaultViewOf`, view.ts), or a part an author alone writes: a table (`Table`), how many items a list holds
 * (`Count`), its first few (`First`), the files the step handed on (`Files`), those its gate asks a yes for (`ChangedFiles`). Each surface
 * draws a part with its own component.
 */
export const VIEW_PARTS = [
  'Stack',
  'Group',
  'Prose',
  'Tag',
  'Figure',
  'YesNo',
  'List',
  'Count',
  'First',
  'Items',
  'Table',
  'Rows',
  'Link',
  'CopyId',
  'Parts',
  'Changes',
  'Questions',
  'Budgets',
  'Asks',
  'Files',
  'ChangedFiles',
  'Json',
] as const;

/** One of `VIEW_PARTS`. */
export type ViewPart = (typeof VIEW_PARTS)[number];

/**
 * Why a part of a view's preview is refused (`ViewPreview`, view-api.ts): `Invalid`, what a save or a run refuses too; the part is
 * past its size (`TooLong`), which for a view is a save's limit too, and for the schema and the output the preview's alone; each other is
 * the preview's alone: the part is past its nesting (`TooDeep`), the check of the output is stopped at its time
 * (`Timeout`) or its memory (`OutOfMemory`), the schema cannot be checked with (`Uncheckable`), the value made for a field is not one its
 * schema takes (`Unsampled`), or the output holds more than one view draws (`Undrawable`).
 */
export const PREVIEW_REASONS = [
  'Invalid',
  'TooLong',
  'TooDeep',
  'Timeout',
  'OutOfMemory',
  'Uncheckable',
  'Unsampled',
  'Undrawable',
] as const;

/** Who wrote a closeout's view or its gate's: Nemia, its default one, or the step's author. */
export const VIEW_SOURCES = ['default', 'authored'] as const;

/** One of `VIEW_SOURCES`. */
export type ViewSource = (typeof VIEW_SOURCES)[number];
