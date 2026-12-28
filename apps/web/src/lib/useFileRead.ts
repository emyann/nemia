import { Option, Schema } from 'effect';
import { useQuery } from '@tanstack/react-query';
import type { FileRead } from 'ui/facts/viewContext';
import { troubleLine } from './api/read';
import { stepFileQuery } from './api/steps';
import type { FramedFile } from 'ui/facts/filesShown';
import { extensionOf } from 'ui/facts/viewers';

/** A JSON text laid out, or the text as it came where it does not parse. */
const laidOut = (source: string) =>
  Option.match(Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown))(source), {
    onNone: () => source,
    onSome: (value) => JSON.stringify(value, null, 2),
  });

/**
 * The read of the file the frame shows, as the frame takes it: null for one that is no text, whose pictures the frame reads itself.
 * @param file The file shown, or undefined where none is.
 */
export function useFileRead(file: FramedFile | undefined) {
  const text = file?.kind === 'text' ? file : null;
  const read = useQuery({ ...stepFileQuery(text?.src ?? ''), ...(text === null ? { enabled: false } : {}) });
  if (text === null) return null;
  if (read.error) return { state: 'failed', trouble: troubleLine(text.name, read.error) } satisfies FileRead;
  if (read.data === undefined) return { state: 'out' } satisfies FileRead;
  return { state: 'in', source: extensionOf(text.id) === 'json' ? laidOut(read.data) : read.data } satisfies FileRead;
}
