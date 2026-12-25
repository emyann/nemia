/**
 * A person's word at a gate, last in it: an optional word for the steps after, then the one press, worded by what it does
 * (`pressWords`), and Send back beside it, which opens in place: what to change, whether the step continues its session or starts a new
 * one, and the press that sends it. What the press waits on, and what it leaves declined, is said under it.
 */
import { useId, useState } from 'react';
import { Body, Button, Disclosure, DisclosurePanel, Radio, RadioGroup, TextField } from '@/components/ui/ds';
import { CutPress, RollingCount, PendingButton } from '@/components/look';
import type { RetryMode } from '../../lib/api/asks.ts';
import type { FilesPress } from '../../lib/gateOwed.ts';
import { pressWords, type GatePress } from '../../lib/gatePress.ts';
import { MODES, Refusal } from './Ask';
import { GateSection } from './GateSection';

/** The modes a send-back offers, in its radios' order. */
const GATE_MODES: readonly RetryMode[] = ['continue', 'fresh'];

/** An answer as the api takes it: whether it is on its way, and its refusal. */
type Sending = { isPending: boolean; error: Error | null };

/** The words of the press, its count rolling where an answer changes it. */
function PressWords({ press, files }: { press: GatePress; files: FilesPress }) {
  const { before, count, after } = pressWords(press, files);
  if (count === null) return before;
  return (
    <span>
      {before} <RollingCount value={count} /> {after}
    </span>
  );
}

/**
 * The send-back, opened in place: what to change, starting from the words already written, and how the step tries again. The gate's word
 * holds both, so closing it loses neither.
 * @param props.waits The questions still to answer, since a send-back carries the answers all or none.
 * @param props.bare Whether it sends with no words, its answers saying enough.
 * @param props.modes Whether it is asked how the step tries again: not where files are declined, which the api sends back its own way.
 */
function SendBack({
  step,
  objection,
  onObjection,
  mode,
  onMode,
  waits,
  bare,
  modes,
  busy,
  sending,
  onSend,
}: {
  step: string;
  objection: string;
  onObjection: (objection: string) => void;
  mode: RetryMode;
  onMode: (mode: RetryMode) => void;
  waits: readonly string[];
  bare: boolean;
  modes: boolean;
  busy: boolean;
  sending: Sending;
  onSend: () => void;
}) {
  const name = useId();
  return (
    <form
      aria-label={`Send ${step} back`}
      className="space-y-3 pt-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSend();
      }}
    >
      <div className="space-y-2">
        <Body size="small" component="div" aria-hidden colorRole="on-surface-variant">
          What to change
        </Body>
        <TextField
          aria-label="What to change"
          multiline
          value={objection}
          onChange={onObjection}
          supportingText="Its next try is told it."
        />
      </div>
      {modes && (
        <RadioGroup
          aria-label={`How to send ${step} back`}
          name={name}
          orientation="horizontal"
          value={mode}
          onChange={(next) => onMode(next as RetryMode)}
          className="gap-x-3 gap-y-1"
        >
          {GATE_MODES.map((m) => (
            <Radio key={m} value={m}>
              {MODES[m]}
            </Radio>
          ))}
        </RadioGroup>
      )}
      <PendingButton
        pending={sending.isPending}
        type="submit"
        variant="tonal"
        isDisabled={busy || waits.length > 0 || !(objection.trim() || bare)}
      >
        {sending.isPending ? 'Sending back…' : 'Send it back'}
      </PendingButton>
      {waits.length > 0 && (
        <Body size="small" data-send-waits colorRole="on-surface-variant" className="break-words">
          Not answered: {waits.join(' · ')}
        </Body>
      )}
      {sending.error && <Refusal error={sending.error} />}
    </form>
  );
}

/** The changes the approval leaves out, on a line beside the press; nothing where it leaves none. */
function Declined({ titles }: { titles: readonly string[] }) {
  if (titles.length === 0) return null;
  return (
    <Body size="small" component="span" data-gate-declined colorRole="on-surface-variant" className="min-w-0 break-words">
      Declined: {titles.join(' · ')}
    </Body>
  );
}

