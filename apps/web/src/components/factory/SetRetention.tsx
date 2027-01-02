/**
 * How long a factory keeps its finished runs' folders and transcripts, set from the Disk part of its settings: a press that opens a dialog
 * of three clocks, each the server's days, days of its own, or never. What is past the values shown is counted by the api's dry run as
 * they are chosen, since it is removed for good, and Save waits for the count of exactly those values. What more goes than with the days
 * saved now is said in the failure ink. The press is drawn only for whom the roles let save.
 *
 * `RetentionForm` is the form alone, for its stories.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { type FactoryRetentionSet, type Retention, RETENTION_CLOCKS, type RetentionClock } from 'objects';
import { Body, Button } from 'ui/ds';
import { ink } from 'ui/facts/meaning';
import { AmountField, Choice, ChoiceGroup, Refusal } from 'ui/parts';
import { CutDialog, Form, FormSection, PendingLine } from '@/components/look';
import { factoryStorageQuery, retentionAsked, retentionPreviewQuery, setRetention } from '@/lib/api/factories';
import { mayKey, mayQuery } from '@/lib/api/roles';
import { clockAsk, clockDraft, type ClockDraft, FORM_DAYS, retentionAsk, type RetentionDrafts, soonerAsk } from '@/lib/retentionEdit';
import { useSettled } from '@/lib/useSettled';
import { KEPT_WORDS, moreWords, pastWords } from '@/lib/words';

/** The days the field takes, as it says them. */
const BOUND = `${FORM_DAYS.least} to ${FORM_DAYS.most}`;

/**
 * What is past the days `set` would leave, and how much of it is not past the days saved now: that second count is of the clocks made
 * shorter alone (`soonerAsk`), or a clock made longer in the same save would hide it.
 * @param factory The factory's name.
 * @param set What a save would send, null while there is nothing to count.
 */
function useCount(factory: string, set: FactoryRetentionSet | null) {
  const now = useQuery(retentionPreviewQuery(factory, {}));
  const then = useQuery({ ...retentionPreviewQuery(factory, set ?? {}), enabled: set !== null });
  const sooner = set !== null && now.data && then.data ? soonerAsk(set, now.data.retention, then.data.retention) : null;
  const part = useQuery({ ...retentionPreviewQuery(factory, sooner ?? {}), enabled: sooner !== null });
  const asked = [now, then, part];
  const more =
    sooner !== null && now.data && part.data
      ? { runs: part.data.past.runs - now.data.past.runs, bytes: part.data.past.bytes - now.data.past.bytes }
      : null;
  return {
    error: asked.find(({ error }) => error !== null)?.error ?? null,
    counted: then.data && more ? { past: then.data.past, more } : null,
    retention: then.data?.retention,
    again: () => asked.filter(({ isError }) => isError).forEach((one) => void one.refetch()),
  };
}

type Count = ReturnType<typeof useCount>;

/** The count in words: what is past the values shown, what more goes than now, when it goes, and what is kept all the same. */
function PastLines({ past, more }: NonNullable<Count['counted']>) {
  const added = moreWords(more);
  return (
    <div role="status" data-retention-past className="flex min-w-0 flex-col gap-1">
      <Body component="p" size="medium" className="m-0">
        {pastWords(past)}
      </Body>
      {added !== null && (
        <Body component="p" size="medium" data-retention-more className={`m-0 ${ink.failure}`}>
          {added}
        </Body>
      )}
      {past.runs > 0 && (
        <Body component="div" size="small" colorRole="on-surface-variant" className="flex min-w-0 flex-col gap-1">
          <p className="m-0">They go at the next sweep, or when their notice ends.</p>
          <p className="m-0">Held runs and runs in use are kept.</p>
        </Body>
      )}
    </div>
  );
}

/** One clock: whose days, or never, and the days beside it, typed in only where they are the factory's own. */
function ClockFields({
  clock,
  draft,
  days,
  outside,
  isFirst,
  onDraft,
}: {
  clock: RetentionClock;
  draft: ClockDraft;
  days: number | null;
  outside: boolean;
  isFirst: boolean;
  onDraft: (draft: ClockDraft) => void;
}) {
  const words = KEPT_WORDS[clock];
  return (
    <FormSection legend={words}>
      <div data-retention-clock={clock} className="flex min-w-0 flex-wrap items-start gap-x-4 gap-y-3">
        <ChoiceGroup
          className="@[25rem]/form:mt-6.5"
          aria-label={words}
          value={draft.keep}
          onChange={(keep) => onDraft({ keep, days: keep === 'days' ? (days ?? draft.days) : draft.days })}
        >
          {/* oxlint-disable-next-line jsx-a11y/no-autofocus -- the dialog's focus starts on its first choice, never on Save */}
          <Choice id="server" autoFocus={isFirst}>
            Server
          </Choice>
          <Choice id="days">Days</Choice>
          <Choice id="never">Never</Choice>
        </ChoiceGroup>
        <AmountField
          kind="count"
          label="Days"
          aria-label={words}
          value={days}
          onAmount={(typed) => onDraft({ keep: 'days', days: typed })}
          maxValue={FORM_DAYS.most}
          isDisabled={draft.keep !== 'days'}
          isInvalid={outside}
          supportingText={draft.keep === 'days' ? BOUND : undefined}
          errorMessage={BOUND}
          className="min-h-22 w-40"
        />
      </div>
    </FormSection>
  );
}

