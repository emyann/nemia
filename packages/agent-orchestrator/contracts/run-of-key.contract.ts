/**
 * Which run a key the store wrote names (agent-orchestrator, src/runs/run-keys.ts, `runOfKey`): what the run controller's wake reads to
 * put a run on its work queue. A key names a run when it is the key a write of the run's row is published under (`/registry/runs/<id>`:
 * its record, its asks, the words said to it, its children's claims and its markers are written with its row, in the `runs` table and the
 * tables beside it) or the row `nemia delete runs` keeps of it (`/registry/run_forgetting/<id>`): the run is the first segment after
 * the prefix. Its tries' and checks' rows are written in the transaction of a write of its row, and publish no key of their own. A write
 * of its observed status, a column of its row
 * the run controller alone writes, is published under `/registry/runstatus/<id>` and names none, since the controller's own write must
 * not wake it; nor does any other key (a card, a card's claim, a proposal, a factory), which the step across runs wakes on instead.
 * That a run named holds no slash, an id and never a path, rests on `firstSegment`'s law of the same words, which the solver cannot
 * yet prove: both are held on generated inputs by `src/runs/run-keys.test.ts`, and return to these specs when the verifier can prove them.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The prefixes of the keys that name a run, its id the first segment after each. */
const RUN_NAMING_PREFIXES = ['/registry/runs/', '/registry/run_forgetting/'] as const;

/** Where a write of each run's observed status, the run controller's alone, is published: no key under it names a run to wake. */
const OWN_STATUS_PREFIX = '/registry/runstatus/';

/** The text of `key` after `prefix` up to its next slash, or null where `key` is not under `prefix`. */
const segmentAfter = (key: string, prefix: string) => {
  if (!key.startsWith(prefix)) return null;
  const rest = key.slice(prefix.length);
  const slash = rest.indexOf('/');
  return slash < 0 ? rest : rest.slice(0, slash);
};

/** The run a key under one of the prefixes names: its first segment there, where it is not empty. */
const namedUnder = (key: string) => {
  for (const prefix of RUN_NAMING_PREFIXES) {
    const id = segmentAfter(key, prefix);
    if (id !== null) return id.length > 0 ? id : null;
  }
  return null;
};

/**
 * The first segment of a path, `runOfKey`'s one string step. The law that it holds no slash is not here: the solver runs out of work on
 * it (`--work` 15,000,000 and 80,000,000, ten minutes) with no counterexample found, so it is held on generated inputs, with a planted
 * implementation it must refuse, by `src/runs/run-keys.test.ts`, and returns to this spec when the verifier can prove it. The three laws
 * below prove.
 */
const firstSegmentSpec = spec<(rest: string) => string>({
  ensures: {
    isItsStart: {
      description: 'The first segment of a path is what the path starts with',
      condition: ({ input: [rest], output }) => rest.startsWith(output),
    },
    aPathWithNoSlashIsItsOwn: {
      description: 'A path with no slash is its own first segment',
      condition: ({ input: [rest], output }) => (rest.includes('/') ? true : output === rest),
    },
    isTheTextToTheSlash: {
      description: 'The first segment of a path is its text up to the first slash, or all of it where it has none',
      condition: ({ input: [rest], output }) => (rest.indexOf('/') < 0 ? output === rest : output === rest.slice(0, rest.indexOf('/'))),
    },
  },
});

/** `firstSegment`'s type, which `src/runs/run-keys.ts` takes. */
export type FirstSegment = Implementation<typeof firstSegmentSpec>;

const runOfKeySpec = spec<(key: string) => string | null>({
  ensures: {
    aRunsKeyNamesIt: {
      description: "A key under a run's row or its forgetting names the run its first segment there says",
      condition: ({ input: [key], output }) => (RUN_NAMING_PREFIXES.some((p) => key.startsWith(p)) ? output === namedUnder(key) : true),
    },
    ownStatusNamesNone: {
      description: "A run's observed status, which the run controller alone writes, wakes no run",
      condition: ({ input: [key], output }) => (key.startsWith(OWN_STATUS_PREFIX) ? output === null : true),
    },
    aNameIsNeverEmpty: {
      description: 'A run named is never empty',
      condition: ({ output }) => (output === null ? true : output.length > 0),
    },
    otherKeysNameNone: {
      description:
        "A key under none of the prefixes that name a run (a card, a card's claim, a proposal, a factory, and the asks, markers and stats records of before the run's tables) names no run",
      condition: ({ input: [key], output }) => (RUN_NAMING_PREFIXES.some((p) => key.startsWith(p)) ? true : output === null),
    },
  },
});

/** `runOfKey`'s type, which `src/runs/run-keys.ts` takes. */
export type RunOfKey = Implementation<typeof runOfKeySpec>;
