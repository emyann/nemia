import type { FixStandOf } from '../../contracts/fix-stand.contract.ts';

/**
 * How a fix of what blocks stands on the page, and so whether it holds a press: a hint is read; one of what no longer blocks is a record;
 * one with a command the board cannot send is typed; one with a command the caller may not do is greyed whole; else its press waits for
 * the roles and any press still out, then for what is to be given, and is ready.
 * @param fix What the fix is and what is known of it now.
 */
export const fixStandOf: FixStandOf = (fix) => {
  if (fix.hint) return 'hint';
  if (!fix.pressable) return 'offered';
  if (fix.typed) return 'typed';
  if (fix.may.some((one) => one === 'no')) return 'greyed';
  if (fix.out || fix.may.some((one) => one === 'reading')) return 'held';
  return fix.filled ? 'ready' : 'unfilled';
};
