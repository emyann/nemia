'use client';

import { Bot, Factory, UserRound } from 'lucide-react';
import { actorWords, type Actor as ActorRead } from 'objects';
import { cn } from '../ds/utils.ts';
import { Body } from '../ds/index.ts';

/** The glyph of each kind of actor. */
const GLYPH = { user: UserRound, agent: Bot, factory: Factory } as const satisfies Record<ActorRead['kind'], unknown>;

/**
 * Who made a write, on one line: a glyph of who it is — the person, an agent or a factory — and objects' own words of the
 * actor (`actorWords`), after `Made by` on hover: the person under the token's name, an agent by its agent and token names, a session by
 * its agent, run and step, a factory by its name. The board's one drawing of an actor, wherever a served object carries one (a gate's
 * approval, a try's answer, a run called off or held, the store's pause). Absent — a record written before actors were said, or a write
 * made in-process — it draws nothing.
 */
export function Actor({ actor, className }: { actor: ActorRead | undefined; className?: string }) {
  if (actor === undefined) return null;
  const Glyph = GLYPH[actor.kind];
  const words = actorWords(actor);
  return (
    <Body
      size="small"
      component="span"
      colorRole="on-surface-variant"
      data-actor={actor.kind}
      title={`Made by ${words}`}
      className={cn('inline-flex min-w-0 items-baseline gap-1', className)}
    >
      <Glyph aria-hidden className="size-3.5 shrink-0 self-center" />
      <span className="break-words">{words}</span>
    </Body>
  );
}
