/**
 * An attached file's text for the file reader: the bytes of a File a card carries, read through the objects' client and judged text
 * (`textOfBytes`, `ui/facts/fileForms`).
 */
import { queryOptions } from '@tanstack/react-query';
import { namespaceOf } from './api/namespace.ts';
import { ReadRefusal } from './api/read.ts';
import { files } from './api/objects.ts';
import type { InboxEntry } from './api/inbox.ts';
import { textOfBytes } from 'ui/facts/fileForms';

/**
 * An attached file's text, for the reader: its bytes (`files.bytes`) read as text (`textOfBytes`), null where they are not text. A File's
 * bytes never change under its id, so they are read once.
 * @param card The card: its factory, which is its namespace.
 * @param file The File's id.
 */
export const cardFileTextQuery = (card: Pick<InboxEntry, 'factory'>, file: string) =>
  queryOptions({
    queryKey: ['card-file', namespaceOf(card.factory), file],
    queryFn: async ({ signal }) => textOfBytes(await files.bytes(namespaceOf(card.factory), file, signal)),
    staleTime: Infinity,
    retry: (count, error) => !(error instanceof ReadRefusal && error.status === 404) && count < 3,
  });
