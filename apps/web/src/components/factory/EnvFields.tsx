/**
 * The fields of an environment, for what a person gives a process on the board: its plain variables, a line each, and those given from a
 * Secret, a row each by name. No value of a Secret is asked here nor read. A row added opens under the last and one removed closes its gap.
 */
import { useState, type ReactNode } from 'react';
import { Body, Button } from 'ui/ds';
import { Moving, MovingGroup } from 'ui/parts';
import { FormField } from '@/components/look';
import { envOf, type EnvDraft, type SecretDraft } from '@/lib/serverDraft';

/** A word to be typed as it is. */
export const Typed = ({ children }: { children: ReactNode }) => (
  <Body size="small" component="span" className="font-mono">
    {children}
  </Body>
);

/**
 * A field's note, in the failure's ink while what is typed is none it takes.
 * @param props.known Whether what is typed reads.
 * @param props.children What the field takes.
 */
export const Note = ({ known, children }: { known: boolean; children: ReactNode }) => (
  <span className={known ? undefined : 'text-failure'}>{children}</span>
);

/** One variable given from a Secret: the variable, the Secret and the key, and the press that takes it off. */
function SecretRow({
  row,
  at,
  onRow,
  onRemove,
}: {
  row: SecretDraft;
  at: number;
  onRow: (row: SecretDraft) => void;
  onRemove: () => void;
}) {
  return (
    <div className="grid min-w-0 grid-cols-1 items-start gap-3 pb-3 @md:grid-cols-[repeat(3,minmax(0,1fr))_auto]">
      <FormField label="Variable" name={`secret-as-${at}`} value={row.as} onChange={(as) => onRow({ ...row, as })} placeholder="TOKEN" />
      <FormField
        label="Secret"
        name={`secret-name-${at}`}
        value={row.name}
        onChange={(name) => onRow({ ...row, name })}
        placeholder="github"
      />
      <FormField label="Key" name={`secret-key-${at}`} value={row.key} onChange={(key) => onRow({ ...row, key })} placeholder="token" />
      <span className="@md:self-center">
        <Button variant="outlined" size="xsmall" aria-label={`Remove ${row.as || 'variable'}`} onPress={onRemove}>
          Remove
        </Button>
      </span>
    </div>
  );
}

/** The rows, each kept under a key of its own while others come and go, so the one removed is the one that leaves. */
function SecretRows({ rows, onRows }: { rows: readonly SecretDraft[]; onRows: (rows: readonly SecretDraft[]) => void }) {
  const [ids, setIds] = useState<readonly number[]>([]);
  const next = Math.max(-1, ...ids) + 1;
  const kept = rows.map((_, i) => ids[i] ?? next + i);
  const change = (keys: readonly number[], changed: readonly SecretDraft[]) => {
    setIds(keys);
    onRows(changed);
  };
  return (
    <div role="group" aria-label="Secrets" data-env-secrets className="@container col-span-full flex min-w-0 flex-col">
      <MovingGroup>
        {rows.map((row, i) => (
          <Moving key={kept[i]} moved="row">
            <SecretRow
              row={row}
              at={i}
              onRow={(one) =>
                change(
                  kept,
                  rows.map((was, at) => (at === i ? one : was)),
                )
              }
              onRemove={() =>
                change(
                  kept.filter((_, at) => at !== i),
                  rows.filter((_, at) => at !== i),
                )
              }
            />
          </Moving>
        ))}
      </MovingGroup>
      <span>
        <Button
          variant="outlined"
          size="xsmall"
          aria-label="Add a secret"
          onPress={() => change([...kept, Math.max(-1, ...kept) + 1], [...rows, { as: '', name: '', key: '' }])}
        >
          Add
        </Button>
      </span>
    </div>
  );
}

/**
 * The plain variables and those given from a Secret, as one part of a form.
 * @param props.draft What is typed of both.
 * @param props.onDraft Called with what is typed, at each keystroke and press.
 * @param props.label What the field of plain variables is called; `Environment` where left out.
 */
export function EnvFields({
  draft,
  onDraft,
  label = 'Environment',
}: {
  draft: EnvDraft;
  onDraft: (draft: EnvDraft) => void;
  label?: string;
}) {
  return (
    <>
      <FormField
        label={label}
        name="env"
        area="medium"
        value={draft.env}
        onChange={(env) => onDraft({ ...draft, env })}
        hint={
          <Note known={envOf(draft) !== null}>
            One <Typed>NAME=value</Typed> a line. To give a secret, name one.
          </Note>
        }
      />
      <SecretRows rows={draft.secrets} onRows={(secrets) => onDraft({ ...draft, secrets })} />
    </>
  );
}
