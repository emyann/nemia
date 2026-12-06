/**
 * What a live session's transcript says about one skill of a repository the session touched: when the repository was first touched,
 * when Claude Code listed the skill to the model, when the session loaded it, and when it first edited the file the skill governs.
 * Shared by the live files that read a `skill_listing`, and tested on planted lines (`skill-touch.test.ts`); nothing the runtime ships
 * reads it, so it is not in `src`.
 */
import fs from 'node:fs';
import { claudeTranscriptFile } from '../src/harness/claude/transcript.ts';

/** The skills Claude Code listed to the model in the session `id`'s transcript (its `skill_listing`), and how many it counted. */
export const skillListing = (id: string | undefined) => {
  const file = id ? claudeTranscriptFile(id) : undefined;
  if (file === undefined || !fs.existsSync(file)) {
    const made: { count?: number; names: string[] } | undefined = undefined;
    return made;
  }
  for (const l of fs.readFileSync(file, 'utf8').split('\n').filter(Boolean)) {
    const a = (JSON.parse(l) as { attachment?: { type?: string; content?: string; skillCount?: number } }).attachment;
    if (a?.type !== 'skill_listing') continue;
    const names = (a.content ?? '').split('\n').flatMap((line) => /^- ([^:\s]+(?::[^:\s]+)?):/.exec(line)?.[1] ?? []);
    {
      const made: { count?: number; names: string[] } | undefined = { count: a.skillCount, names };
      return made;
    }
  }
  {
    const made: { count?: number; names: string[] } | undefined = { names: [] };
    return made;
  }
};

/** What one session did about one skill, its calls counted from 1 in transcript order, the main thread's alone. Null: it never happened. */
export type SkillTouch = {
  calls: number;
  touchAt: number | null;
  touchedBy: string | null;
  listedAt: number | null;
  listedBy: string | null;
  loadedAt: number | null;
  loadedBy: 'tool' | 'path' | null;
  refused: boolean;
  editAt: number | null;
};

type Block = { type?: string; id?: string; name?: string; input?: Record<string, unknown>; tool_use_id?: string; is_error?: boolean };
type Line = { type?: string; isSidechain?: boolean; message?: { content?: unknown }; attachment?: { type?: string } };

const blocksOf = (line: Line) => (Array.isArray(line.message?.content) ? (line.message.content as Block[]) : []);

// oxlint-disable-next-line landmines-types/no-explicit-return-types -- a recursive function's type cannot be inferred
const stringsIn = (value: unknown): string[] =>
  typeof value === 'string' ? [value] : value !== null && typeof value === 'object' ? Object.values(value).flatMap(stringsIn) : [];

const pathsOf = (input: Record<string, unknown>) =>
  ['file_path', 'notebook_path', 'path'].flatMap((k) => (typeof input[k] === 'string' ? [input[k]] : []));

/**
 * What the transcript `lines` (JSON, one object each) say about `skill` of the repository folder `repo`.
 * @param lines The transcript's lines, as Claude Code wrote them.
 * @param options `repo` is the repository's absolute path, `skill` the skill's bare name, and `governed` the absolute path of the
 * file the skill is about.
 */
export const skillTouchOf = (lines: readonly string[], options: { repo: string; skill: string; governed: string }) => {
  const { repo, skill, governed } = options;
  const listing = new RegExp(`^- (?:[^:\\s]+:)?${skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}:`, 'm');
  const under = (p: string) => p === repo || p.startsWith(`${repo}/`);
  const refusedIds = new Set<string>();
  const parsed = lines.flatMap((l) => {
    try {
      return [JSON.parse(l) as Line];
    } catch {
      return [];
    }
  });
  for (const line of parsed)
    for (const b of blocksOf(line)) if (b.type === 'tool_result' && b.is_error === true && b.tool_use_id) refusedIds.add(b.tool_use_id);
  const made: SkillTouch = {
    calls: 0,
    touchAt: null,
    touchedBy: null,
    listedAt: null,
    listedBy: null,
    loadedAt: null,
    loadedBy: null,
    refused: false,
    editAt: null,
  };
  let pathLoad: number | null = null;
  for (const line of parsed) {
    if (line.isSidechain === true) continue;
    if (line.type === 'attachment' && made.listedAt === null && stringsIn(line.attachment).some((s) => listing.test(s))) {
      made.listedAt = made.calls;
      made.listedBy = line.attachment?.type ?? null;
    }
    if (line.type !== 'assistant') continue;
    for (const b of blocksOf(line)) {
      if (b.type !== 'tool_use' || b.name === undefined) continue;
      made.calls += 1;
      const input = b.input ?? {};
      const paths = pathsOf(input);
      const command = typeof input.command === 'string' ? input.command : '';
      if (made.touchAt === null && (paths.some(under) || (b.name === 'Bash' && command.includes(repo)))) {
        made.touchAt = made.calls;
        made.touchedBy = b.name;
      }
      if (b.name === 'Skill') {
        const named = typeof input.skill === 'string' ? input.skill : '';
        if (named === skill || named.endsWith(`:${skill}`)) {
          if (b.id !== undefined && refusedIds.has(b.id)) made.refused = true;
          else if (made.loadedAt === null) {
            made.loadedAt = made.calls;
            made.loadedBy = 'tool';
          }
        }
      }
      if (b.name === 'Read' && pathLoad === null && paths.some((p) => p.endsWith(`/${skill}/SKILL.md`))) pathLoad = made.calls;
      if (made.editAt === null && ['Edit', 'MultiEdit', 'Write'].includes(b.name) && paths.includes(governed)) made.editAt = made.calls;
    }
  }
  if (made.loadedAt === null && pathLoad !== null) {
    made.loadedAt = pathLoad;
    made.loadedBy = 'path';
  }
  return made;
};
