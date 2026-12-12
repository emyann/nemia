/**
 * How the Skills tab of a factory's Stats page says a skill's load rate and its change against the window before. `loadPercentOf` and
 * `loadChangeOf` are proved by `contracts/skill-load.contract.ts`.
 */
import type { LoadChangeOf, LoadPercentOf } from '../../contracts/skill-load.contract.ts';

/**
 * The nearest whole percent of `loaded` in `offered`, a half rounded up, or null where nothing was offered.
 * @param loaded The tries that loaded the skill.
 * @param offered The tries offered it, null where unmeasured.
 */
const wholePercent = (loaded: number, offered: number | null) =>
  offered === null || offered === 0 ? null : Math.floor((200 * loaded + offered) / (2 * offered));

/**
 * A skill's load rate in a window, as a whole percent with a half rounded up, or null where no try was offered it.
 * @param count What the window counted: the tries offered the skill, null where unmeasured, and the tries that loaded it.
 */
export const loadPercentOf: LoadPercentOf = (count) => wholePercent(count.loaded, count.offered);

/**
 * A skill's load rate against the window before, read off the two whole percents shown, so a skill shown at 41% in both never goes down.
 * @param now What the range counted of the skill.
 * @param before What the window before counted of it, null where that counted nothing.
 */
export const loadChangeOf: LoadChangeOf = (now, before) => {
  const rateNow = wholePercent(now.loaded, now.offered);
  const rateBefore = before === null ? null : wholePercent(before.loaded, before.offered);
  if (rateNow === null || rateBefore === null) return { kind: 'none' };
  if (rateNow > rateBefore) return { kind: 'up', now: rateNow, from: rateBefore };
  if (rateNow < rateBefore) return { kind: 'down', now: rateNow, from: rateBefore };
  return { kind: 'same', now: rateNow, from: rateBefore };
};
