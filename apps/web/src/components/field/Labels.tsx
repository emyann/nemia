import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Body, Tag } from 'ui/ds';
import { CutField, PendingButton, TextLink } from '@/components/look';
import { CutTag } from 'ui/parts';
import { CLOSED_LABEL_KEYS, type Labels as LabelMap } from '@/lib/api/labels';

/** The labels of `map` in key order, each `key=value`. */
const entriesOf = (map: Readonly<LabelMap>) => Object.entries(map).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

/** One label, a cut tag reading `key=value`, linking to its label page. */
function LabelTag({ name, value }: { name: string; value: string }) {
  return (
    <CutTag>
      <TextLink to="/labels/$key/$value" params={{ key: name, value }} data-label={`${name}=${value}`}>
        <Tag variant="tonal" color="secondary">
          {name}={value}
        </Tag>
      </TextLink>
    </CutTag>
  );
}

/** A row's own labels as tags — `factory` and `workflow` left to the row's own columns — none drawn for none. */
export function LabelTags({ labels }: { labels: Readonly<LabelMap> }) {
  const entries = entriesOf(labels).filter(([key]) => !CLOSED_LABEL_KEYS.includes(key));
  if (entries.length === 0) return null;
  return (
    <span data-labels className="inline-flex flex-wrap items-center gap-1.5">
      {entries.map(([key, value]) => (
        <LabelTag key={key} name={key} value={value} />
      ))}
    </span>
  );
}

/** The edit a press sends: what was typed, by Add, whatever its words (`key-` is a removal typed), or the key whose Remove was pressed. */
type Sent = { by: 'add'; label: string } | { by: 'remove'; key: string };

/**
 * A card's or a run's labels, edited: each a tag, a person's own with a Remove beside it (`factory` and `workflow`, the store's, shown
 * and never removed), and a field that adds `key=value`. `edit` sends the edits (`key=value`, `key-`) and resolves once the api has
 * written them; a refusal is said under the field in the api's words. One edit is out at a time: the press that sent it waits, and the
 * others are off.
 */
export function Labels({ labels, edit }: { labels: Readonly<LabelMap>; edit: (edits: readonly string[]) => Promise<unknown> }) {
  const [text, setText] = useState('');
  const send = useMutation({
    mutationFn: (sent: Sent) => edit([sent.by === 'add' ? sent.label : `${sent.key}-`]),
    onSuccess: (_, sent) => {
      if (sent.by === 'add') setText('');
    },
  });
  const out = send.isPending ? send.variables : null;
  return (
    <section data-labels-edit aria-label="Labels" className="flex flex-col gap-2">
      <ul className="m-0 flex list-none flex-wrap items-center gap-2 p-0">
        {entriesOf(labels).map(([key, value]) => (
          <li key={key} className="inline-flex items-center gap-1">
            <LabelTag name={key} value={value} />
            {CLOSED_LABEL_KEYS.includes(key) ? null : (
              <PendingButton
                size="xsmall"
                variant="outlined"
                aria-label={`Remove ${key}`}
                pending={out?.by === 'remove' && out.key === key}
                isDisabled={out !== null}
                onPress={() => send.mutate({ by: 'remove', key })}
              >
                Remove
              </PendingButton>
            )}
          </li>
        ))}
      </ul>
      <form
        className="flex max-w-md flex-col gap-1.5"
        onSubmit={(event) => {
          event.preventDefault();
          const typed = text.trim();
          if (typed !== '') send.mutate({ by: 'add', label: typed });
        }}
      >
        <CutField
          end={
            <PendingButton type="submit" size="xsmall" variant="tonal" pending={out?.by === 'add'} isDisabled={out !== null}>
              Add
            </PendingButton>
          }
        >
          <Body size="medium" component="span" className="contents">
            <input
              aria-label="Add a label"
              name="label"
              value={text}
              placeholder="key=value"
              onChange={(event) => setText(event.target.value)}
              className="min-w-0 flex-1 bg-transparent py-1.5 pl-3.5 text-on-surface outline-none placeholder:text-on-surface-variant"
            />
          </Body>
        </CutField>
        {send.error === null ? null : (
          <Body size="small" role="alert" data-labels-refused className="m-0 text-failure">
            {send.error instanceof Error ? send.error.message : String(send.error)}
          </Body>
        )}
      </form>
    </section>
  );
}
