import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CircleAlert, type LucideIcon, ShieldCheck, ShieldOff } from 'lucide-react';
import { type BareAllowed, type Wall, WALL_NEED } from 'objects';
import { MeaningTag, Moving, MovingGroup, PendingButton, PendingSwitch } from '@/components/look';
import { Body, Button, TextField } from '@/components/ui/ds';
import { Instant } from '@/components/time/Instant';
import { allowBare, disallowBare, wallQuery } from '@/lib/api/wall';
import { WriteRefusal } from '@/lib/api/read';
import { WALL_WORDS, wallShown } from '@/lib/wall';
import type { WallPress } from '../../../contracts/wall-shown.contract';
import { CopyText } from './CopyText';

/** The glyph of each word, by the name `WALL_WORDS` gives it. */
const GLYPHS: Record<(typeof WALL_WORDS)[keyof typeof WALL_WORDS]['glyph'], LucideIcon> = {
  shield: ShieldCheck,
  alert: CircleAlert,
  shieldOff: ShieldOff,
};

/** Who allowed bare, when, and why where they said. */
function AllowedBy({ bare }: { bare: BareAllowed }) {
  return (
    <Body size="small" component="p" data-wall-allowed className="break-words text-on-surface-variant">
      Allowed by {bare.by || 'someone'}
      {bare.at && (
        <>
          {' '}
          <Instant at={bare.at} />
        </>
      )}
      {bare.why && `: ${bare.why}`}
    </Body>
  );
}

/**
 * What is asked before bare is allowed: what it opens, said in a sentence, and an optional why, sent as typed (`onAllow`). `onCancel`,
 * by its button or Escape, sends nothing. While the api is asked (`isPending`) Allow waits, the why takes no typing and Cancel is off.
 */
