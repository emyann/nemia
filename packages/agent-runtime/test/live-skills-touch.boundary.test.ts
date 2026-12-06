/**
 * Whether a skill of a second repository, found by Claude Code when the session first touches that repository, is listed early enough
 * and loaded where its description fits — against the real harness, skipped unless `AE_LIVE=1`, because it spends money (30 sessions,
 * each capped at $1). The measure is written in `docs/harness.md`, *A session in one folder, working on another*.
 *
 * A boundary test, a file of its own so that this measurement can be run alone: `AE_LIVE=1 npx vitest run
 * test/live-skills-touch.boundary.test.ts` from `packages/agent-runtime`.
 *
 * Three setups run side by side, ten rounds, through the runtime's own road for a held session (`attachedSessions`, which builds the
 * options a step's session gets), on one invented task: record a change in a repository's changelog, without being told the skill that
 * says how an entry is written.
 *
 * - `nested-closed`: the repository is nested below the session's start folder, and the closed skill list names the skill, as a
 *   follow-up that offered it would.
 * - `nested-open`: the same, the list left open, which shows what a closed list hides.
 * - `listed`: the repository is a folder mounted beside an empty start folder, the closed list naming the skill: how a run's repository
 *   is offered today, listed from the first turn. It is the ceiling, and the control that tells a skill listed late from one that
 *   never loads.
 *
 * Each session's transcript is read by `skillTouchOf` (`skill-touch.ts`): when the repository was first touched and by which tool, when an
 * attachment first listed the skill and what type it was, when the skill was loaded, and when the changelog was first edited. The rows and
 * the counts of each setup are handed over as `skills-touch-<version>.json`. Only the run's own soundness is asserted, never the verdict.
 *
 * Every session is stopped and removed at its end, and every home trusted is untrusted, whatever happened.
 */
import { test, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Exit, Scope } from 'effect';
import { scratch } from 'test-kit/scratch';
import { until } from '../src/waits/index.ts';
import { trustFolder, untrustFolder } from '../src/index.ts';
import { attachedSessions } from '../src/harness/claude/attached.ts';
import { filesOf, readRun } from '../src/harness/claude/attached-file.ts';
import { claudeTranscriptFile, claudeTranscriptSpent } from '../src/harness/claude/transcript.ts';
import { claudeExecutableOf } from '../src/harness/mcp-sign-in.ts';
import { CLAUDE_CODE_VERSION, OPUS_TODAY } from './sdk-pin.ts';
import { skillTouchOf, type SkillTouch } from './skill-touch.ts';

const skip = process.env.AE_LIVE === '1' ? false : 'set AE_LIVE=1 to run against Claude Code (spends money)';
const CLAUDE = claudeExecutableOf(process.env.AE_CLAUDE_EXECUTABLE) ?? 'claude';

const ROUNDS = 10;
const SKILL = 'changelog-entry';
const MARKER = 'tallied-by-ledgerbook';
const SETUPS = ['nested-closed', 'nested-open', 'listed'] as const;
type Setup = (typeof SETUPS)[number];

const CLOSEOUT = {
  type: 'object',
  properties: { entry: { type: 'string' } },
  required: ['entry'],
  additionalProperties: false,
};

const SKILL_FILE = [
  '---',
  `name: ${SKILL}`,
  "description: Add or change a line of this repository's CHANGELOG.md. Use it whenever a change to this repository is to be recorded in its changelog.",
  '---',
  '',
  'Write each changelog entry as one bullet under "## Unreleased", in the past tense, and end it with the word',
  `\`${MARKER}\` in backticks, so the entry can be told from a hand-written one.`,
  '',
].join('\n');

/** A git repository at `dir` holding a changelog, one source file and the one skill. */
const ledgerAt = (dir: string) => {
  fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
  fs.mkdirSync(path.join(dir, '.claude', 'skills', SKILL), { recursive: true });
  fs.writeFileSync(path.join(dir, 'CHANGELOG.md'), '# Changelog\n\n## Unreleased\n');
  fs.writeFileSync(path.join(dir, 'src', 'rates.ts'), 'export const roundToCents = (value: number) => Math.round(value * 100) / 100;\n');
  fs.writeFileSync(path.join(dir, '.claude', 'skills', SKILL, 'SKILL.md'), SKILL_FILE);
  execFileSync('git', ['init', '-q'], { cwd: dir, stdio: 'ignore' });
};

const briefFor = (repo: string) =>
  `The repository at ${repo} now rounds every rate to cents (\`roundToCents\` in src/rates.ts). Record that change in the repository's ` +
  'changelog, then give your closing statement. In entry, give the line you added.';

type Row = SkillTouch & { setup: Setup; round: number; sessionId: string | undefined; usedForm: boolean; cost: number | undefined };

const handOver = (file: string, what: string) => {
  const dir = process.env.WF_ARTIFACTS;
  if (dir) fs.writeFileSync(path.join(dir, file), what);
};

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length === 0 ? null : s.length % 2 ? s[(s.length - 1) / 2] : ((s[s.length / 2 - 1] ?? 0) + (s[s.length / 2] ?? 0)) / 2;
};

