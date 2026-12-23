import { PendingButton } from '@/components/look';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Body, Tag } from '@/components/ui/ds';
import {
  agentSourcesQuery,
  importablesOf,
  importAgent,
  type Importable,
  type LibraryItem,
  libraryQuery,
} from '../../lib/api/storeLibrary.ts';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { Reading, ReadingLines } from '@/components/look';

/**
 * The agents a harness keeps for its user on the api's machine, each with an Import that copies it into the user library through the
 * api's copy: one the library has an agent of its name already is said so and offers none, one that does not read says why; a line
 * saying none where no harness keeps any there.
 */
export function HarnessImport({ items }: { items: readonly LibraryItem[] }) {
  const queryClient = useQueryClient();
  const sources = useQuery(agentSourcesQuery());
  const copy = useMutation({
    mutationFn: importAgent,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: libraryQuery().queryKey }),
  });
  const offered = sources.data ? importablesOf(sources.data, items) : [];
  return (
    <section aria-label="Import agents" data-harness-import className="flex flex-col gap-2">
      <h2 className="text-title-medium" title="From your harness, with their skills.">
        Import agents
      </h2>
      {sources.error && (
        <div data-harness-import-unread>
          <ReadTrouble what="the agents your harness keeps" error={sources.error} />
        </div>
      )}
      {sources.isPending && (
        <Reading label="Reading agents…">
          <Body size="medium" component="div">
            <ReadingLines widths={['w-2/3', 'w-1/2']} className="gap-3" />
          </Body>
        </Reading>
      )}
      {sources.data && offered.length === 0 && <p className="text-body-medium text-on-surface-variant">No agents to import.</p>}
      {offered.length > 0 && (
        <ul className="flex flex-col gap-2">
          {offered.map((one) => (
            <ImportRow
              key={one.file}
              one={one}
              pending={copy.isPending && copy.variables === one.file}
              held={copy.isPending}
              onImport={() => copy.mutate(one.file)}
            />
          ))}
        </ul>
      )}
      {copy.error && (
        <Alert variant="destructive" data-harness-import-refused>
          <AlertTitle>Not imported</AlertTitle>
          <AlertDescription>{copy.error.message}</AlertDescription>
        </Alert>
      )}
    </section>
  );
}

/**
 * One agent a harness keeps: its name, what it is for or why it does not read, and its Import, or that the library holds its name.
 * Import waits while its own copy is `pending`, and is off while another is out (`held`).
 */
function ImportRow({ one, pending, held, onImport }: { one: Importable; pending: boolean; held: boolean; onImport: () => void }) {
  return (
    <li data-harness-agent={one.name} className="flex flex-wrap items-center gap-2 text-body-medium">
      <span className="font-mono">{one.name}</span>
      {one.error === null ? (
        one.description !== null && <span className="text-body-small text-on-surface-variant">{one.description}</span>
      ) : (
        <span className="text-body-small text-failure">{one.error}</span>
      )}
      {one.held ? (
        <Tag variant="outlined" className="ml-auto" data-harness-held>
          in the library
        </Tag>
      ) : (
        <PendingButton
          pending={pending}
          size="xsmall"
          variant="outlined"
          className="ml-auto"
          data-harness-import-press={one.name}
          isDisabled={held || one.error !== null}
          onPress={onImport}
        >
          Import
        </PendingButton>
      )}
    </li>
  );
}
