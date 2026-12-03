/**
 * The class a call of a command is judged by (agent-orchestrator, src/admission/class.ts, `callClassOf`), from the command's class for an
 * agent (`agentClassOf`) and what the call says: a call that writes what an agent proposes instead (a factory's rules or its
 * instruction's words, `PROPOSED_INSTEAD`) is out of reach whatever its class; else a plain class is its own; a command that reads bare and sets with
 * some words (a setter) is a read where the call does not set and its `sets` where it does; and a write that is a read under its dry-run
 * flag (`--dry-run`, `?dryRun=All`) is a read exactly where the call says a dry run in words that read as the shell passes them, and is
 * asked of the person otherwise. Every reader of a class judges by it alike: the admit hook from a shell line's words, the floor of an
 * agent's standing token and the api's floor from a request's method and query. The fence cannot say a dry run (a harness checks deny,
 * then ask, then allow, and a hook's allow skips no ask rule), so it allows the dry-run form whole and the admit hook asks each call of it
 * that is no dry run. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A class once a call is judged: what runs unasked, an act, an answer, an ask of the person, or out of reach. */
export type ClassWord = 'read' | 'act' | 'ask' | 'answer' | 'none';

/**
 * A command's class as the judgement reads it (`objects`' `CommandClass`, put in these words by `classReadOf`): a plain class; a setter,
 * by what it is when it sets (`ask` or `none`; it reads bare); or a write that is a read under its dry-run flag. A union of records,
 * since tsverify models no union of a string and a record.
 */
export type ClassRead =
  | { readonly form: 'plain'; readonly is: ClassWord }
  | { readonly form: 'setter'; readonly sets: 'ask' | 'none' }
  | { readonly form: 'dry-run' };

/**
 * What a call says that its class turns on: whether it sets (a word of a setter's `setsBy` typed, or a request by any method but GET);
 * whether it writes what an agent proposes instead (`proposes`: a request whose body carries a field of its command's row of
 * `PROPOSED_INSTEAD`, a factory's rules or its instruction's words; a shell line's flags of that row are denied by the fence's own rules
 * before any judgement, so a line is judged with `proposes` false); whether it says a dry run (the command's dry-run flag parsed as a
 * flag of its own by the command's spec, or `?dryRun=All` on a request); and whether its words read as the shell passes them (`plain`).
 * A shell line is plain only where every character of it is one the shell leaves alone: an ASCII letter or digit, a space, or one of
 * `- _ . / : = , @ +`, which a real call's flags, names, versions, paths, volumes and `--set` words need. Anything else (a quote, a
 * backslash, `$`, a backtick, a brace, a glob's `*` `?` `[`, `~`, `#`, a redirection, a separator, a tab or a line break) may join,
 * split, expand or hide a word, so the line is not plain. A request is always plain, since its query is decoded.
 */
export type CallSaid = { readonly sets: boolean; readonly proposes: boolean; readonly dryRun: boolean; readonly plain: boolean };

/** Whether `said` is a dry run the judgement may trust: said, in words that read as the shell passes them. */
const trustedDryRun = (said: CallSaid) => said.dryRun && said.plain;

const callClassSpec = spec<(cls: ClassRead, said: CallSaid) => ClassWord>({
  ensures: {
    proposedIsOutOfReach: {
      description:
        "A call that writes what an agent proposes instead (a factory's rules or its instruction's words) is out of reach, whatever its class",
      condition: ({ input: [, said], output }) => !said.proposes || output === 'none',
    },
    plainIsItsOwn: {
      description: 'A plain class is the class of every call of it that writes nothing an agent proposes instead',
      condition: ({ input: [cls, said], output }) => cls.form !== 'plain' || said.proposes || output === cls.is,
    },
    setterReadsBare: {
      description: 'A setter called without a word that sets is a read',
      condition: ({ input: [cls, said], output }) => cls.form !== 'setter' || said.sets || said.proposes || output === 'read',
    },
    setterSetsAsItsSets: {
      description: 'A setter called with a word that sets, and writing nothing an agent proposes instead, is what it is when it sets',
      condition: ({ input: [cls, said], output }) => cls.form !== 'setter' || !said.sets || said.proposes || output === cls.sets,
    },
    dryRunIsARead: {
      description: 'A write that reads under its dry-run flag is a read where the call says a dry run in plain words',
      condition: ({ input: [cls, said], output }) =>
        cls.form !== 'dry-run' || !trustedDryRun(said) || said.proposes || output === 'read',
    },
    noDryRunAsks: {
      description: 'A write that reads under its dry-run flag is asked of the person where the call says no dry run',
      condition: ({ input: [cls, said], output }) => cls.form !== 'dry-run' || said.dryRun || said.proposes || output === 'ask',
    },
    hiddenFlagAsks: {
      description:
        'A dry run said on a line the shell may join, split or expand otherwise (any character off the plain set) is asked, never read',
      condition: ({ input: [cls, said], output }) => cls.form !== 'dry-run' || said.plain || said.proposes || output === 'ask',
    },
  },
});

/** `callClassOf`'s type, which `src/admission/class.ts` takes. */
export type CallClassOf = Implementation<typeof callClassSpec>;
