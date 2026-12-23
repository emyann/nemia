/** A value a person is still changing, taken once they have stopped: what a read asks for as they type. */
import { useEffect, useState } from 'react';

/** How long a value has to stay the same to be taken, in milliseconds. */
const SETTLES_MS = 200;

/**
 * The last value of `value` that has not changed for `SETTLES_MS`; the first one at once.
 * @param value The value as it is now.
 */
export function useSettled<T>(value: T) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), SETTLES_MS);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
}
