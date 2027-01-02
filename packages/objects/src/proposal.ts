/**
 * The Proposal: a change of a factory's definitions and wiring, said as the very objects apply takes, each at the `resourceVersion` it was
 * read at, served in the factory's namespace. Any agent of a factory proposes in its own; the person approves, or an agent at `auto`
 * where its roles grant it the approval and every change, and under a rule the person confirmed. Its `spec` is the objects, when it
 * applies (`applyAt`), its title and its body; its `status`
 * is the machinery's: the phase, who proposed, who approved and who declined,
 * each change with what it does to access, whether the whole widens
 * access, the objects as they stood before it applied (undo proposes them back), the revisions it made, and a sentence.
 *
 * Beside it, the body a proposal is made with (`ProposalCreate`), whose objects may each carry `edits` of a definition's text in place of
 * its spec: the server makes the whole object of them, so a stored proposal never holds one. Plain Schemas of JSON, as every object of
 * this package is.
 */
import { Schema, Struct } from 'effect';
import { Decided } from './decided.ts';
import type { DeclineWordsRefusal } from '../contracts/decline-words.contract.ts';
import type { ProposalTitleRefusal } from '../contracts/proposal-title.contract.ts';
import { API_VERSION, ObjectMeta, describedNumber, describedOne, listOf } from './meta.ts';
import { ACCESS_CHANGES, APPLY_AT, APPROVED_BY, CHANGE_VERBS, PROPOSABLE_KINDS, PROPOSAL_PHASES } from './words.ts';

/**
 * One object a proposal carries, as apply takes it: its kind, its name and the `resourceVersion` it was read at (absent for one it
 * makes), its spec as that kind's spec says it (absent where it is removed), and the verb (absent: `create` where no resourceVersion is
 * given, `update` where one is).
 */
export const ProposedObject = Schema.Struct({
  apiVersion: Schema.optionalKey(Schema.Literal(API_VERSION).annotate({ description: 'The version the object is under, nemia/v1.' })),
  kind: Schema.Literals(PROPOSABLE_KINDS).annotate({ description: 'The kind of the object.' }),
  metadata: Schema.Struct({
    name: Schema.String.annotate({ description: "The object's name." }),
    namespace: Schema.optionalKey(Schema.String.annotate({ description: "The object's namespace." })),
    resourceVersion: Schema.optionalKey(
      Schema.String.annotate({ description: 'The version the object was read at; absent for one the proposal makes.' }),
    ),
  }).annotate({ description: 'Which object it is, and the version it was read at.' }),
  spec: Schema.optionalKey(
    describedOne(Schema.Unknown, "The object's spec as its kind's spec says it; absent where the object is removed."),
  ),
  verb: Schema.optionalKey(
    Schema.Literals(CHANGE_VERBS).annotate({
      description: 'What the proposal does to the object; absent: create where no resourceVersion is given, update where one is.',
    }),
  ),
});
export type ProposedObject = typeof ProposedObject.Type;

/**
 * One edit of a Workflow's, an Agent's or a Skill's text: `old`, which stands there once, replaced by `new`. The text is a step's
 * (`step`), another file's of the definition (`file`), or, with neither, its page: WORKFLOW.md, the agent's file or SKILL.md.
 */
export const DefinitionEdit = Schema.Struct({
  step: Schema.optionalKey(
    Schema.String.annotate({
      description: "The workflow's step whose text is edited, by its name; not with file, and a Workflow's alone.",
    }),
  ),
  file: Schema.optionalKey(
    Schema.String.annotate({
      description:
        "The definition's other file that is edited, by the name its spec gives it; not with step. With neither, the edit is of its page: a workflow's WORKFLOW.md, an agent's file, a skill's SKILL.md.",
    }),
  ),
  old: Schema.String.annotate({
    description: 'The text to replace, exactly as it stands, its line breaks and spaces included: it must stand there once.',
  }),
  new: Schema.String.annotate({ description: 'The text put in its place; empty to take the old one out.' }),
}).annotate({ description: "One exact replacement in a definition's text, made on what the edit before it left." });
export type DefinitionEdit = typeof DefinitionEdit.Type;

/** An object of a proposal being made: as the proposal will hold it, or its `edits` in place of its spec. */
export const ProposedChange = ProposedObject.mapFields((fields) => ({
  ...fields,
  edits: Schema.optionalKey(
    Schema.Array(DefinitionEdit).annotate({
      description:
        'In place of spec, to change a few lines of a Workflow, an Agent or a Skill of any size: the edits, made in their order on its text at the resourceVersion given.',
    }),
  ),
}));
export type ProposedChange = typeof ProposedChange.Type;

/** The most a title may hold where a proposal is made, in UTF-16 code units as a string's `length` counts them. */
export const PROPOSAL_TITLE_MOST = 120;

