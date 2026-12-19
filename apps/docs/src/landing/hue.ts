/** The hues under the pointer: a light that follows it on a spring, over the hero's step marks and over each group of cards (Motion). */
import { animate, inView, springValue } from 'motion';

/** How the light trails the pointer: close behind, never past it. */
const TRAIL = { stiffness: 260, damping: 34, mass: 0.6 };

/** How far from a card, in pixels, its edge starts to light. */
const REACH = 220;

/** A point that trails what it is sent to, calling `draw` as it moves; the first is taken at once. */
const trailing = (draw: (x: number, y: number) => void) => {
  const x = springValue<number>(0, TRAIL);
  const y = springValue<number>(0, TRAIL);
  const moved = () => draw(x.get(), y.get());
  x.on('change', moved);
  y.on('change', moved);
  return {
    jump: (toX: number, toY: number) => {
      x.jump(toX);
      y.jump(toY);
    },
    follow: (toX: number, toY: number) => {
      x.set(toX);
      y.set(toY);
    },
  };
};

/** The distance from a point to a box, nothing inside it. */
const distanceTo = (box: DOMRect, x: number, y: number) =>
  Math.hypot(Math.max(box.left - x, 0, x - box.right), Math.max(box.top - y, 0, y - box.bottom));

/**
 * Lights the hero's marks around the pointer, its hue turning as it crosses the page.
 * @param hero The page's first section, which holds the marks.
 */
export const lightMarks = (hero: HTMLElement) => {
  const marks = hero.querySelector<HTMLElement>('.marks')!;
  const light = trailing((x, y) => {
    marks.style.setProperty('--x', `${x}px`);
    marks.style.setProperty('--y', `${y}px`);
    marks.style.setProperty('--shift', `${(x / marks.clientWidth) * 110 - 55}`);
  });
  const at = (event: PointerEvent) => {
    const box = hero.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top] as const;
  };
  const fade = (from: number, to: number) =>
    animate(from, to, { duration: 0.5, onUpdate: (lit) => marks.style.setProperty('--lit', `${lit}`) });
  hero.addEventListener('pointerenter', (event) => {
    light.jump(...at(event));
    fade(0, 0.9);
  });
  hero.addEventListener('pointermove', (event) => light.follow(...at(event)));
  hero.addEventListener('pointerleave', () => fade(0.9, 0));
};

/**
 * Lights a group's cards under the pointer, and the edges of the ones near it; with no pointer that hovers, each as it is read.
 * @param group What holds the cards.
 */
export const lightCards = (group: HTMLElement) => {
  const cards = [...group.querySelectorAll<HTMLElement>('.card')];
  if (!matchMedia('(hover: hover)').matches) {
    inView(
      cards,
      (card) => {
        card.setAttribute('data-lit', '');
        return () => card.removeAttribute('data-lit');
      },
      { margin: '-38% 0px -38% 0px' },
    );
    return;
  }
  const light = trailing((x, y) => {
    for (const card of cards) {
      const box = card.getBoundingClientRect();
      card.style.setProperty('--x', `${x - box.left}px`);
      card.style.setProperty('--y', `${y - box.top}px`);
      card.style.setProperty('--shift', `${((x - box.left) / box.width - 0.5) * 24}`);
      card.style.setProperty('--lit', `${Math.max(0, 1 - distanceTo(box, x, y) / REACH)}`);
    }
  });
  group.addEventListener('pointerenter', (event) => light.jump(event.clientX, event.clientY));
  group.addEventListener('pointermove', (event) => light.follow(event.clientX, event.clientY));
  group.addEventListener('pointerleave', () => {
    for (const card of cards) {
      const lit = Number(card.style.getPropertyValue('--lit'));
      animate(lit, 0, { duration: 0.4, onUpdate: (now) => card.style.setProperty('--lit', `${now}`) });
    }
  });
};
