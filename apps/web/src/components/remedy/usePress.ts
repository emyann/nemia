/**
 * A press of a fix (`runPress`) as the page holds it: what is given of its commands, which of them went, and how the last press ended.
 */
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { RefusalRemedy } from 'objects';
import { pressFrom } from '@/lib/pressFrom';
import type { Remake } from '@/lib/refusal';
import { againOf, askOf, filledOf, givenAt, runPress, type Commands, type Given } from './fix';

/** Where a blocker is pressed: what the page that draws it knows, and the part does not. */
export type BlockedPress = {
  /** The namespace of what is blocked, which its commands act in. */
  readonly namespace: string;
  /** Whether its first press is the page's one filled action. */
  readonly lead: boolean;
  /** Whether `fix` is still offered, by a read made now: a press of one that is not sends nothing. */
  readonly stands: (fix: RefusalRemedy) => Promise<boolean>;
  /** Reads again what a press moved. */
  readonly moved: () => Promise<unknown>;
  /** Called once every command of a press went. */
  readonly done: () => void;
  /** How the page makes the refused call again, called once the commands of a fix that asks it went; none where it cannot. */
  readonly again?: Remake | undefined;
};

/**
 * What the page holds of the fix `fix`: its commands as filled now, how many of them went, the one refused, and the press. What was given
 * and what went stay through a refusal, so a second press starts at the command that was refused.
 * @param fix The commands to run.
 * @param press Where it is pressed.
 * @param onOut Told while a press is out.
 */
export function usePress(fix: Commands, press: BlockedPress, onOut: (out: boolean) => void) {
  const [given, setGiven] = useState<Given>(() => givenAt(fix));
  const [taken, setTaken] = useState<readonly string[]>([]);
  const commands = filledOf(fix.acts, given, press.namespace);
  const again = againOf(fix, given);
  const run = useMutation({
    onMutate: () => onOut(true),
    mutationFn: async () => {
      const pressed = await runPress(commands, taken, () => press.stands(fix), setTaken);
      if (pressed.end === 'refused') void press.moved();
      if (pressed.end !== 'done') return pressed;
      await press.moved();
      setTaken([]);
      press.done();
      if (again?.picked) press.again?.make(again.picked);
      return pressed;
    },
    onSettled: () => onOut(false),
  });
  const asks = commands.map(askOf);
  const sent = pressFrom(asks, taken);
  return {
    given,
    setGiven,
    commands,
    again,
    sent,
    refused: run.data?.end === 'refused' && asks[sent] === run.data.ask ? { at: sent, words: run.data.error.message } : null,
    send: () => run.mutate(),
    pending: run.isPending,
    failed: run.error,
  };
}
