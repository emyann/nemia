/**
 * `nemia status`: where Nemia is, an entry of the command table, read and never written. Her session's phase, how to reach it, what a
 * person allowed her at a prompt beyond what is built in, and each binding that names her (the factory it is in and the role it gives
 * her there): she works in a factory only while a binding names her in it, `edit` to act and ask the person, `admin` to answer too. The
 * api serves it as the nemia group's `status` (`objects`' Api), calling the handler by type (`StatusInput`).
 */
import { StoreRoot } from '../config/root.store.ts';
import { Effect, Schema } from 'effect';
import { STATUS_WORDS, type NemiaState } from 'objects';
import type { Served } from '../command/entry.verb.ts';
import { DEFAULT_HARNESS } from '../harness/harness.ts';
import { herState } from './her-state.verb.ts';
import { EngineService, tried, trustedFolder, type Engine } from '../runtime-client.ts';
import { taskSpend, type Spend } from '../status/status.ts';
import { bridgeOf, type Bridge } from '../views/views.verb.ts';
import type { EnginePhase } from '../views/views-words.ts';
import { nemiaDir, promptAllows, readUntrusted } from './nemia.store.ts';

/**
 * Where Nemia is, as `nemia status` answers: her task, its phase and its session where one is filed; how a person reaches her session
 * (`reach`), and her session's web link where it was asked (`bridge`, null where not; `bridgeOf`); where she is as one word (`state`, the
 * machine's, read by `herState`: `stopped` is her task ended with no rest of the keeper's and the person silent since, filed again on the
 * person's next word); whether her open session runs an older definition than the one built in (`outdated`); what her sessions cost
 * (`spend`, counted as each ends, as a step's; null where none is filed); the allow rules a person gave her at a prompt (`allows`); each
 * binding that names her (`bindings`); why the keeper could not trust her folder, naming the fix (`untrusted`, the keeper's record), null
 * where her harness trusts it or keeps no trust, or where the keeper's write was not refused: the keeper trusts her own folder itself
 * before it files her, and no person runs a command for it; and why the keeper's last beat failed, and since when (`unkept`, its
 * record), null where its last beat kept her.
 */
export type NemiaStatus = {
  task: string | null;
  phase: EnginePhase | null;
  sessionId: string | null;
  reach: string[];
  bridge: Bridge | null;
  state: NemiaState;
  outdated: boolean;
  spend: Spend | null;
  allows: string[];
  bindings: { factory: string | null; binding: string; role: string }[];
  untrusted: string | null;
  unkept: { message: string; since: string } | null;
};

/**
 * How a person reaches her session `sessionId`: attached on this machine, then through its web link (`bridge`) where it is up, or why it
 * is not where it was asked; nothing more where it was not.
 */
const reachOf = (sessionId: string | null, bridge: Bridge | null) => {
  if (sessionId === null) return [];
  const attach = `${DEFAULT_HARNESS} attach ${sessionId.slice(0, 8)}`;
  if (bridge === null) return [attach];
  return [attach, bridge.url ?? `her web link is not up: ${bridge.why ?? 'its bridge says nothing'}`];
};

/** What her sessions cost, off her task's view: a `Spend`, its share of the step's (`taskSpend`). */
const spendOf = (view: Parameters<typeof taskSpend>[0]) => {
  const spent = taskSpend(view);
  return spent === undefined ? null : { usd: spent.usd, measured: spent.measured, unmeasured: spent.unmeasured };
};

/** Why the keeper could not trust her folder, off its record, while her folder is still not trusted; null otherwise. */
const untrustedNow = (home: string) => (trustedFolder(DEFAULT_HARNESS, nemiaDir(home)) === false ? (readUntrusted(home) ?? null) : null);

/**
 * Where she is, off the keeper's record of her session, her current task's view and the bindings that name her, gathered as the keeper
 * gathers them (`herState`).
 */
const statusNow = (e: Engine) =>
  Effect.gen(function* () {
    const home = yield* StoreRoot;
    const her = yield* herState(e);
    const { view } = her;
    const sessionId = view === undefined ? null : view.sessionId;
    const open = view !== undefined && !view.state.settled;
    const bridge = open ? bridgeOf(new Map([[view.id, view]]))(view.id) : null;
    const untrusted = yield* tried(() => untrustedNow(home));
    return {
      task: her.id ?? null,
      phase: view === undefined ? null : view.phase,
      sessionId,
      reach: open ? reachOf(sessionId, bridge) : [],
      bridge,
      state: her.state,
      outdated: her.outdated,
      spend: view === undefined ? null : spendOf(view),
      allows: yield* tried(() => promptAllows(home)),
      bindings: her.bindings.map((one) => ({ factory: one.factory, binding: one.name, role: one.role })),
      untrusted,
      unkept: her.unkept ?? null,
    } satisfies NemiaStatus;
  });

/** What `nemia status` takes: nothing. */
export const StatusInput = Schema.Struct({});
export type StatusInput = typeof StatusInput.Type;

/**
 * `nemia status`: where Nemia is, and each binding that names her. Never refused for her folder's trust: the keeper gives it, and
 * `untrusted` says why where its write was refused.
 */
export const STATUS: Served<NemiaStatus, StatusInput> = {
  ...STATUS_WORDS,
  input: StatusInput,
  handler: () => Effect.flatMap(EngineService, statusNow),
};
