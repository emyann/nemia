/**
 * How a role being written on the Roles page stands (apps/web, src/lib/roles.ts, `roleDraftStand`): what it still lacks, or that it can be
 * sent. A write of a role replaces the one of its name whole, so a name a role of the factory has is never sent. Each rule is one resource
 * the api serves, picked from its list, and at least one of the verbs it takes; its names may be none, which is every name. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { ResourceVerb } from 'objects';

/** One rule as it is being picked: its resource, null until one is picked; the verbs ticked; and the names it is limited to. */
export type RuleDraft = {
  readonly resource: string | null;
  readonly verbs: readonly ResourceVerb[];
  readonly resourceNames: readonly string[];
};

/** A role as it is being written: its name, its ends trimmed, and its rules. */
export type RoleDraft = { readonly name: string; readonly rules: readonly RuleDraft[] };

/**
 * How it stands: `unnamed`, no name yet; `taken`, a role of the factory has the name; `unruled`, it has no rule, or one with no resource or
 * no verb; `ready`, it can be sent.
 */
export type RoleDraftStand = 'unnamed' | 'taken' | 'unruled' | 'ready';

/** Whether `rule` grants something: a resource and a verb of it. */
const isWhole = (rule: RuleDraft) => rule.resource !== null && rule.verbs.length > 0;

/** Whether the draft has a rule, and each of them grants something. */
const isRuled = (draft: RoleDraft) => draft.rules.length > 0 && draft.rules.every(isWhole);

const roleDraftSpec = spec<(draft: RoleDraft, taken: readonly string[]) => RoleDraftStand>({
  ensures: {
    aNameIsAskedFirst: {
      description: 'A role with no name is said unnamed, and no other is',
      condition: ({ input: [draft], output }) => (output === 'unnamed') === (draft.name === ''),
    },
    aNameTakenIsNeverSent: {
      description: 'A name a role of the factory has is said taken, whatever the rules, so no role is replaced',
      condition: ({ input: [draft, taken], output }) => (output === 'taken') === (draft.name !== '' && taken.includes(draft.name)),
    },
    everyRuleGrantsSomething: {
      description: 'A role with a free name waits for a rule, and for each of its rules to have a resource and a verb',
      condition: ({ input: [draft, taken], output }) =>
        (output === 'unruled') === (draft.name !== '' && !taken.includes(draft.name) && !isRuled(draft)),
    },
    aWholeDraftIsReady: {
      description: 'A role with a free name and whole rules can be sent, and no other can',
      condition: ({ input: [draft, taken], output }) =>
        (output === 'ready') === (draft.name !== '' && !taken.includes(draft.name) && isRuled(draft)),
    },
  },
});

/** `roleDraftStand`'s type: how `draft` stands among the names `taken` by the factory's roles. */
export type RoleDraftStandOf = Implementation<typeof roleDraftSpec>;
