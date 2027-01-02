/**
 * A waiting proposal judged, the person's side: `nemia proposals approve <name> [-n <factory>] [--own | --word-of <user>]`
 * (`proposals.approve`) and `nemia proposals decline <name> [-n <factory>] [--message <words>] [--own | --word-of <user>]`
 * (`proposals.decline`, the words its body), each printed as `nemia propose` prints a proposal. The client judges nothing: a caller the
 * api refuses is its refusal (`Forbidden`, `Unauthorized`), said in its words and exited with as every refusal.
 */
import { type Args, decidedTyped, DEFAULT_NAMESPACE, PROPOSALS_APPROVE_WORDS, PROPOSALS_DECLINE_WORDS } from 'objects';
import { asked } from '../../objects.ts';
import { proposalLines } from '../../objects/proposal-lines.ts';
import { textArg } from '../requests.ts';

/** The factory and the proposal's name `args` name, the factory `default` where none is. */
const paramsOf = (args: Args) => ({ namespace: textArg(args, 'namespace') ?? DEFAULT_NAMESPACE, name: textArg(args, 'name') ?? '' });

/**
 * `nemia proposals approve`'s runner: the proposal approved, as the api allows it, and printed.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function proposalsApprove(args: Args) {
  const params = paramsOf(args);
  const decided = decidedTyped(args);
  const judged = await asked(PROPOSALS_APPROVE_WORDS.name, (c) =>
    c.proposals.approve({ params, payload: decided === undefined ? null : { decided } }),
  );
  process.stdout.write(proposalLines(judged, params.namespace));
  return 0;
}

/**
 * `nemia proposals decline`'s runner: the proposal declined, with why where `--message` says it, as the api allows it, and printed.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function proposalsDecline(args: Args) {
  const params = paramsOf(args);
  const message = textArg(args, 'message');
  const decided = decidedTyped(args);
  const payload = { ...(message === undefined ? {} : { message }), ...(decided === undefined ? {} : { decided }) };
  const judged = await asked(PROPOSALS_DECLINE_WORDS.name, (c) => c.proposals.decline({ params, payload }));
  process.stdout.write(proposalLines(judged, params.namespace));
  return 0;
}