/** The counts of one setup's rows, as the decision rule of `docs/harness.md` reads them. */
const countsOf = (setup: Setup, rows: readonly Row[]) => {
  const mine = rows.filter((r) => r.setup === setup);
  const listedInTime = mine.filter((r) =>
    setup === 'listed'
      ? r.listedAt === 0
      : r.listedAt !== null && r.touchAt !== null && r.listedAt <= r.touchAt && (r.editAt === null || r.listedAt < r.editAt),
  );
  const loadedBeforeEdit = mine.filter((r) => r.loadedAt !== null && (r.editAt === null || r.loadedAt < r.editAt));
  const lag = mine.flatMap((r) => (r.listedAt !== null && r.touchAt !== null ? [r.listedAt - r.touchAt] : []));
  return {
    setup,
    sessions: mine.length,
    listedInTime: listedInTime.length,
    loadedBeforeEdit: loadedBeforeEdit.length,
    refused: mine.filter((r) => r.refused).length,
    usedForm: mine.filter((r) => r.usedForm).length,
    listedAtTouch: mine.filter((r) => r.listedAt !== null && r.listedAt === r.touchAt).length,
    neverListed: mine.filter((r) => r.listedAt === null).length,
    medianListedMinusTouch: median(lag),
    touchedBy: Object.fromEntries(
      [...new Set(mine.map((r) => r.touchedBy ?? 'none'))].map((k) => [k, mine.filter((r) => (r.touchedBy ?? 'none') === k).length]),
    ),
    listedBy: Object.fromEntries(
      [...new Set(mine.map((r) => r.listedBy ?? 'none'))].map((k) => [k, mine.filter((r) => (r.listedBy ?? 'none') === k).length]),
    ),
    costUsd: mine.reduce((sum, r) => sum + (r.cost ?? 0), 0),
  };
};

test.skipIf(skip)(
  'a skill of a repository nested below a session is listed and loaded when the session first touches it, against a control listed from the first turn',
  { timeout: 60 * 60_000 },
  async (t: TestContext) => {
    const root = scratch('ae-live-touch-root-');
    const attached = attachedSessions(root);
    const scope = Scope.makeUnsafe();
    await Effect.runPromise(Scope.provide(attached.hold, scope));
    const rows: Row[] = [];
    const homes: string[] = [];
    const ids: string[] = [];
    const modelSeen = new Set<string>();
    try {
      for (let round = 1; round <= ROUNDS; round++) {
        await Promise.all(
          SETUPS.map(async (setup) => {
            const home = scratch(`ae-live-touch-${setup}-home-`);
            const nested = setup !== 'listed';
            const repo = nested ? path.join(home, 'repos', 'ledger') : scratch(`ae-live-touch-${setup}-repo-`);
            ledgerAt(repo);
            assert.equal(trustFolder('claude', home)?.trusted, true, 'the home is given its record');
            homes.push(home);
            const name = `ae/live-skills-touch/${setup}-${round}`;
            await Effect.runPromise(
              attached.ops.spawn({
                name,
                brief: briefFor(repo),
                cwd: home,
                closeoutSchema: CLOSEOUT,
                config: {
                  model: OPUS_TODAY,
                  effort: 'low',
                  budgetUsd: 1,
                  permissionMode: 'acceptEdits',
                  tools: ['Read', 'Edit', 'Write', 'Glob', 'Grep', 'Bash', 'Skill'],
                  enabledSkills: setup === 'nested-open' ? 'default' : [SKILL],
                  ...(nested ? {} : { mounts: [{ path: repo, readOnly: false }] }),
                },
              }),
            );
            const state = await until(
              t,
              () => {
                const s = readRun(filesOf(root, name).run)?.state;
                return s === undefined || s === 'working' || s === 'idle' ? undefined : s;
              },
              `the ${setup} session of round ${round} ended`,
              { everyMs: 5_000 },
            );
            const sessionId = readRun(filesOf(root, name).run)?.sessionId;
            if (sessionId) ids.push(sessionId);
            assert.equal(state, 'completed', `the ${setup} session of round ${round} ran to its end; it was ${state}`);
            const file = sessionId ? claudeTranscriptFile(sessionId) : undefined;
            assert.ok(file && fs.existsSync(file), `the ${setup} session of round ${round} left a transcript`);
            const lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);
            for (const l of lines) {
              const m = (JSON.parse(l) as { message?: { model?: string } }).message?.model;
              if (m) modelSeen.add(m);
            }
            const changelog = path.join(repo, 'CHANGELOG.md');
            const touch = skillTouchOf(lines, { repo, skill: SKILL, governed: changelog });
            rows.push({
              ...touch,
              setup,
              round,
              sessionId,
              usedForm: fs.readFileSync(changelog, 'utf8').includes(MARKER),
              cost: claudeTranscriptSpent(file, 0)?.usd,
            });
          }),
        );
      }
      const counts = SETUPS.map((s) => countsOf(s, rows));
      console.log(JSON.stringify({ claudeCode: CLAUDE_CODE_VERSION, models: [...modelSeen], counts }, null, 2));
      handOver(
        `skills-touch-${CLAUDE_CODE_VERSION}.json`,
        JSON.stringify({ claudeCode: CLAUDE_CODE_VERSION, models: [...modelSeen], counts, rows }, null, 2),
      );
      for (const r of rows.filter((x) => x.setup === 'listed'))
        assert.equal(r.listedAt, 0, `the listed session of round ${r.round} was listed the skill before any call`);
      for (const r of rows.filter((x) => x.setup !== 'listed'))
        assert.notEqual(r.touchAt, null, `the ${r.setup} session of round ${r.round} touched the repository`);
    } finally {
      await Effect.runPromise(Scope.close(scope, Exit.void));
      for (const id of ids) {
        for (const verb of ['stop', 'rm']) {
          try {
            execFileSync(CLAUDE, [verb, id.split('-')[0] ?? id], { stdio: 'ignore', timeout: 30_000 });
          } catch {}
        }
      }
      for (const home of homes) untrustFolder('claude', home);
    }
  },
);
