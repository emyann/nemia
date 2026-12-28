/**
 * An agent copied into a person's library from its file anywhere (`copyAgent`, `AGENTS_COPY`): the agent, the result schema its `output:`
 * names, the views its `view:` and `gateView:` name and every skill it gives that is not a builtin skill, with the record of where it
 * came from (`writeCopyRecord`). It judges the copy through its store (`copy.store.ts`) and writes it through the library's doors, the
 * Agent door's write and the Skill door's copy, each checked there as any write is. A part the library already holds as it is, is reused.
 */
import path from 'node:path';
import { Effect, Schema } from 'effect';
import { tried } from '../runtime-client.ts';
import type { Handled } from '../command/entry.verb.ts';
import { StoreRoot } from '../config/root.store.ts';
import { AlreadyExists, Conflict, Invalid } from '../refusal/refusal.ts';
import { AgentCopy } from 'objects';
import { yourSkillsDir, yoursOf } from '../yours/yours.ts';
import { AgentDoor } from '../agents/agent-door.store.ts';
import { SkillDoor } from '../skills/skill-door.store.ts';
import { AgentName, SkillName } from '../agents/agents.model.ts';
import {
  partsOf,
  readSource,
  removeWritten,
  skillsOf,
  writeBeside,
  writeCopyRecord,
  type Part,
  type SkillJudged,
  type Source,
  type SourceSkill,
} from './copy.store.ts';
import type { DefinitionThere } from '../agents/agents.ts';

/** What `copyAgent` did: the agent's name in the library, the parts it wrote and those it reused, by name, and the record's file. */
export type AgentCopied = { name: string; copied: string[]; reused: string[]; record: string };

/**
 * The agent file `file` copied into the library of the store `home`, under `as` or its own name: the agent, the result schema its
 * `output:` names, the views its `view:` and `gateView:` name and each skill it gives that is not a builtin skill, then the record of the
 * copy (`copyRecordFile`). A part the library holds as it is, is reused, and written again by none.
 *
 * Judged whole before a byte is written: a file not there (`NotFound`); one the store would not run, a key of another harness's agent
 * file it refuses among them, naming the line and its fix (`Invalid`); a skill found nowhere (`NotFound`); a link where the agent, its
 * schema or a view would be in the library (`Invalid`); a `--keep` naming no part of the copy (`Invalid`); and every part the library
 * holds otherwise, all named in one `Conflict` with its fix — the name in the path for the agent, `--keep` for a skill, the
 * schema or a view. A write that fails
 * removes the skills, the schema, the views and the agent this copy wrote.
 */
const copyAgent = Effect.fn('copyAgent')(function* ({
  file,
  as,
  keep = [],
  home,
}: {
  file: string;
  as?: string;
  keep?: readonly string[];
  home: string;
}) {
  const judged = yield* judgedCopy(file, as, keep, home);
  return yield* writeCopy(judged.source, judged.skills, judged.parts, home);
});

/** A skill's version where the Skill door holds one at `name` in the folder of skills `at`, else null. */
const heldVersion = (there: DefinitionThere) => (there.kind === 'held' ? there.version : null);

/**
 * The copy judged whole before a byte is written (`copyAgent`): its source, its skills and its parts, or the refusal of it. Each skill is
 * judged by what the Skill door holds at its name in the library and at the folder it is copied from.
 */
