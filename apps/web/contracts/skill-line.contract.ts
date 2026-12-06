/**
 * The line that names a skill in the instructions of the layer it is added to, which the skill picker offers once Add has put the skill
 * on the form's `skills:` (apps/web, src/lib/skills.ts, `lineOf` and `withLine`). A skill listed is offered to a session by its name and
 * description, and loaded when the work points to it; the line is the person's way to say when, in their own words. It is offered,
 * prefilled and optional: never written without the person's press.
 *
 * - `lineOf`: `named` where the instructions already name the skill (its name in backticks), so nothing is offered; else `offer`, the
 *   line prefilled from the skill's description: `Load the \`<name>\` skill when <when>.`, where `<when>` is what the description says
 *   after an opening `Use when`, `Use it when`, `Use this skill when` or `When`, or else `the work calls for it: <description>`, or, with
 *   no description, `the work calls for it`. The description's line breaks and runs of spaces read as one space; its closing periods are
 *   dropped, so the line ends on one.
 * - `withLine`: the instructions with the line written as a paragraph of its own at their end. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A skill as its line names it: its name, its folder's, and what its SKILL.md says it is for; null where none reads. */
export type LinedSkill = {
  /** The skill's name, its folder's. */
  readonly name: string;
  /** What the skill is for, as its SKILL.md's `description:` says; null where none reads. */
  readonly description: string | null;
};

/** What the picker offers to write for a skill just added: nothing, since the instructions name it already, or the line, prefilled. */
export type LineOffer = { readonly kind: 'named' } | { readonly kind: 'offer'; readonly line: string };

/** Whether `body` names the skill `name`: its name in backticks, as a line of `lineOf`'s writes it. */
const names = (body: string, name: string) => body.includes(`\`${name}\``);

/** How every line of `lineOf`'s opens. */
const opening = (name: string) => `Load the \`${name}\` skill when `;

/** The opening of a description that already says when: `Use when`, `Use it when`, `Use this skill when`, `When`. */
const WHEN_OPENER = /^(?:use (?:this skill |it )?)?when\s+/i;

/** A description as one line, its runs of white space one space, its closing periods dropped; empty for none. */
const words = (description: string | null) =>
  (description ?? '')
    .replace(/\s+/g, ' ')
    .replace(/[\s.]+$/, '')
    .trim();

/** What a description says after its opener, where it opens by saying when and says something after; null elsewhere. */
const afterOpener = (description: string | null) => {
  const said = words(description);
  const rest = said.replace(WHEN_OPENER, '');
  return rest !== said && rest.length > 0 ? rest : null;
};

const lineOfSpec = spec<(skill: LinedSkill, body: string) => LineOffer>({
  requires: ({ input: [skill] }) => skill.name.length > 0 && !/\s/.test(skill.name),
  ensures: {
    namedExactlyWhereTheInstructionsNameIt: {
      description: 'Nothing is offered exactly where the instructions already name the skill, in backticks',
      condition: ({ input: [skill, body], output }) => (output.kind === 'named') === names(body, skill.name),
    },
    theLineOpensOnTheSkill: {
      description: 'The line offered opens by naming the skill and saying when to load it',
      condition: ({ input: [skill], output }) => output.kind !== 'offer' || output.line.startsWith(opening(skill.name)),
    },
    theLineIsOneLine: {
      description: 'The line offered is one line, whatever line breaks the description holds',
      condition: ({ output }) => output.kind !== 'offer' || !/[\r\n]/.test(output.line),
    },
    theLineEndsOnOnePeriod: {
      description: 'The line offered ends on one period, whatever periods the description closes on',
      condition: ({ output }) => output.kind !== 'offer' || (output.line.endsWith('.') && !output.line.endsWith('..')),
    },
    aDescriptionThatSaysWhenIsTakenAsTheWhen: {
      description: 'A description that opens by saying when gives the line its words after that opener',
      condition: ({ input: [skill], output }) => {
        const rest = afterOpener(skill.description);
        return output.kind !== 'offer' || rest === null || output.line === `${opening(skill.name)}${rest}.`;
      },
    },
    anyOtherDescriptionFollowsTheWorkCallsForIt: {
      description: 'A description that does not open by saying when follows "the work calls for it", whole',
      condition: ({ input: [skill], output }) => {
        const said = words(skill.description);
        return (
          output.kind !== 'offer' ||
          said.length === 0 ||
          afterOpener(skill.description) !== null ||
          output.line === `${opening(skill.name)}the work calls for it: ${said}.`
        );
      },
    },
    noDescriptionSaysTheWorkCallsForIt: {
      description: 'A skill with no description, or one of white space alone, is to be loaded when the work calls for it',
      condition: ({ input: [skill], output }) =>
        output.kind !== 'offer' || words(skill.description).length > 0 || output.line === `${opening(skill.name)}the work calls for it.`,
    },
  },
});

/** `lineOf`'s type, which src/lib/skills.ts takes. */
export type LineOf = Implementation<typeof lineOfSpec>;

const withLineSpec = spec<(body: string, line: string) => string>({
  requires: ({ input: [, line] }) => line.length > 0 && line === line.trim() && !/[\r\n]/.test(line),
  ensures: {
    theInstructionsAreKept: {
      description: 'The instructions are kept as written, but the white space they end on',
      condition: ({ input: [body], output }) => output.startsWith(body.trimEnd()),
    },
    noInstructionsIsTheLineAlone: {
      description: 'Instructions of nothing, or of white space alone, become the line',
      condition: ({ input: [body, line], output }) => body.trim().length > 0 || output === `${line}\n`,
    },
    theLineIsAParagraphOfItsOwn: {
      description: 'Under instructions that say something, the line is a paragraph of its own, after one blank line, ending the text',
      condition: ({ input: [body, line], output }) => body.trim().length === 0 || output === `${body.trimEnd()}\n\n${line}\n`,
    },
  },
});

/** `withLine`'s type, which src/lib/skills.ts takes. */
export type WithLine = Implementation<typeof withLineSpec>;
