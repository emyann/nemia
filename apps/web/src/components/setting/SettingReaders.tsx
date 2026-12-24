import { useQuery } from '@tanstack/react-query';
import type { FactorySettings, SettingReader } from 'objects';
import { TextLink } from '@/components/look';
import { Body } from '@/components/ui/ds';
import { factoriesQuery } from '@/lib/api/factories';
import { workflowsInQuery } from '@/lib/api/workflows';
import { workflowLink } from '@/lib/factoryAddress';
import { listPlace } from '@/lib/factories';
import { AgentLink } from '../agent/AgentParts';

/** Where each workflow of the factory is read from, by its name: none while its list is read, or where the factory lists none. */
function useOrigins(factory: string) {
  const { data: factories } = useQuery(factoriesQuery);
  const where = listPlace({ factory }, factories ?? []);
  const place = where.kind === 'in' ? where.place : null;
  const { data: listed } = useQuery({ ...workflowsInQuery(place), ...(place === null && { enabled: false }) });
  return new Map(place === null ? [] : listed?.map((workflow) => [workflow.name, workflow.from] as const));
}

/** One reader, a link to its page where it has one on the board. */
function Reader({ factory, reader, from }: { factory: string; reader: SettingReader; from?: string }) {
  if (reader.kind === 'agent') return <AgentLink from="factory" name={reader.name} place={{ factory }} />;
  const word = reader.workflow === null ? reader.name : `${reader.workflow}/${reader.name}`;
  const link =
    from === undefined
      ? undefined
      : reader.kind === 'step' && reader.workflow !== null
        ? workflowLink({ factory }, from, reader.workflow, reader.name)
        : workflowLink({ factory }, from, reader.name);
  return (
    <span className="wrap-anywhere">
      {reader.kind !== 'step' && `${reader.kind} `}
      <span className="font-mono">{link === undefined ? word : <TextLink {...link}>{word}</TextLink>}</span>
    </span>
  );
}

/**
 * The first file of the factory that was not read, with how many more, and the api's words for it; nothing where every file was read.
 * @param props.read The settings of the factory.
 * @param props.before What is said before the file.
 * @param props.after What is said of it, before the api's words.
 */
export function UnreadFile({ read, before = '', after = '' }: { read: FactorySettings; before?: string; after?: string }) {
  const [unread] = read.unread;
  if (unread === undefined) return null;
  return (
    <Body size="small" component="p" className="wrap-anywhere text-on-surface-variant" data-setting-unread={read.unread.length}>
      {before}
      <span className="font-mono">{unread.file}</span>
      {read.unread.length > 1 && ` and ${read.unread.length - 1} more`}
      {after}: {unread.message}
    </Body>
  );
}

/**
 * Who reads a setting, each a link, said before it is changed; that nothing does, only where no reader was found and every file was
 * read; and the first file that was not, with how many more, which may read it too.
 * @param props.read The settings of the factory.
 * @param props.readers The setting's readers.
 */
export function SettingReaders({ read, readers }: { read: FactorySettings; readers: readonly SettingReader[] }) {
  const origins = useOrigins(read.factory);
  return (
    <div className="flex min-w-0 flex-col gap-1" data-setting-readers={readers.length}>
      {readers.length > 0 && (
        <Body size="small" component="div" className="flex min-w-0 flex-wrap gap-x-3 gap-y-1">
          <span className="text-on-surface-variant">Read by {readers.length > 1 && readers.length}</span>
          {readers.map((reader) => (
            <Reader
              key={`${reader.kind}:${reader.workflow ?? ''}/${reader.name}`}
              factory={read.factory}
              reader={reader}
              from={reader.kind === 'step' || reader.kind === 'workflow' ? origins.get(reader.workflow ?? reader.name) : undefined}
            />
          ))}
        </Body>
      )}
      {readers.length === 0 && read.unread.length === 0 && (
        <Body size="small" component="p" data-setting-unused>
          Nothing reads it.
        </Body>
      )}
      <UnreadFile read={read} after=" may read it" />
    </div>
  );
}