/**
 * Why a proposal's title is refused, in words that name the fix, or undefined where it is taken: blank, holding a line break, or (where a
 * most is given) longer than that most.
 *
 * @param title The title asked.
 * @param most The most it may hold, or undefined for no limit, as a stored title is read.
 * @public
 */
export const proposalTitleRefusal: ProposalTitleRefusal = (title, most) => {
  if (title.trim() === '') return 'a proposal needs a title: send "title" as one line that says what it changes.';
  if (title.includes('\n') || title.includes('\r'))
    return 'a title is one line: take the line breaks out of "title" and put the rest in "body".';
  if (most !== undefined && title.length > most)
    return `a title holds ${most} characters at most, and this one holds ${title.length}: shorten "title" and put the rest in "body".`;
  return undefined;
};

/** The title field, held to `most` where one is given. */
const titleHeld = (most: number | undefined) =>
  Schema.String.annotate({ description: 'The title: one line that says what the proposal changes.' }).check(
    Schema.makeFilter((title: string) => proposalTitleRefusal(title, most) ?? true),
  );

/** The struct of what a proposal asks, its objects as `objects` takes them and its title held to `most`. */
const specOf = <Objects extends Schema.Constraint>(objects: Objects, most: number | undefined) =>
  Schema.Struct({
    objects,
    applyAt: Schema.optionalKey(Schema.Literals(APPLY_AT).annotate({ description: 'When the proposal applies; absent: at approval.' })),
    title: titleHeld(most),
    body: Schema.optionalKey(
      Schema.String.annotate({
        description: "What it is and why it is proposed, as Markdown, in the proposer's words; absent where the title says it.",
      }),
    ),
  }).annotate({
    description:
      'What the proposal asks: the objects it applies, each as apply takes it, when it applies (at approval where absent), its one-line title and, where it has one, its Markdown body.',
  });

/** What a proposal asks, as it is stored: its title is held to no most, since a record of before titles is rewritten whole. */
export const ProposalSpec = specOf(
  Schema.Array(ProposedObject).annotate({ description: 'The objects the proposal applies, each as apply takes it.' }),
  undefined,
);
export type ProposalSpec = typeof ProposalSpec.Type;

/** One change a proposal makes, as the machinery reads it: the resource (`workflows`, `agents`, …), the name, the verb, its access. */
export const ProposalChange = Schema.Struct({
  resource: Schema.String.annotate({ description: 'The resource it changes: `workflows`, `agents`, and so on.' }),
  name: Schema.String.annotate({ description: 'The name of the object it changes.' }),
  verb: Schema.Literals(CHANGE_VERBS).annotate({ description: 'What it does to the object.' }),
  access: Schema.Literals(ACCESS_CHANGES).annotate({ description: 'What the change does to access.' }),
  widenedBy: Schema.optionalKey(
    Schema.Array(Schema.String).annotate({
      description:
        'What the change widens by, one line each: a rule it lets through anew, a deny it drops, and a permission mode that reaches further; absent where it widens nothing.',
    }),
  ),
  warnings: Schema.optionalKey(
    Schema.Array(Schema.String).annotate({
      description:
        'What the approver should know before a yes, one line each: who still names a skill the change removes, and how long the text of a removed home file is kept; absent where there is nothing to say.',
    }),
  ),
});
export type ProposalChange = typeof ProposalChange.Type;

/** Who proposed: the agent of the session that called, and its run and step where it was a run's, or the user (all absent: the user
 * `owner`). */
export const ProposedBy = Schema.Struct({
  user: Schema.optionalKey(
    Schema.String.annotate({
      description: 'The user that proposed it; absent for an agent, and for the owner on a record that names none.',
    }),
  ),
  agent: Schema.optionalKey(Schema.String.annotate({ description: 'The agent of the session that called; absent for a user.' })),
  run: Schema.optionalKey(
    Schema.String.annotate({ description: "The id of the run the session was a step of; absent where it was no run's." }),
  ),
  step: Schema.optionalKey(Schema.String.annotate({ description: "The name of the step the session was; absent where it was no run's." })),
});
export type ProposedBy = typeof ProposedBy.Type;

/** Who approved: the person outright, or a user or an agent under the rule named; and whose decision it was, where they said. */
export const ApprovedByOf = Schema.Struct({
  by: Schema.Literals(APPROVED_BY).annotate({ description: 'Who approved it: the person, or an agent under a rule.' }),
  user: Schema.optionalKey(
    Schema.String.annotate({
      description: 'The user that approved it: owner for an approval outright, or the user whose bindings judged the rule.',
    }),
  ),
  agent: Schema.optionalKey(Schema.String.annotate({ description: 'The agent that approved it, where one did.' })),
  rule: Schema.optionalKey(Schema.String.annotate({ description: 'The id of the rule the agent approved it under.' })),
  at: Schema.String.annotate({ description: 'When it was approved, as an ISO 8601 time.' }),
  decided: Schema.optionalKey(Decided),
});
export type ApprovedByOf = typeof ApprovedByOf.Type;

