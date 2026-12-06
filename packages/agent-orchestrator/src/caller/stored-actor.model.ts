/**
 * Reads an actor as the store keeps it: objects' `Actor`, or a record written before users, which the store still holds in its run
 * marks, records and feed (append-only history, never rewritten). The old person is the user `owner` (`{kind:'person', token?}`), and an
 * agent that presented a standing token is the user named after that agent (`{kind:'agent', agent, token}`); an agent's session
 * (no token) is read as it is. It encodes as `Actor`, so nothing old is written or served again.
 */
import { Schema, SchemaGetter } from 'effect';
import { Actor, OWNER_USER } from 'objects';

/** An actor of before users, as a record keeps it: the person, or an agent, with the token it presented where it did. */
const OldActor = Schema.Struct({
  kind: Schema.Literals(['person', 'agent', 'user'] as const),
  user: Schema.optionalKey(Schema.String),
  agent: Schema.optionalKey(Schema.String),
  token: Schema.optionalKey(Schema.String),
  run: Schema.optionalKey(Schema.String),
  step: Schema.optionalKey(Schema.String),
});

/**
 * The actor of a record, read as `Actor`: an old person is `owner`, and an old agent under a token is the user named after the agent.
 * @param old The actor as stored.
 */
const current = (old: typeof OldActor.Type) => {
  if (old.kind === 'person')
    return { kind: 'user', user: OWNER_USER, ...(old.token === undefined ? {} : { token: old.token }) } satisfies Actor;
  if (old.kind === 'agent' && old.token !== undefined)
    return { kind: 'user', user: old.agent ?? old.token, token: old.token } satisfies Actor;
  return old.kind === 'user' ? ({ ...old, kind: 'user' } satisfies Actor) : ({ ...old, kind: 'agent' } satisfies Actor);
};

/** An actor as a record holds it, read as `Actor` and written as `Actor`. */
export const StoredActor = OldActor.pipe(
  Schema.decodeTo(Actor, {
    decode: SchemaGetter.transform(current),
    encode: SchemaGetter.transform((actor: Actor) => actor),
  }),
);
