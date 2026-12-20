/** How the home page's sample run is drawn, each change animated by Anime.js where the visitor takes motion and set at once where not. */
import { animate, scrambleText, svg } from 'animejs';

/** Where the run stands: at work, at its gate, landed. */
type Standing = 'work' | 'gate' | 'landed';

/** The tag each standing wears, in the board's words. */
const TAGS: Record<Standing, string> = { work: 'In progress', gate: 'Waiting on you', landed: 'Landed' };

/** A line of the run's log: who, then what they did. */
const lineOf = (kind: string, who: string, text: string) => {
  const item = document.createElement('li');
  item.dataset.kind = kind;
  const name = document.createElement('b');
  name.textContent = who;
  const words = document.createElement('span');
  words.textContent = text;
  item.append(name, words);
  return { item, words };
};

/** What the run has spent, counted up on the page. */
const purse = (cost: HTMLElement, moves: boolean) => {
  const money = { spent: Number(cost.textContent.slice(1)) };
  const draw = () => {
    cost.textContent = `$${money.spent.toFixed(2)}`;
  };
  return {
    empty: () => {
      money.spent = 0;
    },
    spends: (amount: number) => {
      if (moves) {
        animate(money, { spent: amount, duration: 1400, ease: 'out(2)', onUpdate: draw });
        return;
      }
      money.spent = amount;
      draw();
    },
  };
};

/**
 * The parts of the sample run in `root`, and what changes them.
 * @param root The run's frame on the page.
 * @param moves Whether the visitor takes motion.
 */
export const stageOf = (root: HTMLElement, moves: boolean) => {
  const part = (name: string) => root.querySelector<HTMLElement>(`[data-${name}]`)!;
  const log = part('log');
  return {
    ...purse(part('cost'), moves),
    part,
    clear: () => log.replaceChildren(),
    stands: (standing: Standing, words: string) => {
      root.dataset.state = standing;
      part('tag').textContent = TAGS[standing];
      part('said').textContent = words;
      part('answers').hidden = standing !== 'gate';
      part('again').hidden = standing !== 'landed';
    },
    step: (name: 'implement' | 'review' | 'land', state: 'idle' | 'alive' | 'yours' | 'done') =>
      root.querySelector(`[data-node='${name}']`)!.setAttribute('data-state', state),
    round: (words: string) => {
      part('round').textContent = words;
    },
    line: (kind: 'agent' | 'person' | 'add' | 'good' | 'bad', who: string, text: string) => {
      const { item, words } = lineOf(kind, who, text);
      log.append(item);
      if (!moves) return;
      animate(item, { opacity: [0, 1], duration: 200, ease: 'linear' });
      if (kind === 'agent') animate(words, { textContent: scrambleText({ text }), duration: 600, ease: 'linear' });
    },
    hands: (edge: 'forward' | 'back' | 'landing') => {
      if (!moves) return;
      const { translateX, translateY } = svg.createMotionPath(root.querySelector<SVGPathElement>(`[data-edge='${edge}']`)!);
      const packet = root.querySelector('[data-packet]')!;
      animate(packet, { translateX, translateY, duration: 620, ease: 'inOut(2)' });
      animate(packet, { opacity: [0, 1, 1, 0], duration: 660, ease: 'linear' });
    },
  };
};

/** The drawn run, as what happens in it changes it. */
export type Stage = ReturnType<typeof stageOf>;