/**
 * Who declined: the user or the agent that called, when, and why and whose decision it was where they said; a stored message is held to
 * no most.
 */
export const DeclinedBy = Schema.Struct({
  user: Schema.optionalKey(Schema.String.annotate({ description: 'The user that declined it; absent where an agent did.' })),
  agent: Schema.optionalKey(Schema.String.annotate({ description: 'The agent that declined it, where one did.' })),
  at: Schema.String.annotate({ description: 'When it was declined, as an ISO 8601 time.' }),
  decided: Schema.optionalKey(Decided),
  message: Schema.optionalKey(
    Schema.String.annotate({ description: 'Why it was declined, in the words of who declined it; absent where they gave none.' }),
  ),
});
export type DeclinedBy = typeof DeclinedBy.Type;

/**
 * The machinery's account of a proposal: its phase, who proposed, approved and declined it, its changes, whether it widens access,
 * the objects as
 * they stood before it applied (absent until it applies, and an object it made absent from it), the revisions it made, the objects it
 * wrote before a write failed (`written`), and a sentence saying why it stands where it does.
 */
export const ProposalStatus = Schema.Struct({
  phase: Schema.Literals(PROPOSAL_PHASES).annotate({ description: 'Where the proposal stands in its life.' }),
  applyingBy: Schema.optionalKey(
    Schema.Struct({
      pid: Schema.Finite.annotate({ description: "The process's id." }),
      procStart: Schema.optionalKey(
        Schema.Finite.annotate({
          description:
            "When the process started, in the machine's clock ticks, where it says; tells the process from another that took its id.",
        }),
      ),
    }).annotate({
      description:
        'The process that applies the proposal now, held only while it is applying; a pass fails the claim once that process has ended.',
    }),
  ),
  proposedBy: ProposedBy.annotate({ description: 'Who proposed it.' }),
  approvedBy: Schema.optionalKey(ApprovedByOf.annotate({ description: 'Who approved it, and when; absent until it is approved.' })),
  declinedBy: Schema.optionalKey(
    DeclinedBy.annotate({ description: 'Who declined it, when, and why where they said; absent unless it was declined.' }),
  ),
  changes: Schema.Array(ProposalChange).annotate({ description: 'Each change it makes, with what it does to access.' }),
  widens: Schema.Boolean.annotate({ description: 'Whether the whole proposal widens access.' }),
  before: Schema.optionalKey(
    Schema.Array(ProposedObject).annotate({
      description:
        'The objects as they stood before it applied, which undo proposes back; absent until it applies, and an object it made is absent from it.',
    }),
  ),
  revisions: Schema.optionalKey(Schema.Array(Schema.String).annotate({ description: 'The revisions it made.' })),
  written: Schema.optionalKey(Schema.Array(Schema.String).annotate({ description: 'The objects it wrote before a write failed.' })),
  message: Schema.optionalKey(Schema.String.annotate({ description: 'A sentence saying why the proposal stands where it does.' })),
}).annotate({
  description:
    "The machinery's account of the proposal: its phase, who proposed, approved and declined it, its changes and whether it widens access, the objects as they stood before it applied, the revisions it made, and why it stands where it does.",
});
export type ProposalStatus = typeof ProposalStatus.Type;

/** A proposal, as an object. */
export const Proposal = Schema.Struct({
  apiVersion: Schema.Literal(API_VERSION).annotate({ description: 'The version the object is served under, nemia/v1.' }),
  kind: Schema.Literal('Proposal').annotate({
    description: "What the object is: a Proposal, a change of a factory's definitions and wiring waiting on an approval.",
  }),
  metadata: ObjectMeta,
  spec: ProposalSpec,
  status: ProposalStatus,
});
export type Proposal = typeof Proposal.Type;

/** An object of a proposal as a list serves it: which object it is and what is done to it, without its spec. */
const ListedObject = ProposedObject.mapFields(Struct.omit(['spec']));

/** A change of a listed proposal: the change, and the lines it adds and removes where the list counts them. */
const ListedChange = ProposalChange.mapFields((fields) => ({
  ...fields,
  lines: Schema.optionalKey(
    Schema.Struct({
      added: describedNumber('The lines the change adds to the object, as its page diffs them.'),
      removed: describedNumber('The lines the change removes from the object, as its page diffs them.'),
    }).annotate({
      description:
        'The lines the change adds and removes, as its page counts them: against the objects as they stood before it applied for an applied proposal, against the definitions as they stand now for one still to apply; absent for a proposal put aside or failed, an applied one that kept no before, and a definition that could not be read.',
    }),
  ),
}));

