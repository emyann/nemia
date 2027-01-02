/**
 * A press of a fix (`runPress`) as the page holds it: what is given of its commands, whose decision an answer is, which of them went, and
 * how the last press ended.
 */
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { RefusalRemedy } from 'objects';
import { pressFrom } from '@/lib/pressFrom';
import type { Remake } from '@/lib/refusal';
import { useWhose } from '@/components/look';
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
 * and what went stay through a refusal, so a second press starts at the command that was refused. A press of no command moves nothing, so
 * nothing is read again for it: the call made again is its page's.
 * @param fix The commands to run.
 * @param press Where it is pressed.
 * @param last Whether it is the fix last pressed, whose press waits while the call its page made for it is out.
 * @param onOut Told while a press is out.
 */
export function usePress(fix: Commands, press: BlockedPress, last: boolean, onOut: (out: boolean) => void) {
  const [given, setGiven] = useState<Given>(() => givenAt(fix));
  const [taken, setTaken] = useState<readonly string[]>([]);
  const whose = useWhose();
  const commands = filledOf(fix.acts, given, press.namespace, whose.decided);
  const again = againOf(fix, given, press.again?.given);
  const run = useMutation({
    onMutate: () => onOut(true),
    mutationFn: async () => {
      const pressed = await runPress(commands, taken, () => press.stands(fix), setTaken);
      if (pressed.end === 'refused') void press.moved();
      if (pressed.end !== 'done') return pressed;
      if (commands.length > 0) await press.moved();
      setTaken([]);
      whose.onTyped(null);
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
    whose,
    commands,
    again,
    sent,
    refused: run.data?.end === 'refused' && asks[sent] === run.data.ask ? { at: sent, words: run.data.error.message } : null,
    send: () => run.mutate(),
    pending: run.isPending || (last && press.again?.out === true),
    failed: run.error,
  };
}
