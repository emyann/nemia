/**
 * One object's metadata alone, as Kubernetes answers a request for `PartialObjectMetadata` (`meta.k8s.io/v1`): the object's `metadata`
 * without its `spec` or `status`, for a client that only checks that an object exists. A client asks for it with the `Accept` Kubernetes'
 * clients send (`METADATA_ACCEPT`), and an endpoint that answers one declares it beside the object as its success. See
 * https://kubernetes.io/docs/reference/using-api/api-concepts/, *Receiving resources as PartialObjectMetadata*.
 */
import { Schema } from 'effect';
import { ObjectMeta } from './meta.ts';

/** The `Accept` value that asks for one object's metadata alone. */
export const METADATA_ACCEPT = 'application/json;as=PartialObjectMetadata;g=meta.k8s.io;v=v1';

/** One object's metadata, with no spec and no status. */
export const PartialObjectMetadata = Schema.Struct({
  kind: Schema.Literal('PartialObjectMetadata').annotate({ description: 'What the object is: a PartialObjectMetadata.' }),
  apiVersion: Schema.Literal('meta.k8s.io/v1').annotate({ description: 'The version it is served under, meta.k8s.io/v1.' }),
  metadata: ObjectMeta.annotate({ description: "The object's metadata, as the object itself carries it." }),
});
export type PartialObjectMetadata = typeof PartialObjectMetadata.Type;
