/**
 * What the api answers a refusal with, for the stories' stand-in answers: the class of `objects` that answers at that status, so the
 * typecheck holds a code and a cause to the words `objects` closes.
 */
import {
  BadRequest,
  type CauseCode,
  type StatusDetails,
  Conflict,
  Forbidden,
  InternalError,
  Invalid,
  NotFound,
  RequestEntityTooLarge,
  Unauthorized,
  UnsupportedMediaType,
} from 'objects';

/** The class that answers at each status a story refuses with. */
const CLASSES = {
  400: BadRequest,
  401: Unauthorized,
  403: Forbidden,
  404: NotFound,
  409: Conflict,
  413: RequestEntityTooLarge,
  415: UnsupportedMediaType,
  422: Invalid,
  500: InternalError,
} as const;

/**
 * A Status refusing with `message` at `code`.
 * @param code The HTTP status of the answer, one a story refuses with.
 * @param message What the refusal says.
 * @param cause The code of the first cause, or the whole details, where the story needs them.
 */
export const refusal = (code: keyof typeof CLASSES, message: string, cause?: CauseCode | StatusDetails) =>
  new CLASSES[code]({
    message,
    ...(cause === undefined ? {} : { details: typeof cause === 'string' ? { causes: [{ reason: cause }] } : cause }),
  });
