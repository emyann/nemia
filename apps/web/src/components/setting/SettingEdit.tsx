import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { FactorySetting, FactorySettings } from 'objects';
import { PendingButton, TextLink } from '@/components/look';
import { Body, Button, Disclosure, DisclosurePanel, DisclosureTrigger } from 'ui/ds';
import { focusRing } from 'ui/ds/utils';
import type { EditedValue } from '@/lib/settingEdit';
import { cn } from '@/lib/utils';
import { SettingReaders } from './SettingReaders';
import { useSettingEdit, type Kept, type SettingOutcome } from './useSettingEdit';
import { isLong, ValueField } from './ValueField';

/** A closed row's chevron, down whatever the fold around the row: the kit turns it for any open `Disclosure` above it. */
const CLOSED = { indicator: 'group-data-expanded/disclosure:rotate-0' };

/** A value in words. */
const wordOf = (value: EditedValue | null) => (value === null || value === '' ? 'empty' : String(value));

/** The setting's closed line: its name, its value and what it was, each value cut to one line. Narrow, they stack. */
function SettingLine({ setting }: { setting: FactorySetting }) {
  const { value, default: fallback } = setting;
  const shown = value ?? fallback;
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-x-4 gap-y-0.5 @lg/page:flex-row @lg/page:items-baseline">
      <Body size="medium" component="span" className="font-mono wrap-anywhere @lg/page:w-56 @lg/page:shrink-0">
        {setting.name}
      </Body>
      <Body size="medium" component="span" className="min-w-0 flex-1 truncate font-mono" data-setting-value>
        {shown === null || shown === '' ? '—' : String(shown)}
      </Body>
      <Body
        size="small"
        component="span"
        className="max-w-full shrink-0 truncate text-on-surface-variant @lg/page:max-w-1/3"
        data-setting-was
      >
        {isChanged(setting) ? `was ${wordOf(fallback)}` : 'at default'}
      </Body>
    </span>
  );
}

/** Whether the factory holds a value of its own that is not the default. */
const isChanged = ({ value, default: fallback }: FactorySetting) => value !== null && value !== fallback;

/** The value in use and the one drafted, side by side, or one under the other where either is long. */
function OldAndNew({ from, to, atDefault }: { from: EditedValue | null; to: EditedValue | null; atDefault: boolean }) {
  const long = isLong(from) || isLong(to);
  const text = 'min-w-0 whitespace-pre-wrap font-mono wrap-anywhere';
  return (
    <Body
      size="medium"
      component="div"
      data-setting-change
      className={cn('flex min-w-0 gap-x-2 gap-y-1', long ? 'flex-col' : 'flex-wrap items-baseline')}
    >
      <span className={cn(text, 'text-on-surface-variant')}>{wordOf(from)}</span>
      <span aria-label="becomes" role="img">
        {long ? '↓' : '→'}
      </span>
      <span className={text}>{wordOf(to)}</span>
      {atDefault && <span className="text-on-surface-variant">default</span>}
    </Body>
  );
}

/** What each outcome says before its proposal's link. */
const said = (outcome: Exclude<SettingOutcome, { kind: 'refused' }>, name: string) => {
  if ('proposal' in outcome) {
    if (outcome.kind === 'saved') return 'Saved.';
    if (outcome.kind === 'unapproved') return `Filed, not approved: ${outcome.message}`;
    return outcome.kind === 'widens' ? 'Not applied yet: it widens access. Approve it:' : 'Proposed.';
  }
  if (outcome.kind === 'done') return 'Already set.';
  const now = outcome.read.settings.find((setting) => setting.name === name);
  return `Changed meanwhile, now ${wordOf(now?.value ?? now?.default ?? null)}. Save again to replace it.`;
};

/**
 * What a press came to, in one line, with the proposal it filed. It takes the focus as it comes, since the press that made it is off or
 * gone by then, unless it `stays` where it was.
 * @param props.factory The factory's name.
 * @param props.proposal The proposal the press filed; none for a press that filed none.
 * @param props.stays Whether the focus is left where it is.
 * @param props.children What is said, before the proposal's link.
 */
