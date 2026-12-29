/** The one error the package throws for a call of the api. */
import type { Code } from './types.ts';

/** A call Nemia refused, or that reached no Nemia. */
export class NemiaError extends Error {
  override readonly name = 'NemiaError';
  /** The HTTP status of the refusal; 0 where nothing answered. */
  readonly code: number;
  /** Why, as a code: `Forbidden`, `NotFound`, `Conflict`; `Unreachable` where nothing answered. */
  readonly reason: Code;

  /**
   * @param code The HTTP status of the refusal, 0 where nothing answered.
   * @param reason Why, as a code.
   * @param message What a person reads.
   * @param options The error under it, as its cause.
   */
  constructor(code: number, reason: Code, message: string, options?: ErrorOptions) {
    super(message, options);
    this.code = code;
    this.reason = reason;
  }
}