const judgedCopy = Effect.fnUntraced(function* (file: string, as: string | undefined, keep: readonly string[], home: string) {
  const { source, skills } = yield* tried(() => {
    const read = readSource(file, as);
    return { source: read, skills: skillsOf(read, home) };
  });
  const door = (yield* SkillDoor).skills;
  const judged: SkillJudged[] = [];
  for (const skill of skills)
    judged.push({
      ...skill,
      library: yield* door.there(SkillName.read(skill.name), yourSkillsDir(home)),
      source: heldVersion(yield* door.there(SkillName.read(path.basename(skill.dir)), path.dirname(skill.dir))),
    });
  return yield* tried(() => {
    const parts = partsOf(source, judged, keep, home);
    const unknown = keep.filter((k) => !parts.slice(1).some((p) => p.part === k));
    if (unknown.length)
      throw new Invalid({
        message: `--keep ${unknown.join(', ')} names no skill, schema nor view of this copy: it keeps one of ${
          parts
            .slice(1)
            .map((p) => p.part)
            .join(', ') || 'none'
        }.`,
        details: {
          kind: 'Agent',
          name: source.draft.name,
          causes: [{ reason: 'FieldValueInvalid', field: 'keep', message: `--keep ${unknown.join(', ')}` }],
        },
      });
    const differ = parts.filter((p) => !p.same && !p.kept);
    if (differ.length) {
      const message = `nothing was copied: ${differ.map((p) => p.differs).join(' ')}`;
      const details = {
        kind: 'Agent' as const,
        name: source.draft.name,
        causes: differ.map((p) => ({ reason: 'FieldValueDuplicate' as const, field: p.part, message: p.differs })),
      };
      throw differ.some((p) => p.part === parts[0]?.part) ? new AlreadyExists({ message, details }) : new Conflict({ message, details });
    }
    return { source, skills, parts };
  });
});

/**
 * The parts of a copy judged by `copyAgent` written, in order — the skills through the Skill door, the views, which the agent's write
 * reads, the agent with its schema through the Agent door, a schema alone beside an agent the library holds, the record — and every file
 * this copy wrote removed if one fails, the record's write included. A part the library holds is not written, nor removed.
 */
const writeCopy = (source: Source, skills: readonly SourceSkill[], parts: readonly Part[], home: string) =>
  Effect.gen(function* () {
    const { name } = source.draft;
    const held = (part: string) => parts.some((p) => p.part === part && p.held);
    const copied: string[] = [];
    const made: string[] = [];
    const { skills: skillDoor } = yield* SkillDoor;
    const { agents } = yield* AgentDoor;
    const write = Effect.gen(function* () {
      for (const skill of skills) {
        if (held(skill.name)) continue;
        const one = yield* skillDoor.copy(SkillName.read(skill.name), path.dirname(skill.dir), yourSkillsDir(home), { anywhere: true });
        made.push(one.dir);
        copied.push(skill.name);
      }
      for (const view of source.views) {
        if (held(view.file)) continue;
        made.push(yield* tried(() => writeBeside(home, view)));
        copied.push(view.file);
      }
      const schema = source.schema && !held(source.schema.file) ? source.schema : null;
      if (!held(`agents/${name}.md`)) {
        const wrote = yield* agents.write(AgentName.read(name), source.draft, undefined, {
          dir: yoursOf('agents', home),
          anywhere: true,
          ...(schema && { beside: { output: schema } }),
        });
        made.push(...wrote.written.map((f) => path.join(wrote.dir, f)));
        copied.push(...(schema ? [schema.file] : []), `agents/${name}.md`);
      } else if (schema) {
        made.push(yield* tried(() => writeBeside(home, schema)));
        copied.push(schema.file);
      }
      const record = yield* tried(() => writeCopyRecord(home, name, source.file));
      return { name, copied, reused: parts.map((p) => p.part).filter((p) => !copied.includes(p)), record };
    });
    return yield* write.pipe(Effect.tapCause(() => Effect.sync(() => removeWritten(made))));
  });

/**
 * An agent file copied into your library (`copyAgent`), under `name`. Its handler takes `name` and objects' `AgentCopy`, the body of
 * `POST /api/agents/<name>/copy`, which the api calls it by: `file` and `keep`.
 */
/** What the copy takes: the name it takes in the library, and the body the api is sent. */
export const AgentCopyInput = Schema.Struct({ name: Schema.String, ...AgentCopy.fields });
export type AgentCopyInput = typeof AgentCopyInput.Type;

export const AGENTS_COPY: Handled<AgentCopied, AgentCopyInput> = {
  input: AgentCopyInput,
  handler: ({ name, file, keep = [] }) =>
    Effect.gen(function* () {
      return yield* copyAgent({ file, as: name, keep: [...keep], home: yield* StoreRoot });
    }),
};