function Ask({ onAllow, onCancel, isPending }: { onAllow: (why: string) => void; onCancel: () => void; isPending: boolean }) {
  const [why, setWhy] = useState('');
  const field = useRef<HTMLDivElement>(null);
  useEffect(() => field.current?.querySelector('input')?.focus(), []);
  const escapes = (event: { key: string }) => {
    if (event.key === 'Escape' && !isPending) onCancel();
  };
  return (
    <form
      aria-label="Allow bare"
      className="flex max-w-lg flex-col gap-3 pt-1 pb-2"
      onSubmit={(event) => {
        event.preventDefault();
        onAllow(why.trim());
      }}
    >
      <Body size="medium" component="p" className="text-on-surface">
        Sessions then read and write everything your user can.
      </Body>
      <div ref={field}>
        <TextField label="Why (optional)" value={why} onChange={setWhy} onKeyDown={escapes} maxLength={200} isReadOnly={isPending} />
      </div>
      <div className="flex flex-wrap gap-2">
        <PendingButton type="submit" variant="outlined" size="xsmall" pending={isPending} onKeyDown={escapes}>
          Allow
        </PendingButton>
        <Button variant="outlined" size="xsmall" isDisabled={isPending} onKeyDown={escapes} onPress={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/**
 * Each command the api answers that mends the machine, with what it does and the control that copies it; nothing where none does.
 * @param props.fixes The commands, as the api answers them.
 */
export function WallFixes({ fixes }: { fixes: Wall['fixes'] }) {
  if (fixes.length === 0) return null;
  return (
    <ul className="mt-2 flex flex-col gap-3 border-l-2 border-outline-variant pl-3">
      {fixes.map((fix) => (
        <li key={fix.command} data-fix="typed" className="flex flex-col gap-1.5">
          <Body size="small" component="p" className="text-on-surface">
            {fix.message}
          </Body>
          <CopyText text={fix.command} label={`the command: ${fix.command}`} />
        </li>
      ))}
    </ul>
  );
}

/**
 * One part of the row that a press brings or takes away: it folds open and shut, its space above it folding too, so what is under it
 * never jumps. `name` is the part's, and with no `children` it is folded.
 */
function Folding({ name, children }: { name: 'allowed' | 'switch' | 'ask' | 'trouble'; children: ReactNode }) {
  return (
    <MovingGroup>
      {children && (
        <Moving key={name} moved="row" data-wall-folds={name}>
          <div className="flex flex-col pt-2">{children}</div>
        </Moving>
      )}
    </MovingGroup>
  );
}

/**
 * The switch's two writes and what is asked before the first: whether the ask is open, the write (`act`), the switch's input, which the
 * focus comes back to, what a press on the switch and a close of the ask do, and what is said of a write that failed (`trouble`). Only
 * the api's refusal says nothing changed; any other failure may have been taken, and is said no more once the wall reads as it asked.
 *
 * The focus comes back once a press is answered, each press by its own `submittedAt`: an answer that comes before the write was drawn as
 * pending changes `isPending` in no render.
 * @param press What the switch does where the wall stands now.
 */
function useBareSwitch(press: WallPress) {
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState(false);
  const toggle = useRef<HTMLInputElement>(null);
  const answered = useRef(false);
  const act = useMutation({
    mutationFn: (allow: { why: string } | null) => (allow ? allowBare(allow.why) : disallowBare()),
    onSuccess: (read) => {
      queryClient.setQueryData(wallQuery.queryKey, read);
      setAsking(false);
    },
    onSettled: () => {
      answered.current = true;
      void queryClient.invalidateQueries({ queryKey: ['readiness'] });
    },
  });
  const { isPending, submittedAt, error, variables } = act;
  const asItAsked = variables === null ? press !== 'takeBack' : press === 'takeBack';
  const trouble = error && !asItAsked ? `${error instanceof WriteRefusal ? 'Not changed' : 'Not confirmed'}: ${error.message}` : null;
  useEffect(() => {
    if (isPending || !answered.current) return;
    answered.current = false;
    toggle.current?.focus();
  }, [isPending, submittedAt]);
  const close = () => {
    setAsking(false);
    act.reset();
    toggle.current?.focus();
  };
  const pressed = () => {
    if (press === 'takeBack') {
      setAsking(false);
      return act.mutate(null);
    }
    if (asking) return close();
    act.reset();
    setAsking(true);
  };
  return { asking, act, toggle, close, pressed, trouble };
}

/**
 * The machine's wall in Setup's readiness list, in the place of the piece of its name: its word (`wallShown`), what the api says of the
 * machine, who let sessions run bare, each command the api answers with the control that copies it, and the person's switch. Pressed
 * where no word stands, the switch sends nothing: it folds open what is asked first (`Ask`), and pressed again folds it. Pressed where one
 * stands, it takes it back. The focus goes to the ask's field as it opens and comes back to the switch as it closes or the api answers;
 * a failed write is said (`trouble`), the ask left open. The switch shows what the api answered, never what was asked of it.
 */
export function WallRow({ wall }: { wall: Wall }) {
  const { word, press } = wallShown(wall.state, wall.bare !== null);
  const drawn = WALL_WORDS[word];
  const Glyph = GLYPHS[drawn.glyph];
  const { asking, act, toggle, close, pressed, trouble } = useBareSwitch(press);
  const { isPending } = act;
  return (
    <li
      id={WALL_NEED}
      data-piece={WALL_NEED}
      data-piece-state={word === 'missing' ? 'missing' : 'met'}
      data-wall={word}
      className="flex flex-col py-3"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <MeaningTag hue={drawn.hue} data-piece-word title={drawn.hover}>
          <span className="inline-flex items-center gap-1">
            <Glyph aria-hidden className="size-3.5" />
            {drawn.text}
          </span>
        </MeaningTag>
        <Body size="medium" component="span" className="font-mono break-all">
          {WALL_NEED}
        </Body>
      </div>
      <Body size="medium" component="p" className="pt-2 break-words text-on-surface-variant">
        {wall.message}
      </Body>
      <Folding name="allowed">{wall.bare && <AllowedBy bare={wall.bare} />}</Folding>
      <WallFixes fixes={wall.fixes} />
      <Folding name="switch">
        {press !== 'none' && (
          <PendingSwitch
            pending={isPending && act.variables === null}
            data-wall-switch
            labelPosition="start"
            supportingText="Sessions may run with no wall."
            inputRef={toggle}
            isSelected={press === 'takeBack'}
            isDisabled={isPending}
            onChange={pressed}
          >
            Allow bare
          </PendingSwitch>
        )}
      </Folding>
      <Folding name="ask">
        {asking && press === 'allow' && <Ask onAllow={(why) => act.mutate({ why })} onCancel={close} isPending={isPending} />}
      </Folding>
      <Folding name="trouble">
        {trouble && (
          <Body size="small" component="p" role="alert" data-wall-trouble className="break-words text-failure">
            {trouble}
          </Body>
        )}
      </Folding>
    </li>
  );
}
