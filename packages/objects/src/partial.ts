/**
 * One object's metadata alone, as Kubernetes answers a request for `PartialObjectMetadata` (`meta.k8s.io/v1`): the object's `metadata`
 * without its `spec` or `status`, for a client that only checks that an object exists. A client asks for it with the `Accept` Kubernetes'
 * clients send (`METADATA_ACCEPT`), and an endpoint that answers one declares it beside the object as its success. See
 * https://kubernetes.io/docs/reference/using-api/api-concepts/, *Receiving resources as PartialObjectMetadata*.
 */
import { Schema } from 'effect';
import { API_VERSION, ObjectMeta } from './meta.ts';

/** The `Accept` value that asks for one object's metadata alone. */
export const METADATA_ACCEPT = 'application/json;as=PartialObjectMetadata;g=meta.k8s.io;v=v1';

/** One object's metadata, with no spec and no status. */
export const PartialObjectMetadata = Schema.Struct({
  kind: Schema.Literal('PartialObjectMetadata').annotate({ description: 'What the object is: a PartialObjectMetadata.' }),
  apiVersion: Schema.Literal('meta.k8s.io/v1').annotate({ description: 'The version it is served under, meta.k8s.io/v1.' }),
  metadata: ObjectMeta.annotate({ description: "The object's metadata, as the object itself carries it." }),
});
export type PartialObjectMetadata = typeof PartialObjectMetadata.Type;

/**
 * The part of an answer a read asked by its keys (`?keys=`) is given: the keys asked, and the answer cut to them, in its own shape
 * (`keysPicked`). A second success beside the whole object, told from it by its `kind`, as `PartialObjectMetadata` is.
 */
export const PartialAnswer = Schema.Struct({
  kind: Schema.Literal('PartialAnswer').annotate({
    description: 'What the answer is: a PartialAnswer, part of the object the read answers.',
  }),
  apiVersion: Schema.Literal(API_VERSION).annotate({ description: 'The version it is served under, nemia/v1.' }),
  keys: Schema.Array(Schema.String).annotate({ description: 'The keys asked, as the read was given them (?keys=).' }),
  answer: Schema.Record(Schema.String, Schema.Unknown).annotate({
    description: 'The answer cut to the keys asked, in its own shape, with the names that say which row is which.',
  }),
}).annotate({ identifier: 'PartialAnswer' });
export type PartialAnswer = typeof PartialAnswer.Type;

/** Whether `answer` is part of an answer alone. */
const isPartialAnswer = (answer: unknown): answer is PartialAnswer =>
  typeof answer === 'object' && answer !== null && 'kind' in answer && answer.kind === 'PartialAnswer';

/**
 * `answer` as the whole object it is, for a reader that asked no keys: thrown where it is a part alone, which only `?keys=` asks for.
 * @param answer What a read that can answer a part answered.
 */
export const wholeOf = <A>(answer: A) => {
  if (isPartialAnswer(answer))
    throw new Error('the api answered part of an object to a read that asked no keys: restart it, `nemia service restart`');
  return answer as Exclude<A, PartialAnswer>;
};
