/**
 * Why a header a write gives a remote MCP server is not kept (agent-orchestrator, src/factory/servers/servers.ts, `headerRefusal`). A
 * header is plain text, kept and served as it was written, or a reference to a key of a Secret, whose value no record holds. The refusal
 * is a word, never the text. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * What a header is given: `Text`, plain text; `Reference`, a key of a Secret, already read as one; `Neither`, anything else, a reference
 * that does not read among them.
 */
export type HeaderGiven = { readonly kind: 'Text'; readonly text: string } | { readonly kind: 'Reference' } | { readonly kind: 'Neither' };

/**
 * A header as a write sends it: its name, whether that name is one that carries a credential whatever its case (`Authorization`), what
 * it is given, and the mask a release before this one served in a header's place.
 */
export type HeaderSeen = {
  readonly name: string;
  readonly credential: boolean;
  readonly given: HeaderGiven;
  readonly formerMask: string;
};

/**
 * Why a header is not kept, the first that holds: it has no name (`Unnamed`), it is given neither text nor a reference (`Neither`), it is
 * given the former mask, which stands for a value nothing holds any more (`FormerMask`), or it carries a credential in plain text
 * (`PlainCredential`).
 */
export type HeaderRefusal = 'Unnamed' | 'Neither' | 'FormerMask' | 'PlainCredential';

/** Whether the header is given the mask itself as its text. */
const masked = (seen: HeaderSeen) => seen.given.kind === 'Text' && seen.given.text === seen.formerMask;

const headerRefusalSpec = spec<(seen: HeaderSeen) => HeaderRefusal | null>({
  ensures: {
    aNamedReferenceIsKept: {
      description: 'A header with a name that names a Secret is kept, Authorization among them',
      condition: ({ input: [seen], output }) => seen.given.kind !== 'Reference' || (output === null) === (seen.name !== ''),
    },
    plainTextIsKeptUnlessItHidesOrLeaks: {
      description: 'Plain text is kept exactly where the header has a name, carries no credential and is not the former mask',
      condition: ({ input: [seen], output }) =>
        seen.given.kind !== 'Text' || (output === null) === (seen.name !== '' && !seen.credential && !masked(seen)),
    },
    noNameIsSaidFirst: {
      description: 'A header with no name is refused for it, whatever it is given, and no other is',
      condition: ({ input: [seen], output }) => (output === 'Unnamed') === (seen.name === ''),
    },
    whatIsNeitherIsRefused: {
      description: 'A named header given neither text nor a reference is refused as such, and no other is',
      condition: ({ input: [seen], output }) => (output === 'Neither') === (seen.name !== '' && seen.given.kind === 'Neither'),
    },
    theFormerMaskIsNeverAValue: {
      description: 'A named header given the former mask is refused as the mask, a credential among them, and no other is',
      condition: ({ input: [seen], output }) => (output === 'FormerMask') === (seen.name !== '' && masked(seen)),
    },
  },
});

/** `headerRefusal`'s type, which `src/factory/servers/servers.ts` takes: why the header is not kept, or null where it is. */
export type HeaderRefusalOf = Implementation<typeof headerRefusalSpec>;