/** Why the press waits, a line each; nothing where it does not. */
function WhyWaits({ waits }: { waits: readonly string[] }) {
  if (waits.length === 0) return null;
  return (
    <Body size="small" component="div" data-gate-waits colorRole="on-surface-variant" className="break-words">
      <ul>
        {waits.map((why) => (
          <li key={why}>{why}</li>
        ))}
      </ul>
    </Body>
  );
}

/** What the section says of its words and its press: who reads the words, which a send-back hands to the next try and to no later step. */
const saysOf = (step: string, declines: boolean) =>
  declines
    ? {
        note: 'Optional; its next try is told it',
        form: `Send ${step} back`,
        box: 'A word for the next try',
        busy: 'Sending back…',
        refused: 'Not sent back',
      }
    : {
        note: 'Optional; every later step is told it',
        form: `Approve ${step}`,
        box: `A word for the steps after ${step}`,
        busy: 'Approving…',
        refused: 'Not approved',
      };

/**
 * The gate's last section.
 * @param props.step The gated step's name.
 * @param props.press What approving does now (`pressOf`).
 * @param props.files What the press does of the files the gate asks about: it approves where there are none.
 * @param props.waits Why the press waits, a line each; none where it can be pressed.
 * @param props.declined The titles of the changes the approval leaves out.
 * @param props.sending What the press sent on its way, and its refusal.
 * @param props.onPress Approves, or sends declined files back, with the words written.
 * @param props.back What the send-back waits on, whether it needs no words, whether it asks how the step tries again, its own way and
 *   refusal, and what sends it; null where the files are answered so that the press says all.
 */
export function GateWord({
  step,
  press,
  files,
  waits,
  declined,
  sending,
  onPress,
  back,
}: {
  step: string;
  press: GatePress;
  files: FilesPress;
  waits: readonly string[];
  declined: readonly string[];
  sending: Sending;
  onPress: (words: string) => void;
  back: {
    waits: readonly string[];
    bare: boolean;
    modes: boolean;
    sending: Sending;
    onSend: (objection: string, mode: RetryMode) => void;
  } | null;
}) {
  const [words, setWords] = useState('');
  const [opened, setOpened] = useState(false);
  const [objection, setObjection] = useState<string | null>(null);
  const [mode, setMode] = useState<RetryMode>('continue');
  const busy = sending.isPending || back?.sending.isPending === true;
  const says = saysOf(step, files === 'send-back');
  return (
    <GateSection name="word" title="Your word" note={says.note}>
      <form
        id={`approve-${step}`}
        aria-label={says.form}
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          onPress(words);
        }}
      >
        <TextField aria-label={says.box} multiline value={words} onChange={setWords} />
        <div className="flex flex-wrap items-center gap-3">
          <CutPress data-gate-press wraps pending={sending.isPending} type="submit" isDisabled={busy || waits.length > 0}>
            {sending.isPending ? says.busy : <PressWords press={press} files={files} />}
          </CutPress>
          {back && (
            <Button variant="outlined" data-send-back aria-expanded={opened} onPress={() => setOpened(!opened)}>
              Send back
            </Button>
          )}
          <Declined titles={declined} />
        </div>
        <WhyWaits waits={waits} />
      </form>
      {sending.error && <Refusal error={sending.error} not={says.refused} />}
      <Disclosure isExpanded={opened && back !== null} onExpandedChange={setOpened} data-fold="send-back">
        <DisclosurePanel isUnstyled>
          {opened && back && (
            <SendBack
              step={step}
              objection={objection ?? words}
              onObjection={setObjection}
              mode={mode}
              onMode={setMode}
              waits={back.waits}
              bare={back.bare}
              modes={back.modes}
              busy={busy}
              sending={back.sending}
              onSend={() => back.onSend(objection ?? words, mode)}
            />
          )}
        </DisclosurePanel>
      </Disclosure>
    </GateSection>
  );
}