/**
 * The form: the three clocks, what is already past them, and Save, which sends the clocks changed alone. It opens on the days as they were
 * read then: a clock somebody else sets meanwhile is not sent back as it was.
 * @param props.factory The factory's name.
 * @param props.retention How long the factory keeps each thing now.
 * @param props.pending Whether the write is out.
 * @param props.error The api's refusal of the last one, or null.
 * @param props.onSave Called with the clocks to set.
 * @param props.onCancel Called where the person closes the dialog.
 */
export function RetentionForm({
  factory,
  retention,
  pending = false,
  error = null,
  onSave,
  onCancel,
}: {
  factory: string;
  retention: Retention;
  pending?: boolean;
  error?: Error | null;
  onSave: (set: FactoryRetentionSet) => void;
  onCancel: () => void;
}) {
  const [held] = useState(retention);
  const [drafts, setDrafts] = useState<RetentionDrafts>(() => ({
    succeeded: clockDraft(held.succeeded),
    failed: clockDraft(held.failed),
    transcripts: clockDraft(held.transcripts),
  }));
  const settled = useSettled(drafts);
  const set = retentionAsk(held, settled);
  const { error: uncounted, counted, retention: then, again } = useCount(factory, set);
  const rests = settled === drafts;
  const ready = rests && counted !== null && uncounted === null && set !== null && Object.keys(set).length > 0;
  const daysOf = (clock: RetentionClock) => {
    const { keep, days } = drafts[clock];
    if (keep !== 'server') return keep === 'never' ? null : days;
    return [then?.[clock], held[clock]].find((kept) => kept?.by === 'server')?.days ?? null;
  };
  return (
    <Form
      data-set-retention
      refusal={error && <Refusal error={error} not="Not saved" />}
      action={{
        label: 'Save',
        onSend: () => {
          if (ready && !pending) onSave(set);
        },
        pending,
        isDisabled: !ready,
        onCancel,
      }}
    >
      {RETENTION_CLOCKS.map((clock, at) => (
        <ClockFields
          key={clock}
          clock={clock}
          draft={drafts[clock]}
          days={daysOf(clock)}
          outside={drafts[clock].days !== null && clockAsk(held[clock], drafts[clock]).kind === 'blank'}
          isFirst={at === 0}
          onDraft={(draft) => setDrafts((was) => ({ ...was, [clock]: draft }))}
        />
      ))}
      <div className="flex min-h-24 min-w-0 flex-col">
        {retentionAsk(held, drafts) !== null &&
          (rests && uncounted ? (
            <div className="flex min-w-0 flex-col items-start gap-3">
              <Refusal error={uncounted} not="Not counted" />
              <Button variant="outlined" size="small" onPress={again}>
                Try again
              </Button>
            </div>
          ) : rests && counted ? (
            <PastLines {...counted} />
          ) : (
            <PendingLine at="now">Counting…</PendingLine>
          ))}
      </div>
    </Form>
  );
}

/**
 * The press and its dialog. The form is drawn anew for each opening. A write closes it before the days are read again, so it shrinks into
 * its press.
 * @param props.factory The factory's name.
 * @param props.retention How long the factory keeps each thing now.
 */
export function SetRetention({ factory, retention }: { factory: string; retention: Retention }) {
  const queryClient = useQueryClient();
  const [isOpen, setOpen] = useState(false);
  const asked = retentionAsked(factory);
  const { data: may } = useQuery(mayQuery([asked]));
  const save = useMutation({
    mutationFn: (set: FactoryRetentionSet) => setRetention(factory, set),
    onSuccess: () => {
      setOpen(false);
      return queryClient.invalidateQueries({ queryKey: factoryStorageQuery(factory).queryKey });
    },
  });
  const close = () => {
    save.reset();
    setOpen(false);
  };
  if (may?.[mayKey(asked)]?.may !== 'yes') return null;
  return (
    <>
      <Button variant="outlined" size="xsmall" aria-label="Change how long folders are kept" onPress={() => setOpen(true)}>
        Change
      </Button>
      <CutDialog kind="yours" mark="folder" title="Folder retention" isOpen={isOpen} onClose={close}>
        <RetentionForm
          factory={factory}
          retention={retention}
          pending={save.isPending}
          error={save.error}
          onSave={(set) => save.mutate(set)}
          onCancel={close}
        />
      </CutDialog>
    </>
  );
}
