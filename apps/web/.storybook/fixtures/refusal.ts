/**
 * What the api answers a refusal with, for the stories' stand-in answers: Kubernetes' Status, as `objects` serves it.
 */
import type { Status } from 'objects';

/** The reason the api gives each status the stories refuse with. */
const REASONS: Readonly<Record<number, Status['reason']>> = {
  400: 'BadRequest',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'NotFound',
  409: 'Conflict',
  422: 'Invalid',
  500: 'InternalError',
  503: 'InternalError',
};

/**
 * A Status refusing with `message` at `code`.
 * @param code The HTTP status of the answer.
 * @param message What the refusal says.
 * @param cause The code of the first cause, where the story needs one.
 */
export const refusal = (code: number, message: string, cause?: string) => ({
  kind: 'Status',
  apiVersion: 'nemia/v1',
  status: 'Failure',
  code,
  reason: REASONS[code] ?? 'InternalError',
  message,
  ...(cause === undefined ? {} : { details: { causes: [{ reason: cause }] } }),
});
