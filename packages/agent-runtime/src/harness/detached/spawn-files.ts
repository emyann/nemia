/**
 * The files a spawn clears and writes beside a detached run before it launches the worker, and what the written ones say to the
 * harness (`HarnessIO`): the schema its answer must take and where to write it, the MCP config a command line names, what the spec
 * prepares, the run's own folder made for what its harness writes, and the spawn request itself for a spec that reads it
 * (`HarnessSpec.needsRequest`). `detachedOps`' spawn alone calls this, once, before it launches the worker.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { SpawnRequest } from '../seam.ts';
import { writeMcpConfig } from '../mcp.ts';
import type { HarnessIO, HarnessSpec } from './detached.ts';
import type { OutputFiles } from './kept-once.ts';
import { ownFolderMade } from './own-folder.ts';

/** Where each of a run's files goes, by what it holds: the names `detachedOps` keeps for the run. */
type SpawnAt = {
  /** The run's path with no end, whose own folder is made here (`ownFolderMade`). */
  run: string;
  /** The closing statement's file, by its name in the run's own folder. */
  answer: string;
  schema: string;
  mcp: string;
  request: string;
  /**
   * Its log, its streams' files and their order in the log: the order of the run before is cleared, so this run's log is never read by it.
   */
  output: OutputFiles;
  kept: string;
  stop: string;
  /** Who the previous attempt's worker was (`launched.ts`): cleared, so this run is never taken for it. */
  launched: string;
};

/**
 * The files for the run `r` of `spec`, written, and the `io` they give its command. What the previous attempt under the name left goes
 * first — its own folder whole, its answer in it, its output, its streams and their order, what was read of that output, its own request,
 * who its worker was, and the stop asked of it, which its worker would otherwise read as asked of this one and start nothing. A spec with
 * `needsRequest` is handed its servers in the request and names no config file, though its own config under the name is written or cleared
 * all the same, so a re-spawn leaves no servers behind. The request is written owner-only: it carries the task's `config`, whose `mcp` may
 * hold an `env` or a header that is a secret. The secrets the engine gave at this spawn (`secretEnv`, `mcpSecrets`) are left out: the
 * worker
 * holds them in its environment.
 * @param spec The harness the run is spawned on.
 * @param r The spawn asked for: the schema of its final answer, its servers, its `cwd` and `config`.
 * @param at Where each of the run's files goes.
 * @param inherited What the run's worker inherits of the engine's environment, which the spec's `prepare` asks the machine in.
 */
export const spawnFiles = (spec: HarnessSpec, r: SpawnRequest, at: SpawnAt, inherited: NodeJS.ProcessEnv) => {
  for (const f of [...Object.values(at.output), at.kept, at.stop, at.launched, at.request]) fs.rmSync(f, { force: true });
  const own = ownFolderMade(at.run);
  let io: HarnessIO = {};
  if (r.closeoutSchema) {
    fs.writeFileSync(at.schema, JSON.stringify(r.closeoutSchema));
    io = { closeoutSchemaFile: at.schema, closeoutFile: path.join(own, at.answer) };
  }
  const mcpConfigFile = writeMcpConfig(at.mcp, spec.needsRequest ? undefined : r.config?.mcp);
  if (mcpConfigFile) io = { ...io, mcpConfigFile };
  io = { ...io, ...spec.prepare?.(r, (file) => path.join(own, file), inherited) };
  if (!spec.needsRequest) return io;
  const { secretEnv: _handedToTheWorker, mcpSecrets: _handedBesideIt, ...request } = r;
  fs.writeFileSync(at.request, JSON.stringify({ request, io }), { mode: 0o600 });
  return { ...io, requestFile: at.request };
};

/** The size of the file `p` now, and 0 where there is none: where an inbox stands as a run is spawned. */
const sizeOf = (p: string) => {
  try {
    return fs.statSync(p).size;
  } catch {
    return 0;
  }
};

/**
 * What the worker writes on the harness's stdin for the run `r`: its brief as the spec's own line, and the `inbox`
 * read on from where it stands now, so a run spawned again under a name finds no words said to the one before it. Nothing for a
 * spec whose harness is given no input.
 * @param spec The harness the run is spawned on, by its `input`.
 * @param r The spawn asked for, whose brief is the first line.
 * @param inbox The run's inbox file, read on from its size now.
 */
export const spawnInput = (spec: HarnessSpec, r: SpawnRequest, inbox: string) =>
  spec.input && { first: spec.input.line(r.brief), inbox, from: sizeOf(inbox), closesOn: spec.input.closesOn };
