/**
 * The class a call of a command is judged by (agent-orchestrator, src/admission/class.ts, `callClassOf`), from the command's class for an
 * agent (`agentClassOf`) and what the call says: a plain class is its own whatever the call says; a command that reads bare and sets with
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
 * whether it says a dry run (the command's dry-run flag parsed as a flag of its own by the command's spec, or `?dryRun=All` on a
 * request); and whether its words read as the shell passes them (`plain`: its line holds no quote, backslash or `$`, which could join a
 * flag into another argument's value or make one the hook never sees; always true of a request, whose query is decoded).
 */
export type CallSaid = { readonly sets: boolean; readonly dryRun: boolean; readonly plain: boolean };

/** Whether `said` is a dry run the judgement may trust: said, in words that read as the shell passes them. */
const trustedDryRun = (said: CallSaid) => said.dryRun && said.plain;

const callClassSpec = spec<(cls: ClassRead, said: CallSaid) => ClassWord>({
  ensures: {
    plainIsItsOwn: {
      description: 'A plain class is the class of every call of it, whatever the call says',
      condition: ({ input: [cls], output }) => cls.form !== 'plain' || output === cls.is,
    },
    setterReadsBare: {
      description: 'A setter called without a word that sets is a read',
      condition: ({ input: [cls, said], output }) => cls.form !== 'setter' || said.sets || output === 'read',
    },
    setterSetsAsItsSets: {
      description: 'A setter called with a word that sets is what it is when it sets',
      condition: ({ input: [cls, said], output }) => cls.form !== 'setter' || !said.sets || output === cls.sets,
    },
    dryRunIsARead: {
      description: 'A write that reads under its dry-run flag is a read where the call says a dry run in plain words',
      condition: ({ input: [cls, said], output }) => cls.form !== 'dry-run' || !trustedDryRun(said) || output === 'read',
    },
    noDryRunAsks: {
      description: 'A write that reads under its dry-run flag is asked of the person where the call says no dry run',
      condition: ({ input: [cls, said], output }) => cls.form !== 'dry-run' || said.dryRun || output === 'ask',
    },
    hiddenFlagAsks: {
      description: 'A dry run said in words the shell may join or expand otherwise (a quote, a backslash, a $) is asked, never read',
      condition: ({ input: [cls, said], output }) => cls.form !== 'dry-run' || said.plain || output === 'ask',
    },
  },
});

/** `callClassOf`'s type, which `src/admission/class.ts` takes. */
export type CallClassOf = Implementation<typeof callClassSpec>;
