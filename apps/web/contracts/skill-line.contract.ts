/**
 * The line that names a skill in the instructions of the layer it is added to, which the skill picker offers once Add has put the skill
 * on the form's `skills:` (apps/web, src/lib/skills.ts, `lineOf` and `withLine`). A skill listed is offered to a session by its name and
 * description, and loaded when the work points to it; the line is the person's way to say when, in their own words. It is offered,
 * prefilled and optional: never written without the person's press.
 *
 * - `lineOf`: `named` where the instructions already name the skill (its name in backticks), so nothing is offered; else `offer`, the
 *   line prefilled from the skill's description: `Load the \`<name>\` skill when <when>.`, where `<when>` is what the description says
 *   after an opening `Use when `, `Use it when `, `Use this skill when ` or `When `, or else `the work calls for it: <description>`, or,
 *   with no description, `the work calls for it`. The description is handed over as one line (`oneLineOf`, src/lib/skills.ts: its line
 *   breaks and runs of spaces one space, its closing periods dropped, null where nothing is left), a precondition the verifier, which
 *   reads no regular expression, holds the caller to; so the line is one line ending on one period: the exact words of each case say
 *   so, with no law of their own.
 * - `withLine`: the instructions, handed over with no white space at their end (the caller's `trimEnd`, which the verifier cannot reason
 *   about), with the line written as a paragraph of its own at their end. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A skill as its line names it: its name, its folder's, and what its SKILL.md says it is for, as one line; null where none reads. */
export type LinedSkill = {
  /** The skill's name, its folder's. */
  readonly name: string;
  /** What the skill is for, as its SKILL.md's `description:` says, in one line with no closing period; null where none reads. */
  readonly description: string | null;
};

/** What the picker offers to write for a skill just added: nothing, since the instructions name it already, or the line, prefilled. */
export type LineOffer = { readonly kind: 'named' } | { readonly kind: 'offer'; readonly line: string };

/** Whether `body` names the skill `name`: its name in backticks, as a line of `lineOf`'s writes it. */
const names = (body: string, name: string) => body.includes('`' + name + '`');

/** How every line of `lineOf`'s opens. */
const opening = (name: string) => 'Load the `' + name + '` skill when ';

/** What `description` says after `opener`, where it opens with it and says something after; null elsewhere. */
const after = (description: string, opener: string) =>
  description.startsWith(opener) && description.length > opener.length ? description.slice(opener.length) : null;

/** What a description says after an opener that already says when (`Use when `, `Use it when `, `Use this skill when `, `When `). */
const afterOpener = (description: string | null) => {
  if (description === null) return null;
  const use = after(description, 'Use when ');
  if (use !== null) return use;
  const it = after(description, 'Use it when ');
  if (it !== null) return it;
  const skill = after(description, 'Use this skill when ');
  if (skill !== null) return skill;
  return after(description, 'When ');
};

/** Whether `text` is one line: no line break in it. */
const oneLine = (text: string) => !text.includes('\n') && !text.includes('\r');

const lineOfSpec = spec<(skill: LinedSkill, body: string) => LineOffer>({
  requires: ({ input: [skill] }) =>
    skill.name.length > 0 &&
    !skill.name.includes(' ') &&
    !skill.name.includes('\t') &&
    oneLine(skill.name) &&
    (skill.description === null ||
      (skill.description.length > 0 &&
        skill.description === skill.description.trim() &&
        oneLine(skill.description) &&
        !skill.description.includes('  ') &&
        !skill.description.includes('\t') &&
        !skill.description.endsWith('.'))),
  ensures: {
    namedExactlyWhereTheInstructionsNameIt: {
      description: 'Nothing is offered exactly where the instructions already name the skill, in backticks',
      condition: ({ input: [skill, body], output }) => (output.kind === 'named') === names(body, skill.name),
    },
    theLineOpensOnTheSkill: {
      description: 'The line offered opens by naming the skill and saying when to load it',
      condition: ({ input: [skill], output }) => output.kind !== 'offer' || output.line.startsWith(opening(skill.name)),
    },
    aDescriptionThatSaysWhenIsTakenAsTheWhen: {
      description: 'A description that opens by saying when gives the line its words after that opener',
      condition: ({ input: [skill], output }) => {
        const rest = afterOpener(skill.description);
        return output.kind !== 'offer' || rest === null || output.line === opening(skill.name) + rest + '.';
      },
    },
    anyOtherDescriptionFollowsTheWorkCallsForIt: {
      description: 'A description that does not open by saying when follows "the work calls for it", whole',
      condition: ({ input: [skill], output }) =>
        output.kind !== 'offer' ||
        skill.description === null ||
        afterOpener(skill.description) !== null ||
        output.line === opening(skill.name) + 'the work calls for it: ' + skill.description + '.',
    },
    noDescriptionSaysTheWorkCallsForIt: {
      description: 'A skill with no description is to be loaded when the work calls for it',
      condition: ({ input: [skill], output }) =>
        output.kind !== 'offer' || skill.description !== null || output.line === opening(skill.name) + 'the work calls for it.',
    },
  },
});

/** `lineOf`'s type, which src/lib/skills.ts takes. */
export type LineOf = Implementation<typeof lineOfSpec>;

const withLineSpec = spec<(body: string, line: string) => string>({
  requires: ({ input: [body, line] }) => body === body.trimEnd() && line.length > 0 && line === line.trim() && oneLine(line),
  ensures: {
    theInstructionsAreKept: {
      description: 'The instructions are kept as written',
      condition: ({ input: [body], output }) => output.startsWith(body),
    },
    noInstructionsIsTheLineAlone: {
      description: 'Instructions of nothing become the line',
      condition: ({ input: [body, line], output }) => body.length > 0 || output === line + '\n',
    },
    theLineIsAParagraphOfItsOwn: {
      description: 'Under instructions that say something, the line is a paragraph of its own, after one blank line, ending the text',
      condition: ({ input: [body, line], output }) => body.length === 0 || output === body + '\n\n' + line + '\n',
    },
  },
});

/** `withLine`'s type, which src/lib/skills.ts takes. */
export type WithLine = Implementation<typeof withLineSpec>;
