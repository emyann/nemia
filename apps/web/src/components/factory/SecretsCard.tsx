/**
 * A factory's Secrets, a card of its settings: each Secret with its keys, each key with when it was set and by whom, or `Awaited`, what
 * names it, and the presses that set, replace or remove it. No value is read, so none is drawn. A removal asks first, naming what will
 * wait. Narrow, a key's parts stack; from the card's own `@xl` they stand on one line.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { Secret, SecretKeyStatus } from 'objects';
import { Body, Button, Card, CardContent, Title } from 'ui/ds';
import { instantWords } from 'ui/facts/instant';
import { container } from 'ui/facts/meaning';
import { CutTag, Moving, MovingGroup, Refusal, useEmptied } from 'ui/parts';
import { CutPress, PendingLine, ReadTrouble } from '@/components/look';
import { secretsQuery } from '@/lib/api/secrets';
import { CHIP } from '@/lib/classes';
import { FormBox } from './FormBox';
import { NEW_KEY, SetSecret, useSecretChange, type SecretKeyAsked } from './SetSecret';

/** What a person asks to remove: a Secret, or one key of it, and what names what goes. */
type Removal = { readonly name: string; readonly key?: string; readonly users: readonly string[] };

/** What names a key, as a person reads it. */
const usersOf = ({ usedBy }: SecretKeyStatus) => usedBy.map(({ name, as }) => `${name} as ${as}`);

/** Who set a key of `factory`, as a person reads it: a program of it by its name alone, another factory's by both names. */
const setterOf = (factory: string, setBy: string) =>
  setBy.replace(/^system:program:([^:]+):(.+)$/, (_, of: string, name: string) => (of === factory ? name : `${of}/${name}`));

/** The tag of a key that something names and that has no value. */
export function AwaitedTag() {
  return (
    <CutTag>
      <Body size="small" component="span" data-secret-awaited className={`${CHIP} ${container.yours}`}>
        Awaited
      </Body>
    </CutTag>
  );
}

/** One key: its name and its state, what names it, and its presses. */
function KeyRow({
  factory,
  status,
  onSet,
  onRemove,
}: {
  factory: string;
  status: SecretKeyStatus;
  onSet: () => void;
  onRemove: () => void;
}) {
  const [now] = useState(() => new Date());
  const users = usersOf(status);
  const set = status.setAt !== null;
  return (
    <div className="grid min-w-0 grid-cols-1 items-center gap-x-4 gap-y-2 py-2 @xl:grid-cols-[minmax(0,2fr)_minmax(0,2fr)_auto]">
      <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
        <Body size="medium" component="span" className="min-w-0 font-mono break-all">
          {status.key}
        </Body>
        {status.setAt === null ? (
          <AwaitedTag />
        ) : (
          <Body size="small" component="span" colorRole="on-surface-variant" className="min-w-0 wrap-anywhere">
            <time dateTime={status.setAt}>{instantWords(new Date(status.setAt), now)}</time>
            {status.setBy !== null && ` by ${setterOf(factory, status.setBy)}`}
          </Body>
        )}
      </span>
      <Body size="small" component="span" colorRole="on-surface-variant" className="min-w-0 wrap-anywhere">
        {users.length === 0 ? 'Unused' : users.join(', ')}
      </Body>
      <span className="flex flex-wrap items-center gap-2 @xl:justify-end">
        <Button variant="outlined" size="xsmall" aria-label={`${set ? 'Replace' : 'Set'} ${status.key}`} onPress={onSet}>
          {set ? 'Replace' : 'Set'}
        </Button>
        {set && (
          <Button variant="outlined" size="xsmall" aria-label={`Remove ${status.key}`} onPress={onRemove}>
            Remove
          </Button>
        )}
      </span>
    </div>
  );
}

