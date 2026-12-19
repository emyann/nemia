/**
 * What moves on the home page and what answers a press. Motion carries what follows the visitor (the pointer, the scroll, a press), and
 * Anime.js what plays by itself (the title, the sample run, the cards' drawings). Where the visitor asks for less motion, only the presses
 * are wired, and the page stands as it was written.
 */
import { animate as play, createTimeline, splitText, stagger as apart } from 'animejs';
import { gaze } from 'blobatar/gaze';
import { animate, hover, inView, press, scroll, stagger } from 'motion';
import { lightCards, lightMarks } from './hue.ts';
import { startRun } from './run.ts';

const moves = matchMedia('(prefers-reduced-motion: no-preference)').matches;
const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
const one = (selector: string) => document.querySelector<HTMLElement>(selector)!;

/** Copies an install line from its button, which says so for a moment, or that it could not. */
const wireCopies = () => {
  for (const button of all('[data-copy]')) {
    const says = (word: string) => {
      button.textContent = word;
      setTimeout(() => {
        button.textContent = 'Copy';
      }, 1500);
    };
    button.addEventListener('click', () => {
      navigator.clipboard.writeText(button.dataset.copy!).then(
        () => says('Copied'),
        () => says('Select it'),
      );
    });
  }
};

/** Opens a workflow's file by its tab, with the pointer or the arrow keys. */
const wireTabs = () => {
  const tabs = all('[role=tab]');
  const open = (tab: HTMLElement) => {
    for (const each of tabs) {
      const chosen = each === tab;
      each.setAttribute('aria-selected', String(chosen));
      each.tabIndex = chosen ? 0 : -1;
      const panel = document.getElementById(each.getAttribute('aria-controls')!)!;
      panel.toggleAttribute('data-open', chosen);
      if (chosen && moves) animate(panel, { opacity: [0, 1], y: [8, 0] }, { duration: 0.25 });
    }
  };
  for (const [at, tab] of tabs.entries()) {
    tab.addEventListener('click', () => open(tab));
    tab.addEventListener('keydown', (event) => {
      const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!by) return;
      const next = tabs[(at + by + tabs.length) % tabs.length];
      open(next);
      next.focus();
    });
  }
};

/** Writes a line of lettering in, a letter at a time. */
const letter = (line: HTMLElement) => {
  const { chars } = splitText(line, { chars: true });
  line.style.animation = 'none';
  line.style.opacity = '1';
  play(chars, { opacity: [0, 1], y: ['0.5em', 0], filter: ['blur(8px)', 'blur(0px)'], duration: 620, delay: apart(26), ease: 'out(3)' });
};

/** A ring of light across the hero's marks, from the run outward. */
const ripple = () => play('.marks', { '--wave': [-10, 130], duration: 2200, ease: 'out(2)' });

/** The small drawings of the cards, each looping only while its card is seen. */
const drawCards = () => {
  const drawings: Record<string, () => ReturnType<typeof createTimeline>> = {
    check: () =>
      createTimeline({ loop: true, loopDelay: 1600 }).add('[data-card=check] .terminal span', {
        opacity: [0, 1],
        duration: 120,
        delay: apart(520),
        ease: 'linear',
      }),
    review: () =>
      createTimeline({ loop: true }).add('[data-card=review] .flow', { strokeDashoffset: [0, -40], duration: 1800, ease: 'linear' }),
    gate: () =>
      createTimeline({ loop: true, alternate: true }).add('[data-card=gate] .beat', {
        scale: [0.86, 1.1],
        duration: 1300,
        ease: 'inOut(2)',
      }),
    budget: () =>
      createTimeline({ loop: true, loopDelay: 1800 }).add('[data-card=budget] i', {
        '--full': ['0%', '71%'],
        duration: 1700,
        ease: 'inOut(3)',
      }),
    lanes: () =>
      createTimeline({ loop: true, loopDelay: 500 }).add('[data-card=lanes] .lane', {
        translateX: [0, 200],
        duration: (_: unknown, at = 0) => [2600, 1900, 3200][at],
        ease: 'inOut(2)',
      }),
  };
  for (const [kind, draw] of Object.entries(drawings)) {
    const loop = draw();
    loop.pause();
    inView(`[data-card=${kind}]`, () => {
      loop.resume();
      return () => loop.pause();
    });
  }
};

/** What follows the visitor: the light, the agents' eyes, a press, and the parts the scroll brings in. */
const follow = () => {
  lightMarks(one('[data-hero]'));
  for (const group of all('[data-glow]')) lightCards(group);
  for (const face of document.querySelectorAll<SVGSVGElement>('[data-face] svg')) gaze(face, { target: 'pointer' });

  hover('.button', (button) => {
    animate(button, { y: -2 }, { type: 'spring', stiffness: 500, damping: 25 });
    return () => animate(button, { y: 0 }, { type: 'spring', stiffness: 500, damping: 25 });
  });
  press('.button', (button) => {
    animate(button, { scale: 0.96 }, { duration: 0.08 });
    return () => animate(button, { scale: 1 }, { type: 'spring', stiffness: 600, damping: 18 });
  });

  const statement = one('[data-statement]');
  scroll(animate(statement.querySelectorAll('span'), { opacity: [0.16, 1] }, { delay: stagger(0.12), duration: 0.5, ease: 'linear' }), {
    target: statement,
    offset: ['start 0.75', 'end 0.65'],
  });
  scroll(animate('[data-screen]', { rotateX: [22, 0], scale: [0.9, 1] }, { ease: 'easeOut' }), {
    target: one('[data-board]'),
    offset: ['start end', 'start 0.1'],
  });
  for (const group of all('[data-glow]')) {
    const cards = group.querySelectorAll('.card');
    animate(cards, { opacity: 0, y: 28 }, { duration: 0 });
    inView(
      group,
      () => {
        animate(cards, { opacity: 1, y: 0 }, { delay: stagger(0.07), type: 'spring', stiffness: 160, damping: 22 });
      },
      { amount: 0.1 },
    );
  }
};

wireCopies();
wireTabs();
startRun(one('[data-run]'), moves);
if (moves) {
  document.addEventListener('landed', ripple);
  letter(one('[data-title]'));
  ripple();
  drawCards();
  follow();
  inView('[data-close]', (line) => letter(line as HTMLElement));
}
