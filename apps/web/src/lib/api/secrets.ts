/**
 * A factory's Secrets as the board reads and writes them: the query, which holds no value since none is ever served, and the writes a
 * dialog sends, one for each thing a person asks (`SecretChange`).
 */
import { queryOptions } from '@tanstack/react-query';
import { Effect } from 'effect';
import { Secret, SecretList, SecretRemoved } from 'objects';
import { call, listed, read, write } from './objects';
import { everyPage } from './read';

/** What a write of a Secret may have done, and what to look at before sending it again. */
const SECRET_WRITTEN = 'The Secret may be changed: read the Secrets again before changing it again.';

/** A factory's Secrets: which keys are set, when, and what names each. A value is written and never read. */
const secrets = {
  /** Every Secret of the factory `namespace` that has a key set or that something names. */
  list: (namespace: string) =>
    everyPage((asked) =>
      call((c) => c.secrets.list({ params: { namespace }, query: asked }).pipe(Effect.flatMap(listed)), read(SecretList)),
    ),
  /** The key `key` of the Secret `name` set to `value`, or replaced: answers the Secret as it then reads. */
  setKey: (namespace: string, name: string, key: string, value: string) =>
    call((c) => c.secrets.setKey({ params: { namespace, name, key }, query: {}, payload: { value } }), write(Secret, SECRET_WRITTEN)),
  /** The key `key` of the Secret `name` removed with its value: answers the Secret as it then reads. */
  unsetKey: (namespace: string, name: string, key: string) =>
    call((c) => c.secrets.unsetKey({ params: { namespace, name, key } }), write(Secret, SECRET_WRITTEN)),
  /** The Secret `name` removed with every value it holds: answers what still names it. */
  delete: (namespace: string, name: string) =>
    call((c) => c.secrets.delete({ params: { namespace, name } }), write(SecretRemoved, SECRET_WRITTEN)),
};

/** What a person asks of a factory's Secrets: a key set or replaced, a key removed, or a whole Secret removed. */
export type SecretChange =
  | { readonly kind: 'set'; readonly name: string; readonly key: string; readonly value: string }
  | { readonly kind: 'unset'; readonly name: string; readonly key: string }
  | { readonly kind: 'remove'; readonly name: string };

/**
 * A factory's Secrets, by name.
 * @param factory The factory's name.
 */
export const secretsQuery = (factory: string) =>
  queryOptions({ queryKey: ['secrets', factory], queryFn: async () => (await secrets.list(factory)).items });

/**
 * One change of a factory's Secrets, sent.
 * @param factory The factory's name.
 * @param change What is asked.
 */
export const changeSecret = (factory: string, change: SecretChange) => {
  if (change.kind === 'set') return secrets.setKey(factory, change.name, change.key, change.value);
  if (change.kind === 'unset') return secrets.unsetKey(factory, change.name, change.key);
  return secrets.delete(factory, change.name);
};

/**
 * The keys the MCP server `server` names that have no value.
 * @param held The factory's Secrets.
 * @param server The server's name.
 */
export const awaitedBy = (held: readonly Secret[], server: string) =>
  held.flatMap(({ metadata: { name }, status: { keys } }) =>
    keys
      .filter(({ setAt, usedBy }) => setAt === null && usedBy.some((user) => user.kind === 'McpServer' && user.name === server))
      .map(({ key }) => ({ name, key })),
  );
