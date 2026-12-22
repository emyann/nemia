/**
 * A person's word at a gate, last in it: an optional word for the steps after, then the one press, worded by what it does
 * (`pressWords`), and Send back beside it, which opens in place: what to change, whether the step continues its session or starts a new
 * one, and the press that sends it. What the press waits on, and what it leaves declined, is said under it.
 */
import { useId, useState } from 'react';
import { Body, Button, Disclosure, DisclosurePanel, Radio, RadioGroup, TextField } from '@/components/ui/ds';
import { CutPress, Pending, RollingCount } from '@/components/look';
import type { RetryMode } from '../../lib/api/asks.ts';
import { pressWords, type GatePress } from '../../lib/gatePress.ts';
import { MODES, Refusal } from './Ask';
import { GateSection } from './GateSection';

/** The modes a send-back offers, in its radios' order. */
const GATE_MODES: readonly RetryMode[] = ['continue', 'fresh'];

/** An answer as the api takes it: whether it is on its way, and its refusal. */
type Sending = { isPending: boolean; error: Error | null };

/** The words of the press, its count rolling where an answer changes it. */
function PressWords({ press }: { press: GatePress }) {
  const { before, count, after } = pressWords(press);
  if (count === null) return before;
  return (
    <span className="whitespace-nowrap">
      {before} <RollingCount value={count} /> {after}
    </span>
  );
}

/**
 * The send-back, opened in place: what to change, starting from the words already written, and how the step tries again.
 * @param props.waits The questions still to answer, since a send-back carries the answers all or none.
 * @param props.bare Whether it sends with no words, its answers saying enough.
 */
function SendBack({
  step,
  start,
  waits,
  bare,
  busy,
  sending,
  onSend,
}: {
  step: string;
  start: string;
  waits: readonly string[];
  bare: boolean;
  busy: boolean;
  sending: Sending;
  onSend: (objection: string, mode: RetryMode) => void;
}) {
  const [objection, setObjection] = useState(start);
  const [mode, setMode] = useState<RetryMode>('continue');
  const name = useId();
  return (
    <form
      aria-label={`Send ${step} back`}
      className="space-y-3 pt-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSend(objection, mode);
      }}
    >
      <TextField
        label="What to change"
        aria-label={`What to change, sent back to ${step}`}
        multiline
        value={objection}
        onChange={setObjection}
        supportingText="Its next try is told it."
      />
      <RadioGroup
        aria-label={`How to send ${step} back`}
        name={name}
        orientation="horizontal"
        value={mode}
        onChange={(next) => setMode(next as RetryMode)}
        className="gap-x-3 gap-y-1"
      >
        {GATE_MODES.map((m) => (
          <Radio key={m} value={m}>
            {MODES[m]}
          </Radio>
        ))}
      </RadioGroup>
      <Button
        icon={sending.isPending ? Pending : undefined}
        type="submit"
        variant="tonal"
        isDisabled={busy || waits.length > 0 || !(objection.trim() || bare)}
      >
        {sending.isPending ? 'Sending back…' : 'Send it back'}
      </Button>
      {waits.length > 0 && (
        <Body size="small" data-send-waits colorRole="on-surface-variant" className="break-words">
          Not answered: {waits.join(' · ')}
        </Body>
      )}
      {sending.error && <Refusal error={sending.error} />}
    </form>
  );
}

/**
 * The gate's last section.
 * @param props.step The gated step's name.
 * @param props.press What approving does now (`pressOf`).
 * @param props.waits Why Approve waits, a line each; none where it can be pressed.
 * @param props.declined The titles of the changes the approval leaves out.
 * @param props.approving The approval on its way, and its refusal.
 * @param props.onApprove Approves with the words written.
 * @param props.back What the send-back waits on, whether it needs no words, its own way and refusal, and what sends it.
 */
export function GateWord({
  step,
  press,
  waits,
  declined,
  approving,
  onApprove,
  back,
}: {
  step: string;
  press: GatePress;
  waits: readonly string[];
  declined: readonly string[];
  approving: Sending;
  onApprove: (words: string) => void;
  back: { waits: readonly string[]; bare: boolean; sending: Sending; onSend: (objection: string, mode: RetryMode) => void };
}) {
  const [words, setWords] = useState('');
  const [opened, setOpened] = useState(false);
  const busy = approving.isPending || back.sending.isPending;
  return (
    <GateSection name="word" title="Your word" note="Optional; every later step is told it">
      <form
        id={`approve-${step}`}
        aria-label={`Approve ${step}`}
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          onApprove(words);
        }}
      >
        <TextField aria-label={`A word for the steps after ${step}`} multiline value={words} onChange={setWords} />
        <div className="flex flex-wrap items-center gap-3">
          <CutPress data-gate-press pending={approving.isPending} type="submit" isDisabled={busy || waits.length > 0}>
            {approving.isPending ? 'Approving…' : <PressWords press={press} />}
          </CutPress>
          <Button variant="outlined" data-send-back aria-expanded={opened} onPress={() => setOpened(!opened)}>
            Send back
          </Button>
          {declined.length > 0 && (
            <Body size="small" component="span" data-gate-declined colorRole="on-surface-variant" className="min-w-0 break-words">
              Declined: {declined.join(' · ')}
            </Body>
          )}
        </div>
        {waits.length > 0 && (
          <ul data-gate-waits className="text-body-small font-body-small break-words text-on-surface-variant">
            {waits.map((why) => (
              <li key={why}>{why}</li>
            ))}
          </ul>
        )}
      </form>
      {approving.error && <Refusal error={approving.error} not="Not approved" />}
      <Disclosure isExpanded={opened} onExpandedChange={setOpened} data-fold="send-back">
        <DisclosurePanel isUnstyled>
          {opened && (
            <SendBack
              step={step}
              start={words}
              waits={back.waits}
              bare={back.bare}
              busy={busy}
              sending={back.sending}
              onSend={back.onSend}
            />
          )}
        </DisclosurePanel>
      </Disclosure>
    </GateSection>
  );
}
