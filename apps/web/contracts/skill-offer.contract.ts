/**
 * What the skill picker offers for one skill of its list (apps/web, src/lib/skills.ts, `offerOf`), off the skill as the list reads it
 * and the names the agent's form gives already:
 *
 * - `refused`: its SKILL.md does not read (the package's error, or no card entry), so no agent can be given it, and nothing is offered;
 * - `found`: a builtin skill whose name your library or the repository has too, so a start finds that one first: neither Add nor
 *   Copy, since adding the name gives the other skill, and a copy would write over yours or hide the repository's;
 * - `given`: the form names it already;
 * - `add`: the form does not name it yet, and Add gives it by name.
 *
 * `copy` says, on `add` and `given`, whether Copy is offered beside: for a builtin skill that no place shadows, Copy writes its folder
 * into your library, for a person who wants to change it; a skill of yours or of the repository is given where it is, and has no copy.
 * A builtin skill no place shadows is added by name, as any other: a step finds Nemia's own skills last, after every place
 * (packages/agent-orchestrator/src/skills/read.store.ts, `skillsFor`). Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { DefinitionOrigin } from 'objects';

/** Where else an agent of yours finds a builtin skill's name: your library or the repository. */
export type ShadowedIn = Extract<DefinitionOrigin, 'user' | 'repo'>;

/**
 * One skill as the picker's list reads it: its name, its place, its card entry, why it does not read, and where its name is found
 * besides.
 */
export type OfferedSkill = {
  /** The skill's name, its folder's. */
  readonly name: string;
  /** The place it is listed in. */
  readonly from: DefinitionOrigin;
  /** Its card entry; null where its SKILL.md does not read as one. */
  readonly entry: { readonly name: string } | null;
  /** Why it does not read, in the package's words; null where it reads. */
  readonly error: string | null;
  /** For a builtin skill, the place an agent of yours finds a skill of its name in first; null elsewhere, and where none has it. */
  readonly found: ShadowedIn | null;
};

/** What the picker offers for one skill: Add, given already, found elsewhere first, or why nothing; `copy` whether Copy stands beside. */
export type SkillOffer =
  | { readonly kind: 'add'; readonly copy: boolean }
  | { readonly kind: 'given'; readonly copy: boolean }
  | { readonly kind: 'found'; readonly where: ShadowedIn }
  | { readonly kind: 'refused'; readonly why: string };

/** Whether the skill does not read: the package refused it, or it has no card entry. */
const unread = (row: OfferedSkill) => row.error !== null || row.entry === null;

/** Whether a start finds another skill of this builtin skill's name first. */
const shadowed = (row: OfferedSkill) => row.from === 'builtin' && row.found !== null;

/** Whether the skill can be given: it reads, and no other skill of its name is found before it. */
const offerable = (row: OfferedSkill) => !unread(row) && !shadowed(row);

const skillOfferSpec = spec<(row: OfferedSkill, given: readonly string[]) => SkillOffer>({
  ensures: {
    refusedExactlyWhereItDoesNotRead: {
      description: 'A skill is refused exactly where its SKILL.md does not read',
      condition: ({ input: [row], output }) => (output.kind === 'refused') === unread(row),
    },
    refusedInThePackagesWords: {
      description: "A skill the package refused, with words, says the package's words",
      condition: ({ input: [row], output }) => output.kind !== 'refused' || !row.error || output.why === row.error,
    },
    refusedSaysWhy: {
      description: 'A refusal always says why',
      condition: ({ output }) => output.kind !== 'refused' || output.why.length > 0,
    },
    foundExactlyForAShadowedBuiltin: {
      description: 'A builtin skill that reads is said found elsewhere exactly where your library or the repository has its name',
      condition: ({ input: [row], output }) => (output.kind === 'found') === (!unread(row) && shadowed(row)),
    },
    foundNamesWhereTheNameIs: {
      description: 'A builtin skill found elsewhere names the place that has its name',
      condition: ({ input: [row], output }) => output.kind !== 'found' || output.where === row.found,
    },
    givenExactlyWhereTheFormNamesIt: {
      description: 'A skill that can be given is said given exactly where the form names it, a builtin one included',
      condition: ({ input: [row, given], output }) => (output.kind === 'given') === (offerable(row) && given.includes(row.name)),
    },
    addExactlyWhereTheFormDoesNotNameIt: {
      description:
        'Add is offered exactly for a skill that can be given and the form does not name, a builtin one no place shadows included',
      condition: ({ input: [row, given], output }) => (output.kind === 'add') === (offerable(row) && !given.includes(row.name)),
    },
    copyExactlyForABuiltin: {
      description: "Copy stands beside a skill that can be given exactly where it is Nemia's own: yours and the repository's have none",
      condition: ({ input: [row], output }) =>
        (output.kind !== 'add' && output.kind !== 'given') || output.copy === (row.from === 'builtin'),
    },
  },
});

/** `offerOf`'s type, which src/lib/skills.ts takes. */
export type OfferOf = Implementation<typeof skillOfferSpec>;
