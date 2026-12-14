/**
 * The parts a fuller read answers (`?include=`), judged by objects' `includedOf`: a name that is no part of the read refuses the whole
 * call as a `BadRequest`, naming it, as JSON:API asks of an `include` a server does not know.
 */
import { BadRequest, fieldsNamed, includedOf } from 'objects';

/**
 * The parts `include` names, or the read's `defaults` where it names none; a name that is no part of `parts` is thrown as `BadRequest`.
 * @param include The query's `include`, as it was sent, or undefined where it was not given.
 * @param parts Every part the read has.
 * @param defaults The parts a call answers where it names none.
 */
export const partsOf = <P extends string>(include: string | undefined, parts: readonly P[], defaults: readonly P[]) => {
  const judged = includedOf(include === undefined ? null : fieldsNamed(include), parts, defaults);
  if (judged.kind === 'refused')
    throw new BadRequest({
      message: `${judged.unknown} is no part of this read: include takes ${parts.join(', ')}.`,
      details: { causes: [{ reason: 'FieldValueNotSupported', field: 'query.include' }] },
    });
  return judged.parts as readonly P[];
};