export function PressLine({
  factory,
  proposal,
  stays = false,
  children,
  ...marks
}: {
  factory: string;
  proposal?: string;
  stays?: boolean;
  children: ReactNode;
  [mark: `data-${string}`]: string;
}) {
  const line = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!stays) line.current?.focus();
  }, [proposal, stays]);
  return (
    <Body size="small" component="div">
      <div {...marks} role="status" tabIndex={-1} ref={line} className={cn('wrap-anywhere', focusRing())}>
        {children}{' '}
        {proposal !== undefined && (
          <TextLink to="/factories/$factory/proposals/$name" params={{ factory, name: proposal }} className="underline">
            {proposal}
          </TextLink>
        )}
      </div>
    </Body>
  );
}

/** The opened setting: what it is for, who reads it, its field, the old and the new value, what the last press came to and the presses. */
function SettingBody({ read, setting, edit }: { read: FactorySettings; setting: FactorySetting; edit: ReturnType<typeof useSettingEdit> }) {
  const body = useRef<HTMLDivElement>(null);
  const { draft, ask, outcome } = edit;
  const current = setting.value ?? setting.default;
  const asks = ask.kind === 'set' || ask.kind === 'cleared';
  const putBack = (act: () => void) => () => {
    act();
    body.current?.focus();
  };
  return (
    <div ref={body} tabIndex={-1} data-setting-body className={cn('flex min-w-0 flex-col gap-3 px-4 pb-4 pt-1', focusRing())}>
      <Body size="medium" component="p" className="max-w-prose">
        {setting.description}
      </Body>
      <SettingReaders read={read} readers={setting.readers} />
      <div className="max-w-prose">
        <ValueField
          type={setting.type}
          choices={setting.oneOf}
          label={setting.name}
          value={draft}
          description={setting.type === 'string' && setting.oneOf === null ? 'Never a secret.' : undefined}
          long={isLong(current)}
          onChange={edit.change}
          error={outcome?.kind === 'refused' ? outcome.message : undefined}
        />
      </div>
      {asks && <OldAndNew from={current} to={draft} atDefault={ask.kind === 'cleared'} />}
      {outcome !== null && outcome.kind !== 'refused' && (
        <PressLine
          factory={read.factory}
          proposal={'proposal' in outcome ? outcome.proposal : undefined}
          stays={outcome.kind === 'changed'}
          data-setting-outcome={outcome.kind}
        >
          {said(outcome, setting.name)}
        </PressLine>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <PendingButton variant="outlined" size="small" pending={edit.saving} isDisabled={!asks} onPress={edit.press}>
          {read.savesApproved ? 'Save' : 'Propose'}
        </PendingButton>
        {ask.kind !== 'unchanged' && (
          <Button variant="outlined" size="small" onPress={putBack(edit.discard)}>
            Discard
          </Button>
        )}
        {setting.default !== null && draft !== setting.default && (
          <Button variant="outlined" size="small" onPress={putBack(() => edit.change(setting.default))}>
            Default
          </Button>
        )}
      </div>
    </div>
  );
}

/**
 * One setting of a factory, edited in place: its name, value and what it was; opened, what it is for, who reads it, its field and, once
 * changed, the old and the new value over Save, or Propose where somebody else approves. The api judges the value, its words beside the
 * field. The draft is kept while the row is closed.
 * @param props.read The factory's settings, as read.
 * @param props.setting The setting.
 * @param props.onCleared Hears of a save that put it back to its default, for a list it then leaves, which says it in the row's place.
 * @param props.kept Where the draft is held, for a list that draws its rows anew: a row that comes back with one is open.
 */
export function SettingEdit({
  read,
  setting,
  onCleared,
  kept,
}: {
  read: FactorySettings;
  setting: FactorySetting;
  onCleared?: (saved: { name: string; proposal: string }) => void;
  kept?: Kept;
}) {
  const edit = useSettingEdit(read.factory, setting, onCleared, kept);
  const [open, setOpen] = useState(edit.ask.kind !== 'unchanged');
  return (
    <div data-setting={setting.name} data-setting-group={setting.group ?? undefined} data-changed={isChanged(setting) ? '' : undefined}>
      <Disclosure isExpanded={open} onExpandedChange={setOpen}>
        <DisclosureTrigger classNames={open ? undefined : CLOSED}>
          <SettingLine setting={setting} />
        </DisclosureTrigger>
        <DisclosurePanel isUnstyled>{open && <SettingBody read={read} setting={setting} edit={edit} />}</DisclosurePanel>
      </Disclosure>
    </div>
  );
}
