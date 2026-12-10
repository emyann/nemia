/**
 * A harness's account signed in to from a page (`POST /api/readiness/sign-ins/:harness`): the state of the sign-in the server holds
 * (`HarnessSignIn`), which the board polls while a person approves in their browser, and the one-time code they paste back
 * (`HarnessSignInCode`). Neither carries a token, and a state never quotes the code: the code is handed on and kept nowhere.
 */
import { Schema } from 'effect';
import { SIGN_IN_STATES } from './words.ts';

/** The account a connected sign-in is for: its email and its plan, each where the harness said it. */
export const HarnessSignInAccount = Schema.Struct({
  email: Schema.optionalKey(Schema.String.annotate({ description: 'The email of the account signed in, where the harness said it.' })),
  plan: Schema.optionalKey(Schema.String.annotate({ description: 'The subscription plan of the account, where the harness said it.' })),
}).annotate({ description: 'The account a connected sign-in is for.' });

/**
 * A harness's account sign-in as the server holds it: its state, and while one waits the address to open and when it stops waiting,
 * once one ended unconnected why, and once connected the account.
 */
export const HarnessSignIn = Schema.Struct({
  harness: Schema.String.annotate({ description: 'The harness whose account is signed in.' }),
  state: Schema.Literals(SIGN_IN_STATES).annotate({
    description:
      'Where the sign-in stands: none (none asked, or the last one cancelled), waiting for the person, connected, expired or failed.',
  }),
  url: Schema.optionalKey(Schema.String.annotate({ description: 'The address to open and approve at, while the sign-in waits.' })),
  until: Schema.optionalKey(
    Schema.String.annotate({ description: 'When a waiting sign-in stops waiting, as an ISO 8601 time; absent once it is not waiting.' }),
  ),
  why: Schema.optionalKey(Schema.String.annotate({ description: 'Why a failed or expired sign-in ended, in words that quote no code.' })),
  account: Schema.optionalKey(HarnessSignInAccount),
}).annotate({ description: "A harness's account sign-in as the server holds it." });
export type HarnessSignIn = typeof HarnessSignIn.Type;

/** The one-time code a person pasted back from the page their approval ended on. */
export const HarnessSignInCode = Schema.Struct({
  code: Schema.String.annotate({
    description:
      'The one-time code the page shows after the person approves. Handed to the waiting sign-in and kept nowhere; a long-lived token or key is refused.',
  }),
}).annotate({ description: 'The one-time code pasted back for a waiting sign-in.' });
export type HarnessSignInCode = typeof HarnessSignInCode.Type;