/** A proposal as a list serves it: its object without its objects' specs, which a read of the proposal answers. */
export const ProposalListed = Schema.Struct({
  ...Proposal.fields,
  spec: ProposalSpec.mapFields((fields) => ({
    ...fields,
    objects: Schema.Array(ListedObject).annotate({
      description:
        'The objects the proposal applies, each by its kind, name and verb, without its spec, which a read of the proposal answers.',
    }),
  })).annotate({
    description:
      'What the proposal asks, its objects without their specs: the objects it applies, when it applies, its title and its body.',
  }),
  status: ProposalStatus.mapFields((fields) => ({
    ...fields,
    changes: Schema.Array(ListedChange).annotate({
      description: 'Each change it makes, with what it does to access and the lines it adds and removes where the list counts them.',
    }),
    before: Schema.optionalKey(
      Schema.Array(ListedObject).annotate({
        description:
          'The objects as they stood before it applied, without their specs, which a read of the proposal answers; absent until it applies.',
      }),
    ),
  })).annotate({
    description:
      "The machinery's account of the proposal, the objects before it applied without their specs: its phase, who proposed, approved and declined it, its changes and whether it widens access, the revisions it made, and why it stands where it does.",
  }),
}).annotate({ description: "A proposal as a list serves it, without its files' content (LISTED_WITHOUT)." });
type ProposalListed = typeof ProposalListed.Type;

/** A page of a factory's proposals, each without its objects' specs. */
export const ProposalList = listOf('Proposal', ProposalListed);
export type ProposalList = typeof ProposalList.Type;

/**
 * A proposal made (`POST …/proposals`): its spec, each object whole or by its edits, its title held to `PROPOSAL_TITLE_MOST`; the
 * machinery names it from its title and reads who proposed it from the caller.
 */
export const ProposalCreate = specOf(
  Schema.Array(ProposedChange).annotate({
    description: 'The objects the proposal applies, each as apply takes it, or with edits in place of its spec.',
  }),
  PROPOSAL_TITLE_MOST,
);
export type ProposalCreate = typeof ProposalCreate.Type;

/**
 * An undo asked (`POST …/proposals/<name>/undo`) beside the proposal undone: the title and the body of the new proposal, each as a
 * created proposal's, the title held to `PROPOSAL_TITLE_MOST`; the machinery builds its objects from the proposal undone.
 */
export const ProposalUndo = Schema.Struct({
  title: Schema.optionalKey(titleHeld(PROPOSAL_TITLE_MOST)),
  body: Schema.optionalKey(
    Schema.String.annotate({ description: "Why it is undone, as Markdown, in the proposer's words; absent where the title says it." }),
  ),
}).annotate({
  description:
    "What an undo asks beside the proposal undone: the new proposal's one-line title (`Undo <proposal>` where absent) and its Markdown body.",
});
export type ProposalUndo = typeof ProposalUndo.Type;

/** The most the words given with a decline may hold, in UTF-16 code units as a string's `length` counts them. */
export const DECLINE_WORDS_MOST = 1000;

/**
 * Why the words given with a decline are refused, in words that name the fix, or undefined where they are taken: blank, or longer than
 * the most given.
 *
 * @param words The words given.
 * @param most The most they may hold.
 * @public
 */
export const declineWordsRefusal: DeclineWordsRefusal = (words, most) => {
  if (words.trim() === '') return 'the message of a decline is blank: leave the message out, or say in it why.';
  if (words.length > most)
    return `the message of a decline holds ${most} characters at most, and this one holds ${words.length}: say it shorter.`;
  return undefined;
};

/** An approval asked (`POST …/proposals/<name>/approve`): whose decision it is, where who approves says it. */
export const ProposalApprove = Schema.Struct({ decided: Schema.optionalKey(Decided) }).annotate({
  identifier: 'ProposalApprove',
  description: 'What an approval says beside the proposal approved: whose decision it was, or nothing.',
});
export type ProposalApprove = typeof ProposalApprove.Type;

/** A decline asked (`POST …/proposals/<name>/decline`): why, where who declines says it, held to `DECLINE_WORDS_MOST`. */
export const ProposalDecline = Schema.Struct({
  message: Schema.optionalKey(
    Schema.String.annotate({
      description: `Why it is declined, for whoever proposed it: ${DECLINE_WORDS_MOST} characters at most, and never blank; absent to say nothing.`,
    }).check(Schema.makeFilter((words: string) => declineWordsRefusal(words, DECLINE_WORDS_MOST) ?? true)),
  ),
  decided: Schema.optionalKey(Decided),
}).annotate({
  identifier: 'ProposalDecline',
  description: 'What a decline says beside the proposal declined: why, and whose decision it was, each where who declines says it.',
});
export type ProposalDecline = typeof ProposalDecline.Type;