/** One Secret: its name, the press that removes it whole where it holds a value, and its keys. */
function SecretRows({
  factory,
  secret,
  onSet,
  onRemove,
}: {
  factory: string;
  secret: Secret;
  onSet: (asked: SecretKeyAsked) => void;
  onRemove: (asked: Removal) => void;
}) {
  const { name } = secret.metadata;
  const { keys } = secret.status;
  return (
    <section aria-label={`Secret ${name}`} data-secret={name} className="flex min-w-0 flex-col border-t border-outline-variant pt-3">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Title size="small" component="h3" className="m-0 min-w-0 break-all">
          {name}
        </Title>
        {keys.some(({ setAt }) => setAt !== null) && (
          <Button
            variant="outlined"
            size="xsmall"
            aria-label={`Remove ${name}`}
            onPress={() => onRemove({ name, users: [...new Set(keys.flatMap(usersOf))] })}
          >
            Remove
          </Button>
        )}
      </div>
      <MovingGroup>
        {keys.map((status) => (
          <Moving key={status.key} moved="row" data-secret-key={`${name}/${status.key}`}>
            <KeyRow
              factory={factory}
              status={status}
              onSet={() => onSet({ name, key: status.key, replaces: status.setAt !== null })}
              onRemove={() => onRemove({ name, key: status.key, users: usersOf(status) })}
            />
          </Moving>
        ))}
      </MovingGroup>
    </section>
  );
}

/**
 * The question a removal asks: what goes, and what will wait for it.
 * @param props.factory The factory's name.
 * @param props.asked What is removed, kept while the dialog closes.
 * @param props.isOpen Whether it is open.
 * @param props.onClose Called to close it, after the removal too.
 */
function RemoveSecret({ factory, asked, isOpen, onClose }: { factory: string; asked: Removal; isOpen: boolean; onClose: () => void }) {
  const { change, close } = useSecretChange(factory, onClose);
  const { name, key, users } = asked;
  return (
    <FormBox title={`Remove ${key === undefined ? name : `${name}/${key}`}?`} isOpen={isOpen} onClose={close}>
      <Body size="medium" data-secret-users className="min-w-0 wrap-anywhere">
        {users.length === 0 ? 'Nothing uses it.' : `Used by ${users.join(', ')}. What starts next waits for it.`}
      </Body>
      {change.error && <Refusal error={change.error} not="Not removed" />}
      <div className="flex flex-wrap items-center justify-end gap-3">
        <Button variant="outlined" isDisabled={change.isPending} onPress={close}>
          Cancel
        </Button>
        <CutPress
          pending={change.isPending}
          onPress={() => change.mutate(key === undefined ? { kind: 'remove', name } : { kind: 'unset', name, key })}
        >
          Remove
        </CutPress>
      </div>
    </FormBox>
  );
}

/**
 * The card of a factory's Secrets, marked `data-factory-secrets` with its name.
 * @param props.factory The factory's name.
 */
export function SecretsCard({ factory }: { factory: string }) {
  const { data, error } = useQuery(secretsQuery(factory));
  const [setting, setSetting] = useState({ asked: NEW_KEY, isOpen: false });
  const [removing, setRemoving] = useState<{ asked: Removal; isOpen: boolean }>({ asked: { name: '', users: [] }, isOpen: false });
  const { drawn, onExited } = useEmptied(data?.length ?? 0);
  const set = (asked: SecretKeyAsked) => setSetting({ asked, isOpen: true });
  return (
    <Card variant="outlined" data-factory-secrets={factory} classNames={{ content: 'gap-3' }}>
      <CardContent
        headline={
          <Title size="medium" component="h2">
            Secrets {data !== undefined && <span className="text-on-surface-variant">{data.length}</span>}
          </Title>
        }
        classNames={{ header: 'mb-0' }}
      />
      {data === undefined ? (
        error === null ? (
          <PendingLine>Reading secrets…</PendingLine>
        ) : (
          <ReadTrouble what="the secrets" error={error} className="text-on-surface-variant" />
        )
      ) : (
        <div className="@container flex min-w-0 flex-col">
          {drawn && (
            <Body component="p" size="medium" data-no-secrets colorRole="on-surface-variant">
              No secrets
            </Body>
          )}
          <MovingGroup onExited={onExited}>
            {data.map((secret) => (
              <Moving key={secret.metadata.name} moved="row" className="pb-2">
                <SecretRows factory={factory} secret={secret} onSet={set} onRemove={(asked) => setRemoving({ asked, isOpen: true })} />
              </Moving>
            ))}
          </MovingGroup>
        </div>
      )}
      <div>
        <Button variant="outlined" size="small" data-secret-new onPress={() => set(NEW_KEY)}>
          Set a secret
        </Button>
      </div>
      <SetSecret factory={factory} {...setting} onClose={() => setSetting((was) => ({ ...was, isOpen: false }))} />
      <RemoveSecret factory={factory} {...removing} onClose={() => setRemoving((was) => ({ ...was, isOpen: false }))} />
    </Card>
  );
}
