/**
 * A factory's folders, a card of its settings: each folder its runs reach with its role (worked on, or read only), its host, its two
 * switches (its memory files, its skills) and a menu that takes it back. Each switch is set as the CLI's volume set sets it, a PATCH
 * on the Volume; a write reads the factories again, and a refusal is shown in the api's words. Adding one is the page `/volume`.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Ellipsis } from 'lucide-react';
import { Fragment, useId } from 'react';
import { Glyph, TextLink } from '@/components/look';
import { Body, Card, CardContent, Divider, IconButton, Menu, Switch, Tag, Title, Tooltip, TooltipTrigger } from '@/components/ui/ds';
import { type Factory, type FactoryVolume, volumeNamed } from '@/lib/api/factories';
import { volumes } from '@/lib/api/objects';
import { ink } from '@/lib/meaning';

/** A volume's two switches, by their keys on the api. */
type SwitchKey = 'claudeMd' | 'skills';

/** What a person asks of the folders: one taken back by its name, or one switch of one set. */
type Change = { kind: 'remove'; name: string } | { kind: 'switch'; name: string; key: SwitchKey; on: boolean };

/** What each switch is called, and the sentence its hover says. */
const SWITCHES: ReadonlyArray<{ key: SwitchKey; label: string; means: string }> = [
  {
    key: 'claudeMd',
    label: 'Load its memory files',
    means: "The memory files it holds load into the sessions of this factory's runs. Off unless you turn it on.",
  },
  {
    key: 'skills',
    label: 'Offer its skills',
    means:
      "A repository's skills, its dependencies' included, are offered to the runs that work in it; a read-only folder's to every run. On unless you turn it off.",
  },
];

/** A folder's name as a person reads it: its origin's path without `.git` (`owner/repo`), else the last segment of its path. */
const nameOf = (v: FactoryVolume) =>
  v.origin !== null
    ? v.origin
        .replace(/\/+$/, '')
        .replace(/\.git$/, '')
        .replace(/^[a-z+]+:\/\/[^/]+\//, '')
        .replace(/^[^@/]+@[^:/]+:/, '') || v.origin
    : v.path.replace(/\/+$/, '').split('/').pop() || v.path;

/** Where a folder lives: its origin's host, else this machine. */
const hostOf = (v: FactoryVolume) => {
  if (v.origin === null) return 'this machine';
  const url = /^[a-z+]+:\/\/([^/:]+)/.exec(v.origin) ?? /^[^@]+@([^:]+):/.exec(v.origin);
  return url?.[1] ?? v.origin;
};

/** One folder: its glyph, name, role, host, its two switches (wrapping under the name where the page is narrow) and its menu. */
function FolderRow({
  volume: v,
  held,
  onRemove,
  onSwitch,
  asked,
}: {
  volume: FactoryVolume;
  held: boolean;
  asked: { key: SwitchKey; on: boolean } | undefined;
  onRemove: () => void;
  onSwitch: (key: SwitchKey, on: boolean) => void;
}) {
  const id = useId();
  return (
    <div data-factory-volume={v.path} className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
      <div className="flex min-w-48 flex-1 items-center gap-2">
        <Glyph name="folder" size={18} className="shrink-0 text-on-surface-variant" />
        <div className="flex min-w-0 flex-col" title={v.path}>
          <Body component="span" size="medium" id={`${id}-name`} className="truncate">
            {nameOf(v)}
          </Body>
          <Body component="span" size="small" data-volume-host className="truncate text-on-surface-variant">
            {hostOf(v)}
          </Body>
        </div>
        <Tag variant={v.readOnly ? 'tonal' : 'outlined'} data-volume-mark={v.readOnly ? 'ro' : 'rw'}>
          {v.readOnly ? 'Read only' : 'Worked on'}
        </Tag>
      </div>
      <div data-volume-switches className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {SWITCHES.map((sw) => (
          <TooltipTrigger key={sw.key}>
            <Switch
              data-volume-switch={sw.key}
              aria-labelledby={`${id}-${sw.key} ${id}-name`}
              isSelected={asked?.key === sw.key ? asked.on : v[sw.key]}
              isDisabled={held || v.name === null}
              onChange={(on) => onSwitch(sw.key, on)}
            >
              <span id={`${id}-${sw.key}`}>{sw.label}</span>
            </Switch>
            <Tooltip>{sw.means}</Tooltip>
          </TooltipTrigger>
        ))}
        <Menu
          placement="bottom end"
          triggerButton={
            <IconButton variant="standard" size="xsmall" icon={Ellipsis} aria-label={`Actions on ${nameOf(v)}`} data-volume-menu={v.path} />
          }
          items={[{ id: 'remove', label: 'Remove', onAction: onRemove, isDisabled: held }]}
        />
      </div>
    </div>
  );
}

/** The card of `factory`'s folders, marked `data-factory-volumes` with its name. */
export function FoldersCard({ factory }: { factory: Pick<Factory, 'name' | 'volumes'> }) {
  const queryClient = useQueryClient();
  const change = useMutation<unknown, Error, Change>({
    mutationFn: (asked) => {
      if (asked.kind === 'remove') return volumes.delete(factory.name, asked.name);
      const held = factory.volumes.find((v) => v.name === asked.name);
      return volumes.put(factory.name, asked.name, {
        path: held?.path ?? asked.name,
        readOnly: held?.readOnly ?? true,
        [asked.key]: asked.on,
      });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['factories'] }),
  });
  const pending = change.isPending ? change.variables : undefined;
  return (
    <Card variant="outlined" data-factory-volumes={factory.name} classNames={{ content: 'gap-4' }}>
      <CardContent
        headline={
          <Title size="medium" component="h2">
            Folders <span className="text-on-surface-variant">{factory.volumes.length}</span>
          </Title>
        }
        supportingText="What this factory's runs reach: the repositories it works on and the folders every local step reads."
        classNames={{ header: 'mb-0' }}
      />
      {factory.volumes.length === 0 ? (
        <Body component="p" size="medium" data-no-volumes className="text-on-surface-variant">
          No folder yet: this factory starts no run until it has one.
        </Body>
      ) : (
        factory.volumes.map((v, i) => (
          <Fragment key={v.path}>
            {i > 0 && <Divider />}
            <FolderRow
              volume={v}
              held={change.isPending}
              asked={pending?.kind === 'switch' && pending.name === v.name ? pending : undefined}
              onRemove={() => change.mutate({ kind: 'remove', name: v.name ?? volumeNamed(v.path) })}
              onSwitch={(key, on) => {
                if (v.name !== null) change.mutate({ kind: 'switch', name: v.name, key, on });
              }}
            />
          </Fragment>
        ))
      )}
      <Body component="p" size="medium" data-volume-again>
        <TextLink to="/factories/$factory/volume" params={{ factory: factory.name }}>
          Add a folder
        </TextLink>
      </Body>
      {change.isError && (
        <Body component="p" size="medium" role="alert" data-volume-refused className={`[overflow-wrap:anywhere] ${ink.failure}`}>
          {change.variables.kind === 'remove' ? 'Not removed' : 'Not changed'}: {change.error.message}
        </Body>
      )}
    </Card>
  );
}
